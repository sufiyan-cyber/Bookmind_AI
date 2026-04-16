import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'

const GENRE_COLORS = {
  Romance:          'bg-pink-500/20 text-pink-300 border-pink-500/30',
  Thriller:         'bg-red-500/20 text-red-300 border-red-500/30',
  Fantasy:          'bg-purple-500/20 text-purple-300 border-purple-500/30',
  Mystery:          'bg-amber-500/20 text-amber-300 border-amber-500/30',
  Science:          'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  Horror:           'bg-orange-500/20 text-orange-300 border-orange-500/30',
  Biography:        'bg-teal-500/20 text-teal-300 border-teal-500/30',
  Historical:       'bg-amber-500/20 text-amber-300 border-amber-500/30',
  Philosophy:       'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
  Adventure:        'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
  Drama:            'bg-rose-500/20 text-rose-300 border-rose-500/30',
  Fiction:          'bg-blue-500/20 text-blue-300 border-blue-500/30',
  Nonfiction:       'bg-lime-500/20 text-lime-300 border-lime-500/30',
  Poetry:           'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30',
  Travel:           'bg-sky-500/20 text-sky-300 border-sky-500/30',
  'Science Fiction':'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  Crime:            'bg-red-700/20 text-red-300 border-red-700/30',
  Business:         'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
  Psychology:       'bg-violet-500/20 text-violet-300 border-violet-500/30',
  default:          'bg-gray-500/20 text-gray-300 border-gray-500/30',
}

function StarRating({ rating, size = 'sm' }) {
  const s = size === 'lg' ? 'w-5 h-5' : 'w-3.5 h-3.5'
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map(star => (
        <svg key={star} className={`${s} ${star <= rating ? 'text-yellow-400' : 'text-gray-700'}`} fill="currentColor" viewBox="0 0 20 20">
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  )
}

function GenreBadge({ genre }) {
  const GENERIC = new Set(['books', 'default', 'all', 'catalogue'])
  if (!genre || GENERIC.has(genre.toLowerCase())) return null
  const c = GENRE_COLORS[genre] || GENRE_COLORS.default
  return (
    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${c}`}>
      {genre}
    </span>
  )
}

/**
 * BookCard — displays a single book with hover effects.
 *
 * Props:
 *   book            — book object
 *   collections     — array from useCollections (for "+" dropdown)
 *   onAddToCollection(collectionId, bookId) — callback to add
 */
export default function BookCard({ book, collections = [], onAddToCollection }) {
  const navigate = useNavigate()
  const [showCollMenu, setShowCollMenu] = useState(false)
  const [addedMsg, setAddedMsg] = useState(null)
  const menuRef = useRef(null)

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!showCollMenu) return
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowCollMenu(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showCollMenu])

  const handleAddToCollection = async (e, collectionId, collectionName) => {
    e.stopPropagation()
    setShowCollMenu(false)
    try {
      await onAddToCollection(collectionId, book.id)
      setAddedMsg(`Added to "${collectionName}"`)
      setTimeout(() => setAddedMsg(null), 2500)
    } catch (err) {
      console.error('Failed to add to collection:', err)
    }
  }

  return (
    <motion.div
      whileHover={{ y: -6, scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
      onClick={() => navigate(`/books/${book.id}`)}
      className="rounded-2xl overflow-hidden cursor-pointer group card-shadow glow-hover relative"
      style={{ background: '#12121a', border: '1px solid rgba(255,255,255,0.04)' }}
    >
      {/* Cover image */}
      <div className="relative aspect-[2/3] overflow-hidden" style={{ background: 'linear-gradient(135deg,#0f0f18,#1a1a28)' }}>
        <img
          src={book.cover_image_url || 'https://placehold.co/200x300/12121a/8b5cf6?text=No+Cover'}
          alt={book.title}
          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
          loading="lazy"
          onError={e => { e.target.src = 'https://placehold.co/200x300/12121a/8b5cf6?text=No+Cover' }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#12121a] via-transparent to-transparent" />

        {/* Genre badge */}
        {book.genre && (
          <div className="absolute top-2.5 right-2.5">
            <GenreBadge genre={book.genre} />
          </div>
        )}

        {/* Star rating */}
        <div className="absolute bottom-2.5 left-3">
          <StarRating rating={book.rating} />
        </div>

        {/* Add to collection button — appears on hover */}
        {collections.length > 0 && onAddToCollection && (
          <div
            className="absolute top-2 left-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
            ref={menuRef}
          >
            <button
              onClick={e => { e.stopPropagation(); setShowCollMenu(v => !v) }}
              title="Add to collection"
              className="w-7 h-7 rounded-lg flex items-center justify-center bg-black/50 backdrop-blur-sm border border-white/10 text-white hover:bg-purple-500/50 hover:border-purple-500/50 transition-all"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
            </button>

            {/* Dropdown */}
            <AnimatePresence>
              {showCollMenu && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.92, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="absolute top-9 left-0 z-30 min-w-[160px] rounded-xl overflow-hidden py-1.5"
                  style={{ background: '#1a1a28', border: '1px solid rgba(139,92,246,0.25)', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }}
                  onClick={e => e.stopPropagation()}
                >
                  <p className="px-3 py-1.5 text-[10px] text-gray-600 uppercase tracking-wider font-semibold">Add to</p>
                  {collections.map(col => (
                    <button
                      key={col.id}
                      onClick={e => handleAddToCollection(e, col.id, col.name)}
                      className="w-full text-left px-3 py-2 text-xs text-gray-300 hover:text-white hover:bg-purple-500/15 transition-all flex items-center justify-between gap-2"
                    >
                      <span className="truncate">{col.name}</span>
                      <span className="text-[10px] text-gray-600 flex-shrink-0">{col.book_count ?? 0}</span>
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-3.5 space-y-1">
        <h3 className="text-sm font-semibold text-white leading-snug line-clamp-2 group-hover:text-purple-300 transition-colors">
          {book.title}
        </h3>
        {book.author && !['Unknown', 'Unknown Author', 'N/A'].includes(book.author) && (
          <p className="text-xs text-gray-500 truncate">{book.author}</p>
        )}
      </div>

      {/* "Added" toast */}
      <AnimatePresence>
        {addedMsg && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute inset-x-2 bottom-2 px-3 py-2 rounded-lg text-[11px] font-medium text-emerald-300 text-center"
            style={{ background: 'rgba(16,24,16,0.95)', border: '1px solid rgba(52,211,153,0.25)' }}
          >
            ✓ {addedMsg}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export { StarRating, GenreBadge, GENRE_COLORS }
