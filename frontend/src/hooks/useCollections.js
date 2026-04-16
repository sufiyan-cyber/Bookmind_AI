/**
 * useCollections — custom hook for managing book collections.
 *
 * Provides:
 *   collections           — array of collection objects
 *   loading               — fetch loading state
 *   fetchCollections()    — reload from API
 *   createCollection()    — POST /api/collections/
 *   addBookToCollection() — POST /api/collections/<id>/books/
 *   removeBook()          — DELETE /api/collections/<id>/books/<bookId>/
 */

import { useState, useEffect, useCallback } from 'react'
import api from '../api'

export function useCollections() {
  const [collections, setCollections] = useState([])
  const [loading, setLoading] = useState(false)

  const fetchCollections = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get('/collections/')
      setCollections(res.data.collections || [])
    } catch (err) {
      console.error('Failed to fetch collections:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchCollections()
  }, [fetchCollections])

  /**
   * Create a new collection.
   * @param {string} name
   * @param {string} [description]
   * @returns {Promise<object>} the new collection object
   */
  const createCollection = async (name, description = '') => {
    const res = await api.post('/collections/', { name, description })
    const newCol = res.data
    setCollections(prev => [...prev, newCol].sort((a, b) => a.name.localeCompare(b.name)))
    return newCol
  }

  /**
   * Add a book to a collection (idempotent — ignores "already in" 200 response).
   * @param {number} collectionId
   * @param {number} bookId
   */
  const addBookToCollection = async (collectionId, bookId) => {
    await api.post(`/collections/${collectionId}/books/`, { book_id: bookId })
    // Optimistically bump book_count
    setCollections(prev =>
      prev.map(c =>
        c.id === collectionId
          ? { ...c, book_count: (c.book_count || 0) + 1 }
          : c
      )
    )
  }

  /**
   * Remove a book from a collection.
   * @param {number} collectionId
   * @param {number} bookId
   */
  const removeBook = async (collectionId, bookId) => {
    await api.delete(`/collections/${collectionId}/books/${bookId}/`)
    setCollections(prev =>
      prev.map(c =>
        c.id === collectionId
          ? { ...c, book_count: Math.max(0, (c.book_count || 0) - 1) }
          : c
      )
    )
  }

  return {
    collections,
    loading,
    fetchCollections,
    createCollection,
    addBookToCollection,
    removeBook,
  }
}
