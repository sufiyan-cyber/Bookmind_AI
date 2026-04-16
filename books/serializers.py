"""
DRF Serializers for the Book Intelligence Platform.

BookSerializer            — full Book representation with all AI fields
BookListSerializer        — lightweight list/grid view (omits heavy text fields)
ChatHistorySerializer     — Q&A exchange with parsed source list
CollectionSerializer      — collection with book_count
CollectionDetailSerializer— collection with embedded book list
"""

from rest_framework import serializers
from .models import Book, ChatHistory, Collection, CollectionBook


class BookSerializer(serializers.ModelSerializer):
    """
    Serializes all Book fields including AI-generated insights.

    Adds a computed 'has_ai_insights' boolean so the frontend can
    show whether AI enrichment is complete.
    """
    has_ai_insights = serializers.BooleanField(read_only=True)

    class Meta:
        model = Book
        fields = [
            'id',
            'title',
            'author',
            'rating',
            'reviews_count',
            'description',
            'book_url',
            'cover_image_url',
            'genre',
            'sentiment',
            'summary',
            'has_ai_insights',
            'created_at',
        ]
        read_only_fields = fields


class BookListSerializer(serializers.ModelSerializer):
    """
    Lightweight serializer for the book list/grid view.

    Includes book_url for external links but omits heavy text (description,
    summary) to reduce payload size when showing many cards at once.
    """
    has_ai_insights = serializers.BooleanField(read_only=True)

    class Meta:
        model = Book
        fields = [
            'id',
            'title',
            'author',
            'rating',
            'reviews_count',
            'cover_image_url',
            'book_url',
            'genre',
            'sentiment',
            'has_ai_insights',
            'created_at',
        ]
        read_only_fields = fields


class ChatHistorySerializer(serializers.ModelSerializer):
    """
    Serializes chat Q&A exchanges.

    'sources_list' parses the comma-separated sources string into a list.
    """
    sources_list = serializers.SerializerMethodField()

    class Meta:
        model = ChatHistory
        fields = [
            'id',
            'question',
            'answer',
            'sources',
            'sources_list',
            'created_at',
        ]
        read_only_fields = ['id', 'answer', 'sources', 'sources_list', 'created_at']

    def get_sources_list(self, obj) -> list:
        """Parse comma-separated sources string into a Python list."""
        if not obj.sources:
            return []
        return [s.strip() for s in obj.sources.split(',') if s.strip()]


# ---------------------------------------------------------------------------
# Collection serializers
# ---------------------------------------------------------------------------

class CollectionSerializer(serializers.ModelSerializer):
    """
    Serializes a Collection with a computed book_count.

    Used for the sidebar list and GET /api/collections/.
    """
    book_count = serializers.SerializerMethodField()

    class Meta:
        model = Collection
        fields = ['id', 'name', 'description', 'book_count', 'created_at']
        read_only_fields = ['id', 'book_count', 'created_at']

    def get_book_count(self, obj) -> int:
        return obj.collection_books.count()


class CollectionDetailSerializer(serializers.ModelSerializer):
    """
    Full collection representation including embedded book list.

    Used for GET /api/collections/<id>/books/ — returns the collection
    metadata plus all books in the collection.
    """
    book_count = serializers.SerializerMethodField()
    books = serializers.SerializerMethodField()

    class Meta:
        model = Collection
        fields = ['id', 'name', 'description', 'book_count', 'books', 'created_at']
        read_only_fields = fields

    def get_book_count(self, obj) -> int:
        return obj.collection_books.count()

    def get_books(self, obj) -> list:
        """Return lightweight book data for all books in this collection."""
        books = [cb.book for cb in obj.collection_books.select_related('book').all()]
        return BookListSerializer(books, many=True).data
