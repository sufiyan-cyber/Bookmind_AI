import axios from 'axios'

/**
 * Pre-configured Axios instance pointing to the Django backend.
 * All API calls go through this so the base URL is defined once.
 */
const api = axios.create({
  baseURL: 'http://localhost:8000/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 120000, // 2 min timeout for scraper/RAG calls
})

export default api
