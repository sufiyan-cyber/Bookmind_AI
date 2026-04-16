"""
Database models for the Book Intelligence Platform.

Book          — stores scraped book data + AI-generated insights.
ChatHistory   — stores RAG Q&A conversations with source citations.
Collection    — user-created folder to group books.
CollectionBook— many-to-many link between Collection and Book.
"""

from django.db import models


class Book(models.Model):
    """
    Represents a single book scraped from books.toscrape.com.

    Fields populated by scraper:  title, author (initially 'Unknown'),
    rating, description, book_url, cover_image_url, genre (from breadcrumb).

    Fields populated by Gemini AI: author (Gemini-generated plausible name),
    genre (only if breadcrumb failed), sentiment, summary.

    AI fields are nullable so we can scrape first and enrich later,
    and act as a cache — if already filled we skip the Gemini API call.
    """

    title = models.CharField(
        max_length=500,
        help_text="Book title scraped from the listing page",
    )
    author = models.CharField(
        max_length=300,
        default="Unknown",
        help_text="AI-generated plausible author name (books.toscrape.com has no real authors)",
    )
    rating = models.IntegerField(
        default=0,
        help_text="Star rating as integer 1-5 (converted from word, e.g. 'Three' → 3)",
    )
    reviews_count = models.IntegerField(
        default=0,
        help_text="Number of reviews (not available on books.toscrape.com)",
    )
    description = models.TextField(
        blank=True,
        default="",
        help_text="Full book description scraped from the detail page",
    )
    book_url = models.URLField(
        max_length=1000,
        blank=True,
        default="",
        help_text="Absolute URL to the book's detail page on books.toscrape.com",
    )
    cover_image_url = models.URLField(
        max_length=1000,
        blank=True,
        default="",
        help_text="Absolute URL to the book's cover image",
    )

    # --- AI-generated fields (cached to avoid duplicate Gemini calls) ---

    genre = models.CharField(
        max_length=100,
        blank=True,
        null=True,
        help_text="Genre — extracted from breadcrumb during scraping or AI-classified",
    )
    sentiment = models.CharField(
        max_length=20,
        blank=True,
        null=True,
        choices=[
            ('positive', 'Positive'),
            ('negative', 'Negative'),
            ('neutral',  'Neutral'),
        ],
        help_text="Sentiment analysis result from Gemini AI",
    )
    summary = models.TextField(
        blank=True,
        null=True,
        help_text="3-sentence AI-generated summary of the book description",
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
        help_text="Timestamp when this book record was first created",
    )

    class Meta:
        ordering = ['-created_at']
        verbose_name_plural = "Books"

    def __str__(self):
        return f"{self.title} by {self.author}"

    @property
    def has_ai_insights(self):
        """Check whether all three AI fields have been populated."""
        return all([self.genre, self.sentiment, self.summary])


class ChatHistory(models.Model):
    """
    Stores each RAG Q&A interaction.

    question  — the user's natural-language query
    answer    — Gemini's response built from retrieved context
    sources   — comma-separated list of book titles used as citations
    """

    question = models.TextField(
        help_text="The user's question submitted to the RAG pipeline",
    )
    answer = models.TextField(
        help_text="AI-generated answer based on retrieved book context",
    )
    sources = models.TextField(
        blank=True,
        default="",
        help_text="Comma-separated book titles cited in the answer",
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
        help_text="Timestamp when this Q&A exchange occurred",
    )

    class Meta:
        ordering = ['-created_at']
        verbose_name_plural = "Chat Histories"

    def __str__(self):
        return f"Q: {self.question[:80]}..."


# ---------------------------------------------------------------------------
# Collections / Folders
# ---------------------------------------------------------------------------

class Collection(models.Model):
    """
    A user-created collection (folder) that groups books together.

    Books are linked via CollectionBook (many-to-many with timestamps).
    """

    name = models.CharField(
        max_length=200,
        help_text="Display name of the collection",
    )
    description = models.TextField(
        blank=True,
        default="",
        help_text="Optional description of what this collection contains",
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
        help_text="Timestamp when this collection was created",
    )

    class Meta:
        ordering = ['name']
        verbose_name_plural = "Collections"

    def __str__(self):
        return self.name

    @property
    def book_count(self):
        """Return how many books are in this collection."""
        return self.collection_books.count()


class CollectionBook(models.Model):
    """
    Many-to-many join table between Collection and Book, with a timestamp.

    The unique_together constraint prevents the same book being added to
    the same collection twice.
    """

    collection = models.ForeignKey(
        Collection,
        on_delete=models.CASCADE,
        related_name='collection_books',
        help_text="The collection this entry belongs to",
    )
    book = models.ForeignKey(
        Book,
        on_delete=models.CASCADE,
        related_name='book_collections',
        help_text="The book being added to the collection",
    )
    added_at = models.DateTimeField(
        auto_now_add=True,
        help_text="When this book was added to the collection",
    )

    class Meta:
        ordering = ['-added_at']
        unique_together = ('collection', 'book')
        verbose_name_plural = "Collection Books"

    def __str__(self):
        return f"{self.book.title} in {self.collection.name}"
