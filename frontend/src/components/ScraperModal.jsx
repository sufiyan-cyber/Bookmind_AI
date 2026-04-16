/**
 * ScraperModal — Smart Scraper configuration overlay.
 *
 * Props:
 *   onClose()                          — close without starting
 *   onStart(genres: string[], numBooks: number) — start scraping
 */

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

// Full category list matching scraper.py CATEGORIES dict
const SCRAPER_CATEGORIES = [
  'Art', 'Autobiography', 'Biography', 'Business', "Children's",
  'Classics', 'Contemporary', 'Crime', 'Erotica', 'Fantasy',
  'Fiction', 'Food and Drink', 'Health', 'Historical', 'Historical Fiction',
  'Horror', 'Humor', 'Music', 'Mystery', 'Nonfiction',
  'New Adult', 'Paranormal', 'Parenting', 'Philosophy', 'Poetry',
  'Psychology', 'Religion', 'Romance', 'Science', 'Science Fiction',
  'Self Help', 'Sequential Art', 'Short Stories', 'Spirituality', 'Sports',
  'Sports and Games', 'Suspense', 'Thriller', 'Travel',
  "Women's Fiction", 'Young Adult',
]

const BOOK_COUNTS = [20, 50, 100]

export default function ScraperModal({ onClose, onStart }) {
  const [selected, setSelected] = useState(new Set())
  const [numBooks, setNumBooks] = useState(20)

  const toggleCategory = (cat) => {
    setSelected(prev => {
      const next = new Set(prev)
      next.has(cat) ? next.delete(cat) : next.add(cat)
      return next
    })
  }

  const selectAll = () => setSelected(new Set(SCRAPER_CATEGORIES))
  const clearAll  = () => setSelected(new Set())

  const handleStart = () => {
    const genres = [...selected]
    onStart(genres, numBooks)
  }

  return (
    <AnimatePresence>
      {/* Backdrop */}
      <motion.div
        key="backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)' }}
      >
        {/* Modal card */}
        <motion.div
          key="modal"
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ type: 'spring', stiffness: 300, damping: 28 }}
          onClick={e => e.stopPropagation()}
          className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl overflow-hidden"
          style={{ background: '#0e0e18', border: '1px solid rgba(139,92,246,0.2)', boxShadow: '0 25px 80px rgba(139,92,246,0.15)' }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-5 border-b border-white/5">
            <div>
              <h2 className="text-lg font-bold text-white">What books are you looking for?</h2>
              <p className="text-xs text-gray-500 mt-0.5">Select genres and how many books to scrape per category</p>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-500 hover:text-white hover:bg-white/10 transition-all"
            >
              ✕
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {/* Category grid */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold text-gray-300">
                  Genres
                  {selected.size > 0 && (
                    <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/30">
                      {selected.size} selected
                    </span>
                  )}
                </span>
                <div className="flex gap-2">
                  <button onClick={selectAll} className="text-xs text-purple-400 hover:text-purple-300 transition">Select all</button>
                  <span className="text-gray-700">·</span>
                  <button onClick={clearAll}  className="text-xs text-gray-500 hover:text-gray-400 transition">Clear</button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SCRAPER_CATEGORIES.map(cat => {
                  const isSelected = selected.has(cat)
                  return (
                    <button
                      key={cat}
                      onClick={() => toggleCategory(cat)}
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm text-left transition-all ${
                        isSelected
                          ? 'bg-purple-500/20 border border-purple-500/40 text-purple-300'
                          : 'bg-white/3 border border-white/5 text-gray-400 hover:border-white/15 hover:text-gray-300'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-md flex-shrink-0 flex items-center justify-center border transition-all ${
                        isSelected ? 'bg-purple-500 border-purple-500' : 'border-gray-600'
                      }`}>
                        {isSelected && (
                          <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 12 12" stroke="currentColor" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M2 6l3 3 5-5" />
                          </svg>
                        )}
                      </span>
                      <span className="truncate leading-tight">{cat}</span>
                    </button>
                  )
                })}
              </div>

              {selected.size === 0 && (
                <p className="mt-2 text-xs text-amber-400/70">
                  ⚠ No genres selected — will scrape the main catalogue instead.
                </p>
              )}
            </div>

            {/* Book count slider */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold text-gray-300">Books per genre</span>
                <span className="text-lg font-bold text-purple-400">{numBooks}</span>
              </div>
              <div className="flex gap-3">
                {BOOK_COUNTS.map(n => (
                  <button
                    key={n}
                    onClick={() => setNumBooks(n)}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                      numBooks === n
                        ? 'bg-purple-500/20 border-purple-500/50 text-purple-300'
                        : 'bg-white/3 border-white/5 text-gray-500 hover:border-white/15 hover:text-gray-300'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {selected.size > 1 && (
                <p className="mt-2 text-xs text-gray-500">
                  Total: up to <span className="text-white font-medium">{selected.size * numBooks}</span> books across {selected.size} genres
                </p>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-white/5">
            <button
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl text-sm text-gray-400 hover:text-white hover:bg-white/5 border border-white/5 hover:border-white/15 transition-all"
            >
              Cancel
            </button>
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleStart}
              className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-purple-500 to-indigo-600 text-white shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40 transition-shadow flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              Start Scraping
            </motion.button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
