"""
DRF Views for the Book Intelligence Platform.

Book endpoints:
  GET  /api/books/                    → List all books (search + filter support)
  GET  /api/books/<id>/               → Book detail with full AI insights
  GET  /api/books/<id>/recommend/     → Embedding-based similar book recommendations
  GET  /api/books/genres/             → Distinct genre list from DB
  POST /api/books/scrape/             → Trigger Selenium scraper (async, genre-filtered)
  GET  /api/books/scrape-status/      → Real-time scraping progress
  POST /api/books/ask/                → RAG Q&A query with source citations
  GET  /api/books/chat-history/       → Past Q&A exchanges

Collection endpoints:
  GET  /api/collections/              → List all collections
  POST /api/collections/              → Create a collection
  GET  /api/collections/<id>/books/   → Books in a collection
  POST /api/collections/<id>/books/   → Add a book to a collection
  DELETE /api/collections/<id>/books/<book_id>/ → Remove a book from a collection
"""

import logging
import threading

from django.db import IntegrityError
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .models import Book, ChatHistory, Collection, CollectionBook
from .serializers import (
    BookSerializer, BookListSerializer, ChatHistorySerializer,
    CollectionSerializer, CollectionDetailSerializer,
)
from .scraper import run_scraper
from .rag import ask_question, get_recommendations, index_all_books

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Scrape status tracking (shared between request thread and scraper thread)
# ---------------------------------------------------------------------------

_scrape_lock = threading.Lock()
_scrape_status = {
    'is_scraping':   False,
    'current_page':  0,
    'total_pages':   0,
    'total_books':   0,   # target book count (for progress bar)
    'books_found':   0,
    'message':       'Idle',
}

_backfill_lock = threading.Lock()
_backfill_running = False


def _update_scrape_status(**kwargs):
    """Thread-safe update of the scrape status dict."""
    with _scrape_lock:
        _scrape_status.update(kwargs)


# ---------------------------------------------------------------------------
# Book CRUD endpoints
# ---------------------------------------------------------------------------

