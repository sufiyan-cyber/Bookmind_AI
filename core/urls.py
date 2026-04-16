"""
URL configuration for the Book Intelligence Platform.

Routes all /api/books/ endpoints to the books app URL configuration.
"""

from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('books.urls')),
]
