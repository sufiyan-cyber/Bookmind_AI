/**
 * CollectionsSidebar — left panel showing all collections.
 *
 * Props:
 *   collections         — array from useCollections hook
 *   activeCollectionId  — currently selected collection id (or null for "All")
 *   onSelect(id|null)   — called when a collection is clicked
 *   onCreate(name)      — called when a new collection is submitted
 *   totalBooks          — total book count for "All Books" badge
 */

import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

export default function CollectionsSidebar({
  collections,
  activeCollectionId,
  onSelect,
  onCreate,
  totalBooks,
}) {
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [saving, setSaving] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    if (creating) inputRef.current?.focus()
  }, [creating])

  const handleCreate = async (e) => {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    setSaving(true)
    try {
      await onCreate(name)
      setNewName('')
      setCreating(false)
    } catch (err) {
      console.error('Failed to create collection:', err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <aside className="w-52 flex-shrink-0 pr-4">
      <div
        className="sticky top-[73px] rounded-2xl overflow-hidden"
        style={{ background: '#0e0e18', border: '1px solid rgba(255,255,255,0.05)' }}
      >
        {/* Header */}
        <div className="px-4 pt-4 pb-3 border-b border-white/5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Collections</span>
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => setCreating(true)}
              title="New Collection"
              className="w-6 h-6 rounded-md flex items-center justify-center text-gray-500 hover:text-purple-400 hover:bg-purple-500/10 transition-all"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
            </motion.button>
          </div>
        </div>

        {/* Items */}
        <div className="py-2">
          {/* All Books */}
          <button
            onClick={() => onSelect(null)}
            className={`w-full flex items-center justify-between px-4 py-2.5 text-sm transition-all group ${
              activeCollectionId === null
                ? 'text-purple-300 bg-purple-500/10'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
              All Books
            </span>
            {totalBooks > 0 && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                activeCollectionId === null
                  ? 'bg-purple-500/20 text-purple-300'
                  : 'bg-white/8 text-gray-500'
              }`}>
                {totalBooks}
              </span>
            )}
          </button>

          {/* Divider */}
          {collections.length > 0 && <div className="mx-4 my-1 h-px bg-white/5" />}

          {/* Collection items */}
          <AnimatePresence initial={false}>
            {collections.map(col => (
              <motion.button
                key={col.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.2 }}
                onClick={() => onSelect(col.id)}
                className={`w-full flex items-center justify-between px-4 py-2.5 text-sm transition-all group ${
                  activeCollectionId === col.id
                    ? 'text-purple-300 bg-purple-500/10'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                  </svg>
                  <span className="truncate">{col.name}</span>
                </span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium flex-shrink-0 ${
                  activeCollectionId === col.id
                    ? 'bg-purple-500/20 text-purple-300'
                    : 'bg-white/8 text-gray-500'
                }`}>
                  {col.book_count ?? 0}
                </span>
              </motion.button>
            ))}
          </AnimatePresence>

          {/* New collection inline form */}
          <AnimatePresence>
            {creating && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                onSubmit={handleCreate}
                className="px-3 pb-2 pt-1"
              >
                <input
                  ref={inputRef}
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  onKeyDown={e => e.key === 'Escape' && setCreating(false)}
                  placeholder="Collection name..."
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white/5 border border-purple-500/30 text-white placeholder-gray-600 focus:outline-none focus:border-purple-500/60 transition-all"
                />
                <div className="flex gap-2 mt-2">
                  <button
                    type="submit"
                    disabled={saving || !newName.trim()}
                    className="flex-1 py-1.5 rounded-lg text-[11px] font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30 hover:bg-purple-500/30 disabled:opacity-40 transition-all"
                  >
                    {saving ? '...' : 'Create'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setCreating(false); setNewName('') }}
                    className="flex-1 py-1.5 rounded-lg text-[11px] text-gray-500 hover:text-gray-300 border border-white/5 hover:bg-white/5 transition-all"
                  >
                    Cancel
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {collections.length === 0 && !creating && (
            <p className="px-4 py-3 text-[11px] text-gray-600 leading-relaxed">
              Click <span className="text-purple-500">+</span> to create your first collection.
            </p>
          )}
        </div>
      </div>
    </aside>
  )
}
