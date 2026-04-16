"""
RAG (Retrieval-Augmented Generation) pipeline for book Q&A.

Pipeline steps:
  1. Chunk book descriptions into overlapping windows (200 chars, 50 overlap)
  2. Embed chunks using sentence-transformers (all-MiniLM-L6-v2)
  3. Store embeddings in ChromaDB with book metadata
  4. On query: embed question → retrieve top 5 similar chunks → send to Gemini
  5. Return answer with source book title citations

ChromaDB is persisted locally so embeddings survive server restarts.
"""

import os
import logging
import hashlib
from typing import Optional

import chromadb
from sentence_transformers import SentenceTransformer
import google.generativeai as genai
from django.conf import settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Global singletons (lazy-initialized to avoid import-time heavy loading)
# ---------------------------------------------------------------------------

_embedding_model: Optional[SentenceTransformer] = None
_chroma_client: Optional[chromadb.PersistentClient] = None
_collection = None

# ChromaDB persistent storage path
CHROMA_PERSIST_DIR = os.path.join(settings.BASE_DIR, 'chroma_db')

# Chunking parameters
CHUNK_SIZE = 200    # characters per chunk
CHUNK_OVERLAP = 50  # overlapping characters between consecutive chunks

# Retrieval parameters
TOP_K = 5  # number of similar chunks to retrieve


def get_embedding_model() -> SentenceTransformer:
    """
    Lazily load and return the sentence-transformers embedding model.

    Uses all-MiniLM-L6-v2 which produces 384-dimensional embeddings
    and runs locally — no API calls needed.

    Returns:
        Loaded SentenceTransformer model instance.
    """
    global _embedding_model
    if _embedding_model is None:
        logger.info("Loading sentence-transformers model (all-MiniLM-L6-v2)...")
        _embedding_model = SentenceTransformer('all-MiniLM-L6-v2')
        logger.info("Embedding model loaded successfully.")
    return _embedding_model


def get_chroma_collection():
    """
    Lazily initialize ChromaDB client and return the books collection.

    Uses PersistentClient so data survives restarts. The collection
    stores chunk embeddings with book_id and book_title as metadata.

    Returns:
        ChromaDB collection instance.
    """
    global _chroma_client, _collection
    if _collection is None:
        logger.info(f"Initializing ChromaDB at {CHROMA_PERSIST_DIR}...")
        _chroma_client = chromadb.PersistentClient(path=CHROMA_PERSIST_DIR)
        _collection = _chroma_client.get_or_create_collection(
            name="book_chunks",
            metadata={"description": "Overlapping chunks of book descriptions"}
        )
        logger.info(f"ChromaDB collection ready — {_collection.count()} existing chunks.")
    return _collection


