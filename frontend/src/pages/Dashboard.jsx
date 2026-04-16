import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import api from '../api'
import BookCard from '../components/BookCard'
import { BookCardSkeleton } from '../components/Skeletons'
import ScraperModal from '../components/ScraperModal'
import CollectionsSidebar from '../components/CollectionsSidebar'
import { useCollections } from '../hooks/useCollections'

const SORT_OPTIONS = [
  { value: 'newest',      label: 'Newest First' },
  { value: 'rating_desc', label: 'Rating High → Low' },
  { value: 'rating_asc',  label: 'Rating Low → High' },
  { value: 'title_az',    label: 'Title A → Z' },
  { value: 'title_za',    label: 'Title Z → A' },
]

export default function Dashboard() {
  // ── Book data ──────────────────────────────────────────────────────────
  const [allBooks, setAllBooks]               = useState([])
  const [loading, setLoading]                 = useState(true)
  const [error, setError]                     = useState(null)
  const prevCountRef                          = useRef(0)

  // ── Filters & sort ─────────────────────────────────────────────────────
  const [search, setSearch]                   = useState('')
  const [sort, setSort]                       = useState('newest')
  const [genreFilter, setGenreFilter]         = useState('')
  const [genres, setGenres]                   = useState([])   // from /api/books/genres/

  // ── Scraper state ──────────────────────────────────────────────────────
  const [scraping, setScraping]               = useState(false)
  const [scrapeStatus, setScrapeStatus]       = useState(null)
  const [showScraperModal, setShowScraperModal] = useState(false)

  // ── UI state ───────────────────────────────────────────────────────────
  const [heroDone, setHeroDone]               = useState(false)

  // ── Collections ────────────────────────────────────────────────────────
  const { collections, createCollection, addBookToCollection } = useCollections()
  const [activeCollectionId, setActiveCollectionId]   = useState(null)
  const [collectionBooks, setCollectionBooks]         = useState([])
  const [loadingCollection, setLoadingCollection]     = useState(false)

  // ── Fetch all books ────────────────────────────────────────────────────
  const fetchBooks = useCallback(async () => {
    try {
      const res = await api.get('/books/')
      const newBooks = res.data.books || []
      // Only update when count changes to avoid flicker
      if (newBooks.length !== prevCountRef.current) {
        prevCountRef.current = newBooks.length
        setAllBooks(newBooks)
      }
      setError(null)
    } catch {
      setError('Failed to load books. Is the backend running?')
    } finally {
      setLoading(false)
    }
  }, [])

  // ── Fetch genre list from DB ───────────────────────────────────────────
  const GENERIC_GENRES = new Set(['books', 'default', 'all', 'catalogue', ''])
  const fetchGenres = useCallback(async () => {
    try {
      const res = await api.get('/books/genres/')
      const filtered = (res.data.genres || []).filter(
        g => g && !GENERIC_GENRES.has(g.toLowerCase())
      )
      setGenres(filtered)
    } catch { /* ignore */ }
  }, [])

  // ── On mount ───────────────────────────────────────────────────────────
  useEffect(() => { fetchBooks() }, [fetchBooks])
  useEffect(() => { fetchGenres() }, [fetchGenres])
  useEffect(() => { setTimeout(() => setHeroDone(true), 2200) }, [])

  // Auto-trigger backfill on load so existing books with bad data get fixed silently
  useEffect(() => {
    api.post('/books/backfill/').catch(() => {}) // fire-and-forget; 409 is fine if already running
  }, [])

  // ── Check in-progress scrape on mount ─────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/books/scrape-status/')
        if (res.data.is_scraping) {
          setScraping(true)
          setScrapeStatus(res.data)
        }
      } catch { /* ignore */ }
    })()
  }, [])

  // ── Poll while scraping — stops automatically when done ───────────────
  useEffect(() => {
    if (!scraping) return
    const interval = setInterval(async () => {
      try {
        const [booksRes, statusRes] = await Promise.all([
          api.get('/books/'),
          api.get('/books/scrape-status/'),
        ])
        const nb = booksRes.data.books || []
        if (nb.length !== prevCountRef.current) {
          prevCountRef.current = nb.length
          setAllBooks(nb)
        }
        setLoading(false)
        setScrapeStatus(statusRes.data)

        if (!statusRes.data.is_scraping) {
          // Final state — stop polling, refresh genre list
          setScraping(false)
          setAllBooks(nb)
          prevCountRef.current = nb.length
          fetchGenres()
          setTimeout(() => setScrapeStatus(null), 5000)
        }
      } catch { /* ignore */ }
    }, 3000)
    return () => clearInterval(interval)
  }, [scraping, fetchGenres])

  // ── Fetch collection books when activeCollectionId changes ────────────
  useEffect(() => {
    if (!activeCollectionId) {
      setCollectionBooks([])
      return
    }
    setLoadingCollection(true)
    api.get(`/collections/${activeCollectionId}/books/`)
      .then(res => setCollectionBooks(res.data.books || []))
      .catch(() => setCollectionBooks([]))
      .finally(() => setLoadingCollection(false))
  }, [activeCollectionId])

  // ── Scraper handlers ───────────────────────────────────────────────────
  const handleOpenScraper = () => setShowScraperModal(true)

  const handleStartScrape = async (selectedGenres, numBooks) => {
    setShowScraperModal(false)
    const totalTarget = selectedGenres.length > 0
      ? selectedGenres.length * numBooks
      : numBooks

    setScraping(true)
    setScrapeStatus({
      is_scraping:  true,
      message:      'Starting scraper...',
      books_found:  0,
      current_page: 0,
      total_pages:  totalTarget,
      total_books:  totalTarget,
    })
    try {
      await api.post('/books/scrape/', {
        genres:    selectedGenres,
        num_books: numBooks,
      })
    } catch (err) {
      if (err.response?.status === 409) {
        setScrapeStatus(p => ({ ...p, message: 'Scraper already running...' }))
      } else {
        setScrapeStatus(null)
        setScraping(false)
      }
    }
  }

  // ── Derived data ───────────────────────────────────────────────────────
  const booksToDisplay = activeCollectionId ? collectionBooks : allBooks
  const isLoadingBooks = loading || (activeCollectionId ? loadingCollection : false)

  const filteredBooks = useMemo(() => {
    let result = [...booksToDisplay]
    if (search) {
      const q = search.toLowerCase()
      result = result.filter(b => b.title.toLowerCase().includes(q))
    }
    if (genreFilter) {
      result = result.filter(b => b.genre === genreFilter)
    }
    switch (sort) {
      case 'rating_desc': result.sort((a, b) => b.rating - a.rating);                    break
      case 'rating_asc':  result.sort((a, b) => a.rating - b.rating);                    break
      case 'title_az':    result.sort((a, b) => a.title.localeCompare(b.title));         break
      case 'title_za':    result.sort((a, b) => b.title.localeCompare(a.title));         break
      default:            break // 'newest' = DB order (already sorted by -created_at)
    }
    return result
  }, [booksToDisplay, search, genreFilter, sort])

  const statsCount    = allBooks.length
  const insightsCount = allBooks.filter(b => b.has_ai_insights).length

  const stagger  = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.04, delayChildren: 0.05 } } }
  const cardAnim = { hidden: { opacity: 0, y: 20, scale: 0.96 }, show: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 280, damping: 22 } } }

  // ── Progress bar value ─────────────────────────────────────────────────
  const progressPct = scrapeStatus
    ? Math.max(
        ((scrapeStatus.books_found || 0) / Math.max(scrapeStatus.total_books || scrapeStatus.total_pages || 1, 1)) * 100,
        2
      )
    : 0

  return (
    <>
      {/* Scraper Modal */}
      {showScraperModal && (
        <ScraperModal
          onClose={() => setShowScraperModal(false)}
          onStart={handleStartScrape}
        />
      )}

      <div className="max-w-[1600px] mx-auto px-4 sm:px-6">
        {/* ═══ Hero Section ═══ */}
        <AnimatePresence>
          {!heroDone && (
            <motion.div
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.5 }}
              className="flex flex-col items-center justify-center py-24 overflow-hidden"
            >
              <div className="relative flex items-center justify-center mb-6">
                <motion.div
                  initial={{ rotateY: 0 }} animate={{ rotateY: -30 }}
                  transition={{ duration: 1, delay: 0.3, ease: 'easeOut' }}
                  style={{ transformOrigin: 'right center', perspective: 800 }}
                  className="w-20 h-28 rounded-l-lg bg-gradient-to-r from-purple-700 to-purple-600 shadow-xl"
                />
                <motion.div
                  initial={{ rotateY: 0 }} animate={{ rotateY: 30 }}
                  transition={{ duration: 1, delay: 0.3, ease: 'easeOut' }}
                  style={{ transformOrigin: 'left center', perspective: 800 }}
                  className="w-20 h-28 rounded-r-lg bg-gradient-to-l from-indigo-700 to-indigo-600 shadow-xl"
                />
              </div>
              <motion.h1
                initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 1.2, duration: 0.6 }}
                className="text-4xl sm:text-5xl font-extrabold text-white tracking-tight text-center"
              >
                Book<span className="text-gradient">Mind</span>
              </motion.h1>
              <motion.p
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                transition={{ delay: 1.8, duration: 0.5 }}
                className="text-gray-400 mt-3 text-lg"
              >
                AI-Powered Book Intelligence
              </motion.p>
            </motion.div>
          )}
        </AnimatePresence>

        {heroDone && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
            {/* ═══ Stats Bar ═══ */}
            {statsCount > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                className="flex items-center justify-center gap-8 py-5 mb-2"
              >
                {[
                  { n: statsCount,    l: 'Books' },
                  { n: genres.length, l: 'Genres' },
                  { n: insightsCount, l: 'AI Insights' },
                ].map((s, i) => (
                  <div key={i} className="text-center">
                    <p className="text-2xl font-bold text-gradient">{s.n}</p>
                    <p className="text-xs text-gray-500 uppercase tracking-wider mt-0.5">{s.l}</p>
                  </div>
                ))}
              </motion.div>
            )}

            {/* ═══ Main Layout: Sidebar + Content ═══ */}
            <div className="flex gap-5 pb-8 items-start">
              {/* Collections Sidebar */}
              <CollectionsSidebar
                collections={collections}
                activeCollectionId={activeCollectionId}
                onSelect={setActiveCollectionId}
                onCreate={createCollection}
                totalBooks={statsCount}
              />

              {/* ─── Main Content ─── */}
              <div className="flex-1 min-w-0">
                {/* ═══ Filters Bar (sticky) ═══ */}
                <div
                  className="sticky top-[57px] z-40 py-4 -mx-2 px-2 mb-4"
                  style={{ background: 'rgba(10,10,15,0.88)', backdropFilter: 'blur(16px)' }}
                >
                  <div className="flex flex-wrap items-center gap-3">
                    {/* Search */}
                    <div className="relative flex-1 min-w-[180px] max-w-xs">
                      <input
                        type="text"
                        placeholder="Search books..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg text-sm bg-white/5 border border-white/8 text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50 transition-all"
                      />
                    </div>

                    {/* Sort */}
                    <select
                      value={sort}
                      onChange={e => setSort(e.target.value)}
                      className="px-3 py-2 rounded-lg text-sm bg-white/5 border border-white/8 text-gray-300 focus:outline-none focus:border-purple-500/50 cursor-pointer"
                    >
                      {SORT_OPTIONS.map(o => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>

                    {/* Genre filter — populated from DB */}
                    <select
                      value={genreFilter}
                      onChange={e => setGenreFilter(e.target.value)}
                      className="px-3 py-2 rounded-lg text-sm bg-white/5 border border-white/8 text-gray-300 focus:outline-none focus:border-purple-500/50 cursor-pointer"
                    >
                      <option value="">All Genres</option>
                      {genres.map(g => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>

                    {/* Scrape button */}
                    <motion.button
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={scraping ? undefined : handleOpenScraper}
                      disabled={scraping}
                      className={`px-5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all ml-auto ${
                        scraping
                          ? 'bg-dark-700 text-gray-400 cursor-wait border border-white/5'
                          : 'bg-gradient-to-r from-purple-500 to-indigo-600 text-white shadow-lg shadow-purple-500/20 hover:shadow-purple-500/35'
                      }`}
                    >
                      {scraping ? (
                        <>
                          <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                          Scraping...
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
                          </svg>
                          Scrape Books
                        </>
                      )}
                    </motion.button>
                  </div>

                  {/* Active filter chips */}
                  {(genreFilter || search || activeCollectionId) && (
                    <div className="flex gap-2 mt-2.5 flex-wrap">
                      {activeCollectionId && (
                        <button
                          onClick={() => setActiveCollectionId(null)}
                          className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 hover:bg-indigo-500/25 transition"
                        >
                          📁 {collections.find(c => c.id === activeCollectionId)?.name || 'Collection'}
                          <span className="text-indigo-400">×</span>
                        </button>
                      )}
                      {genreFilter && (
                        <button
                          onClick={() => setGenreFilter('')}
                          className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-purple-500/15 text-purple-300 border border-purple-500/25 hover:bg-purple-500/25 transition"
                        >
                          {genreFilter} <span className="text-purple-400">×</span>
                        </button>
                      )}
                      {search && (
                        <button
                          onClick={() => setSearch('')}
                          className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-purple-500/15 text-purple-300 border border-purple-500/25 hover:bg-purple-500/25 transition"
                        >
                          "{search}" <span className="text-purple-400">×</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* ═══ Scraping Progress ═══ */}
                <AnimatePresence>
                  {scrapeStatus && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                      className={`glass-card px-5 py-4 mb-5 ${scraping ? 'border-purple-500/15' : 'border-emerald-500/15'}`}
                    >
                      <div className="flex items-center gap-3 mb-2">
                        {scraping
                          ? <div className="w-2 h-2 rounded-full bg-purple-400 live-pulse" />
                          : <div className="w-2 h-2 rounded-full bg-emerald-400" />
                        }
                        <span className={`text-sm font-medium ${scraping ? 'text-purple-300' : 'text-emerald-300'}`}>
                          {scrapeStatus.message || 'Scraping...'}
                        </span>
                        <span className="text-xs text-gray-500 ml-auto font-mono">
                          {scrapeStatus.books_found || 0} new
                        </span>
                      </div>
                      <div className="w-full bg-white/5 rounded-full h-1.5 overflow-hidden">
                        <motion.div
                          className="bg-gradient-to-r from-purple-500 to-indigo-500 h-1.5 rounded-full progress-glow"
                          initial={{ width: 0 }}
                          animate={{ width: `${progressPct}%` }}
                          transition={{ duration: 0.5, ease: 'easeOut' }}
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* ═══ States ═══ */}
                {error && (
                  <div className="glass-card p-8 text-center">
                    <p className="text-red-400 mb-4">{error}</p>
                    <button onClick={fetchBooks} className="px-4 py-2 rounded-lg bg-purple-500/20 text-purple-300 text-sm hover:bg-purple-500/30 transition">
                      Retry
                    </button>
                  </div>
                )}

                {isLoadingBooks && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5">
                    {Array.from({ length: 12 }).map((_, i) => <BookCardSkeleton key={i} />)}
                  </div>
                )}

                {!isLoadingBooks && !error && filteredBooks.length === 0 && allBooks.length === 0 && !scraping && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                    className="glass-card p-16 text-center space-y-4"
                  >
                    <div className="w-16 h-16 mx-auto rounded-2xl bg-purple-500/10 flex items-center justify-center float">
                      <svg className="w-8 h-8 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                      </svg>
                    </div>
                    <h3 className="text-lg font-bold text-white">No books yet</h3>
                    <p className="text-gray-400 text-sm max-w-sm mx-auto">
                      Click <strong className="text-purple-400">Scrape Books</strong> to fetch books with AI insights.
                    </p>
                    <motion.button
                      whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
                      onClick={handleOpenScraper}
                      className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-purple-500 to-indigo-600 text-white shadow-lg shadow-purple-500/20 mx-auto"
                    >
                      Scrape Books
                    </motion.button>
                  </motion.div>
                )}

                {!isLoadingBooks && !error && filteredBooks.length === 0 && booksToDisplay.length > 0 && (
                  <div className="glass-card p-12 text-center">
                    <p className="text-gray-400">No books match your filters.</p>
                  </div>
                )}

                {!isLoadingBooks && !error && filteredBooks.length === 0 && activeCollectionId && collectionBooks.length === 0 && (
                  <div className="glass-card p-12 text-center">
                    <p className="text-gray-400 mb-2">This collection is empty.</p>
                    <p className="text-gray-600 text-sm">Hover over a book card and click <span className="text-purple-400">+</span> to add books.</p>
                  </div>
                )}

                {/* ═══ Book Grid ═══ */}
                {!isLoadingBooks && !error && filteredBooks.length > 0 && (
                  <motion.div
                    variants={stagger}
                    initial="hidden"
                    animate="show"
                    key={`${sort}-${genreFilter}-${search}-${activeCollectionId}`}
                    className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5"
                  >
                    {filteredBooks.map(book => (
                      <motion.div key={book.id} variants={cardAnim}>
                        <BookCard
                          book={book}
                          collections={collections}
                          onAddToCollection={addBookToCollection}
                        />
                      </motion.div>
                    ))}
                  </motion.div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </>
  )
}
