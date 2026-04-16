"""
URL routing for the books app.

All endpoints are prefixed with /api/ via core/urls.py include.

Book endpoints:
  GET  /api/books/                         → book_list
  GET  /api/books/genres/                  → genre_list
  GET  /api/books/<id>/                    → book_detail
  GET  /api/books/<id>/recommend/          → book_recommend
  POST /api/books/scrape/                  → scrape_books
  GET  /api/books/scrape-status/           → scrape_status_view
  POST /api/books/ask/                     → ask_books (RAG Q&A)
  GET  /api/books/chat-history/            → chat_history

Collection endpoints:
  GET  /api/collections/                   → collection_list_create (list)
  POST /api/collections/                   → collection_list_create (create)
  GET  /api/collections/<id>/books/        → collection_books (list books)
  POST /api/collections/<id>/books/        → collection_books (add book)
  DELETE /api/collections/<id>/books/<bid>/→ collection_remove_book
"""

from django.urls import path
from . import views

urlpatterns = [
    # --- Book endpoints ---
    path('books/',                          views.book_list,           name='book-list'),
    path('books/genres/',                   views.genre_list,          name='genre-list'),
    path('books/scrape/',                   views.scrape_books,        name='scrape-books'),
    path('books/scrape-status/',            views.scrape_status_view,  name='scrape-status'),
    path('books/backfill/',                 views.backfill_insights,   name='backfill-insights'),
    path('books/ask/',                      views.ask_books,           name='ask-books'),
    path('books/chat-history/',             views.chat_history,        name='chat-history'),
    path('books/<int:pk>/',                 views.book_detail,         name='book-detail'),
    path('books/<int:pk>/recommend/',       views.book_recommend,      name='book-recommend'),

    # --- Collection endpoints ---
    path('collections/',                    views.collection_list_create, name='collection-list'),
    path('collections/<int:pk>/books/',     views.collection_books,       name='collection-books'),
    path('collections/<int:pk>/books/<int:book_id>/', views.collection_remove_book, name='collection-remove-book'),
]