def chunk_text(text: str, chunk_size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list:
    """
    Split text into overlapping chunks for embedding.

    Uses a sliding window approach with configurable size and overlap
    to ensure semantic context isn't lost at chunk boundaries.

    Args:
        text: The full text to chunk.
        chunk_size: Maximum characters per chunk (default 200).
        overlap: Characters overlapping between consecutive chunks (default 50).

    Returns:
        List of chunk strings.

    Example:
        "ABCDEFGHIJ" with chunk_size=5, overlap=2 → ["ABCDE", "DEFGH", "GHIJ"]
    """
    if not text or len(text) == 0:
        return []

    chunks = []
    start = 0
    while start < len(text):
        end = start + chunk_size
        chunk = text[start:end]
        if chunk.strip():  # Skip empty/whitespace-only chunks
            chunks.append(chunk)
        start += chunk_size - overlap  # Move forward by (chunk_size - overlap)

    return chunks


def generate_chunk_id(book_id: int, chunk_index: int) -> str:
    """
    Generate a deterministic unique ID for a chunk.

    Ensures that re-indexing the same book produces the same IDs,
    preventing duplicate entries in ChromaDB.

    Args:
        book_id: Database ID of the book.
        chunk_index: Zero-based index of the chunk within the book.

    Returns:
        A unique string ID like "book_42_chunk_3".
    """
    return f"book_{book_id}_chunk_{chunk_index}"


def index_book(book) -> int:
    """
    Chunk a book's description, embed chunks, and store in ChromaDB.

    Skips books with empty descriptions. Uses deterministic IDs so
    re-indexing is safe (ChromaDB upserts on existing IDs).

    Args:
        book: A Book model instance.

    Returns:
        Number of chunks indexed for this book.
    """
    if not book.description:
        logger.warning(f"Skipping indexing for '{book.title}' — no description.")
        return 0

    chunks = chunk_text(book.description)
    if not chunks:
        return 0

    model = get_embedding_model()
    collection = get_chroma_collection()

    # Generate embeddings for all chunks at once (batch is faster)
    embeddings = model.encode(chunks).tolist()

    # Prepare batch data for ChromaDB
    ids = [generate_chunk_id(book.id, i) for i in range(len(chunks))]
    metadatas = [
        {
            'book_id': str(book.id),
            'book_title': book.title,
            'chunk_index': i,
        }
        for i in range(len(chunks))
    ]

    # Upsert to ChromaDB (safe for re-indexing)
    collection.upsert(
        ids=ids,
        embeddings=embeddings,
        documents=chunks,
        metadatas=metadatas,
    )

    logger.info(f"Indexed {len(chunks)} chunks for '{book.title}' (id={book.id})")
    return len(chunks)


def index_all_books() -> dict:
    """
    Index all books in the database into ChromaDB.

    Iterates over every Book record, chunks its description,
    and upserts embeddings. Safe to run multiple times.

    Returns:
        Dict with 'books_indexed' and 'total_chunks' counts.
    """
    from books.models import Book

    books = Book.objects.all()
    total_chunks = 0
    books_indexed = 0

    for book in books:
        count = index_book(book)
        if count > 0:
            books_indexed += 1
            total_chunks += count

    logger.info(
        f"Indexing complete — {books_indexed} books, {total_chunks} total chunks"
    )

    return {
        'books_indexed': books_indexed,
        'total_chunks': total_chunks,
    }


def get_recommendations(book_id: int, n_results: int = 5) -> list:
    """
    Find books similar to the given book using embedding similarity.

    Retrieves the book's chunks from ChromaDB, uses them to query
    for similar chunks from OTHER books, then returns unique book IDs
    ranked by similarity.

    Args:
        book_id: ID of the book to find recommendations for.
        n_results: Number of recommendations to return.

    Returns:
        List of book IDs (ints) most similar to the given book,
        excluding the book itself.
    """
    from books.models import Book

    try:
        book = Book.objects.get(id=book_id)
    except Book.DoesNotExist:
        logger.error(f"Book {book_id} not found for recommendations.")
        return []

    if not book.description:
        return []

    model = get_embedding_model()
    collection = get_chroma_collection()

    # Embed the full description as the query
    query_embedding = model.encode([book.description]).tolist()

    # Query ChromaDB for similar chunks, requesting more than needed
    # to account for filtering out the source book's own chunks
    results = collection.query(
        query_embeddings=query_embedding,
        n_results=n_results * 3,  # Over-fetch to handle filtering
    )

    # Extract unique book IDs, excluding the source book
    seen_ids = set()
    recommended_ids = []

    if results and results['metadatas']:
        for metadata in results['metadatas'][0]:
            rec_book_id = int(metadata['book_id'])
            if rec_book_id != book_id and rec_book_id not in seen_ids:
                seen_ids.add(rec_book_id)
                recommended_ids.append(rec_book_id)
                if len(recommended_ids) >= n_results:
                    break

    return recommended_ids


def ask_question(query: str) -> dict:
    """
    RAG Q&A pipeline — answer a question using book knowledge.

    Pipeline:
      1. Embed the user's question with sentence-transformers
      2. Retrieve top-5 similar chunks from ChromaDB
      3. Build a context string from the retrieved chunks
      4. Send context + question to Gemini for answer generation
      5. Return the answer along with source book titles

    Args:
        query: The user's natural-language question.

    Returns:
        Dict with:
          - 'answer': Gemini's generated answer string
          - 'sources': List of unique book titles cited
    """
    if not query or not query.strip():
        return {
            'answer': 'Please provide a valid question.',
            'sources': [],
        }

    model = get_embedding_model()
    collection = get_chroma_collection()

    # Check if collection has any data
    if collection.count() == 0:
        return {
            'answer': (
                'No books are indexed yet. Please scrape books first '
                'using the /api/books/scrape/ endpoint.'
            ),
            'sources': [],
        }

    # Step 1: Embed the query
    query_embedding = model.encode([query]).tolist()

    # Step 2: Retrieve top-K similar chunks
    results = collection.query(
        query_embeddings=query_embedding,
        n_results=TOP_K,
    )

    if not results or not results['documents'] or not results['documents'][0]:
        return {
            'answer': 'No relevant information found in the book database.',
            'sources': [],
        }

    # Step 3: Build context from retrieved chunks
    chunks = results['documents'][0]
    metadatas = results['metadatas'][0]

    # Build context with source attribution
    context_parts = []
    source_titles = []

    for chunk, metadata in zip(chunks, metadatas):
        book_title = metadata.get('book_title', 'Unknown')
        context_parts.append(f"[From '{book_title}']: {chunk}")
        if book_title not in source_titles:
            source_titles.append(book_title)

    context = "\n\n".join(context_parts)

    # Step 4: Generate answer with Gemini
    prompt = (
        "You are a knowledgeable book assistant. Answer the user's question "
        "based ONLY on the provided context from book descriptions. "
        "If the context doesn't contain enough information to answer, "
        "say so honestly. Cite the book titles in your answer when referencing "
        "specific information.\n\n"
        f"Context:\n{context}\n\n"
        f"Question: {query}\n\n"
        "Answer:"
    )

    try:
        genai.configure(api_key=settings.GEMINI_API_KEY)
        gemini_model = genai.GenerativeModel("gemini-2.5-flash")
        response = gemini_model.generate_content(prompt)
        answer = response.text.strip()
    except Exception as e:
        logger.error(f"Gemini failed during RAG answer generation: {e}")
        answer = f"Sorry, I encountered an error generating the answer: {str(e)}"

    logger.info(
        f"RAG query answered — sources: {source_titles}, "
        f"answer length: {len(answer)} chars"
    )

    return {
        'answer': answer,
        'sources': source_titles,
    }