@api_view(['GET'])
def book_list(request):
    """
    GET /api/books/

    Return all books ordered by creation date (newest first).
    Supports optional ?search= query parameter for title filtering.
    """
    try:
        queryset = Book.objects.all()

        search = request.query_params.get('search', '').strip()
        if search:
            queryset = queryset.filter(title__icontains=search)

        serializer = BookListSerializer(queryset, many=True)
        return Response({
            'count': queryset.count(),
            'books': serializer.data,
        })

    except Exception as exc:
        logger.error(f"Error listing books: {exc}")
        return Response(
            {'error': 'Failed to retrieve books.'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(['GET'])
def book_detail(request, pk):
    """
    GET /api/books/<id>/

    Return full book details including AI-generated summary, genre, and sentiment.
    """
    try:
        book = Book.objects.get(pk=pk)
    except Book.DoesNotExist:
        return Response(
            {'error': f'Book with id {pk} not found.'},
            status=status.HTTP_404_NOT_FOUND,
        )

    serializer = BookSerializer(book)
    return Response(serializer.data)


@api_view(['GET'])
def book_recommend(request, pk):
    """
    GET /api/books/<id>/recommend/

    Return up to 5 books similar to the given book using ChromaDB embedding
    cosine similarity on descriptions.
    """
    try:
        book = Book.objects.get(pk=pk)
    except Book.DoesNotExist:
        return Response(
            {'error': f'Book with id {pk} not found.'},
            status=status.HTTP_404_NOT_FOUND,
        )

    try:
        recommended_ids = get_recommendations(book_id=pk, n_results=5)

        if not recommended_ids:
            return Response({
                'book_id': pk,
                'book_title': book.title,
                'recommendations': [],
                'message': 'No recommendations available. Ensure books are indexed.',
            })

        recommended_books = []
        for rec_id in recommended_ids:
            try:
                recommended_books.append(Book.objects.get(id=rec_id))
            except Book.DoesNotExist:
                continue

        serializer = BookListSerializer(recommended_books, many=True)
        return Response({
            'book_id': pk,
            'book_title': book.title,
            'recommendations': serializer.data,
        })

    except Exception as exc:
        logger.error(f"Recommendations error for book {pk}: {exc}")
        return Response(
            {'error': 'Failed to generate recommendations.'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(['GET'])
def genre_list(request):
    """
    GET /api/books/genres/

    Return a sorted list of all distinct non-null genres currently in the DB.
    Used by the frontend to populate the genre filter dropdown dynamically.
    """
    try:
        genres = (
            Book.objects
            .exclude(genre__isnull=True)
            .exclude(genre__exact='')
            .values_list('genre', flat=True)
            .distinct()
            .order_by('genre')
        )
        return Response({'genres': list(genres)})
    except Exception as exc:
        logger.error(f"Error fetching genre list: {exc}")
        return Response(
            {'error': 'Failed to retrieve genres.'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


# ---------------------------------------------------------------------------
# Scraper endpoints
# ---------------------------------------------------------------------------

@api_view(['POST'])
def scrape_books(request):
    """
    POST /api/books/scrape/

    Trigger the Selenium scraper to scrape books.toscrape.com.
    Runs in a background thread so the API returns immediately.
    Prevents concurrent scraping — returns 409 if already in progress.

    Request body:
      genres    (list[str]): Category names to scrape (e.g. ["Mystery", "Fantasy"]).
                              If empty/omitted, scrapes the main catalogue.
      num_books (int):        Books per category (or total for main mode).
                              Slider values: 20 / 50 / 100.  Default: 20.
    """
    with _scrape_lock:
        if _scrape_status['is_scraping']:
            return Response({
                'status': 'already_running',
                'message': 'A scraping job is already in progress.',
            }, status=status.HTTP_409_CONFLICT)

    genres = request.data.get('genres', [])
    if not isinstance(genres, list):
        genres = []

    num_books = request.data.get('num_books', 20)
    try:
        num_books = int(num_books)
        if num_books < 1:
            num_books = 20
        elif num_books > 200:
            num_books = 200
    except (ValueError, TypeError):
        num_books = 20

    # Calculate approximate total for progress bar
    if genres:
        total_target = len(genres) * num_books
        total_pages_est = total_target  # progress denominator = total books
    else:
        total_pages_est = max(1, num_books // 20)
        total_target = num_books

    def _run_scraper_and_index():
        """Background task: scrape → then index new books in ChromaDB."""
        _update_scrape_status(
            is_scraping=True,
            current_page=0,
            total_pages=total_pages_est,
            total_books=total_target,
            books_found=0,
            message='Starting scraper...',
        )
        try:
            def on_progress(page, total_pages, new, skipped):
                _update_scrape_status(
                    current_page=page,
                    total_pages=total_pages,
                    books_found=new,
                    message=(
                        f"Scraping{' ' + genres[0] if genres and len(genres) == 1 else ''}... "
                        f"({new} new, {skipped} skipped)"
                    ),
                )

            result = run_scraper(
                genres=genres if genres else None,
                num_books=num_books,
                progress_callback=on_progress,
            )
            logger.info(f"Scraper finished: {result}")

            _update_scrape_status(message='Indexing books for AI search...')
            index_result = index_all_books()
            logger.info(f"Indexing finished: {index_result}")

            _update_scrape_status(
                is_scraping=False,
                books_found=result['total_new'],
                message=f"Done! {result['total_new']} new books added.",
            )

        except Exception as exc:
            logger.error(f"Background scraper/indexer failed: {exc}")
            _update_scrape_status(
                is_scraping=False,
                message=f'Error: {str(exc)}',
            )

    thread = threading.Thread(target=_run_scraper_and_index, daemon=True)
    thread.start()

    genre_label = f" ({', '.join(genres[:3])}{'...' if len(genres) > 3 else ''})" if genres else ''
    return Response({
        'status':    'started',
        'message':   f'Scraping{genre_label} in background — {num_books} books per category.',
        'genres':    genres,
        'num_books': num_books,
    }, status=status.HTTP_202_ACCEPTED)


@api_view(['GET'])
def scrape_status_view(request):
    """
    GET /api/books/scrape-status/

    Return the current scraping progress for real-time frontend updates.
    """
    with _scrape_lock:
        status_data = dict(_scrape_status)
    status_data['books_in_db'] = Book.objects.count()
    return Response(status_data)


@api_view(['POST'])
def backfill_insights(request):
    """
    POST /api/books/backfill/

    Retroactively fix books that have:
      - author = 'Unknown' / 'Unknown Author' / '' (Gemini generates a name)
      - genre  = 'Books' / 'Default' / None       (Gemini classifies properly)

    Runs in a background thread.  Returns 409 if already running.
    """
    global _backfill_running
    with _backfill_lock:
        if _backfill_running:
            return Response(
                {'status': 'already_running', 'message': 'Backfill already in progress.'},
                status=status.HTTP_409_CONFLICT,
            )
        _backfill_running = True

    def _run_backfill():
        global _backfill_running
        try:
            from .ai_insights import generate_author, classify_genre

            GENERIC_GENRES  = {'books', 'default', 'all', 'catalogue'}
            BAD_AUTHORS     = {'unknown', 'unknown author', 'n/a', ''}

            # --- Fix authors ---
            bad_author_qs = Book.objects.filter(
                author__in=['Unknown', 'Unknown Author', 'N/A', '']
            )
            logger.info(f"Backfill: {bad_author_qs.count()} books need author generation")
            for book in bad_author_qs.iterator():
                # Clear the cached value so generate_author won't skip it
                book.author = ''
                book.save(update_fields=['author'])
                try:
                    generate_author(book)
                except Exception as exc:
                    logger.warning(f"Author backfill failed for '{book.title}': {exc}")

            # --- Fix generic / missing genres ---
            # Match genre='Books', 'Default', null, or blank
            from django.db.models import Q
            bad_genre_qs = Book.objects.filter(
                Q(genre__isnull=True) |
                Q(genre='') |
                Q(genre__iexact='books') |
                Q(genre__iexact='default') |
                Q(genre__iexact='all')
            )
            logger.info(f"Backfill: {bad_genre_qs.count()} books need genre classification")
            for book in bad_genre_qs.iterator():
                # Clear so classify_genre skips the cache and calls Gemini
                book.genre = None
                book.save(update_fields=['genre'])
                try:
                    classify_genre(book)
                except Exception as exc:
                    logger.warning(f"Genre backfill failed for '{book.title}': {exc}")

            logger.info("Backfill complete.")

        except Exception as exc:
            logger.error(f"Backfill error: {exc}")
        finally:
            with _backfill_lock:
                _backfill_running = False

    thread = threading.Thread(target=_run_backfill, daemon=True)
    thread.start()

    return Response(
        {'status': 'started', 'message': 'Backfill running in background — authors and genres will update shortly.'},
        status=status.HTTP_202_ACCEPTED,
    )


# ---------------------------------------------------------------------------
# RAG Q&A endpoints
# ---------------------------------------------------------------------------

@api_view(['POST'])
def ask_books(request):
    """
    POST /api/books/ask/

    RAG Q&A endpoint. Retrieves relevant book chunks from ChromaDB,
    generates an answer via Gemini, and saves to ChatHistory.
    """
    question = request.data.get('question', '').strip()

    if not question:
        return Response(
            {'error': 'Please provide a question in the request body.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        result = ask_question(question)

        chat = ChatHistory.objects.create(
            question=question,
            answer=result['answer'],
            sources=', '.join(result['sources']),
        )

        serializer = ChatHistorySerializer(chat)
        return Response(serializer.data, status=status.HTTP_200_OK)

    except Exception as exc:
        logger.error(f"RAG Q&A failed: {exc}")
        return Response(
            {'error': f'Failed to process question: {str(exc)}'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(['GET'])
def chat_history(request):
    """
    GET /api/books/chat-history/

    Return all past Q&A exchanges, newest first (limited to 50).
    """
    try:
        history = ChatHistory.objects.all()[:50]
        serializer = ChatHistorySerializer(history, many=True)
        return Response({'history': serializer.data})
    except Exception as exc:
        logger.error(f"Error retrieving chat history: {exc}")
        return Response(
            {'error': 'Failed to retrieve chat history.'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


# ---------------------------------------------------------------------------
# Collection endpoints
# ---------------------------------------------------------------------------

@api_view(['GET', 'POST'])
def collection_list_create(request):
    """
    GET  /api/collections/ → list all collections with book counts
    POST /api/collections/ → create a new collection
    """
    if request.method == 'GET':
        try:
            collections = Collection.objects.all()
            serializer = CollectionSerializer(collections, many=True)
            return Response({'collections': serializer.data})
        except Exception as exc:
            logger.error(f"Error listing collections: {exc}")
            return Response(
                {'error': 'Failed to retrieve collections.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    # POST — create
    name = request.data.get('name', '').strip()
    if not name:
        return Response(
            {'error': 'Collection name is required.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    description = request.data.get('description', '').strip()
    try:
        collection = Collection.objects.create(name=name, description=description)
        serializer = CollectionSerializer(collection)
        return Response(serializer.data, status=status.HTTP_201_CREATED)
    except Exception as exc:
        logger.error(f"Error creating collection: {exc}")
        return Response(
            {'error': 'Failed to create collection.'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(['GET', 'POST'])
def collection_books(request, pk):
    """
    GET  /api/collections/<id>/books/ → books in the collection
    POST /api/collections/<id>/books/ → add a book to the collection
    """
    try:
        collection = Collection.objects.get(pk=pk)
    except Collection.DoesNotExist:
        return Response(
            {'error': f'Collection {pk} not found.'},
            status=status.HTTP_404_NOT_FOUND,
        )

    if request.method == 'GET':
        serializer = CollectionDetailSerializer(collection)
        return Response(serializer.data)

    # POST — add book
    book_id = request.data.get('book_id')
    if not book_id:
        return Response(
            {'error': 'book_id is required.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        book = Book.objects.get(pk=book_id)
    except Book.DoesNotExist:
        return Response(
            {'error': f'Book {book_id} not found.'},
            status=status.HTTP_404_NOT_FOUND,
        )

    try:
        CollectionBook.objects.create(collection=collection, book=book)
        return Response(
            {'message': f'"{book.title}" added to "{collection.name}".'},
            status=status.HTTP_201_CREATED,
        )
    except IntegrityError:
        return Response(
            {'message': 'Book is already in this collection.'},
            status=status.HTTP_200_OK,
        )
    except Exception as exc:
        logger.error(f"Error adding book to collection: {exc}")
        return Response(
            {'error': 'Failed to add book to collection.'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@api_view(['DELETE'])
def collection_remove_book(request, pk, book_id):
    """
    DELETE /api/collections/<id>/books/<book_id>/

    Remove a book from a collection.
    """
    try:
        cb = CollectionBook.objects.get(collection_id=pk, book_id=book_id)
        cb.delete()
        return Response({'message': 'Book removed from collection.'})
    except CollectionBook.DoesNotExist:
        return Response(
            {'error': 'Book is not in this collection.'},
            status=status.HTTP_404_NOT_FOUND,
        )
    except Exception as exc:
        logger.error(f"Error removing book from collection: {exc}")
        return Response(
            {'error': 'Failed to remove book.'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
