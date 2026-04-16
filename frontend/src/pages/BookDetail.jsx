import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import api from '../api'
import { StarRating, GenreBadge } from '../components/BookCard'
import { BookDetailSkeleton } from '../components/Skeletons'

export default function BookDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [book, setBook] = useState(null)
  const [recs, setRecs] = useState([])
  const [loading, setLoading] = useState(true)
  const [recsLoading, setRecsLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    setLoading(true); setError(null)
    api.get(`/books/${id}/`).then(r => setBook(r.data)).catch(() => setError('Book not found.')).finally(() => setLoading(false))
  }, [id])

  useEffect(() => {
    setRecsLoading(true)
    api.get(`/books/${id}/recommend/`).then(r => setRecs(r.data.recommendations || [])).catch(() => {}).finally(() => setRecsLoading(false))
  }, [id])

  if (loading) return <BookDetailSkeleton />

  if (error || !book) return (
    <div className="max-w-4xl mx-auto px-6 py-16 text-center">
      <div className="glass-card p-12 space-y-4">
        <p className="text-red-400 font-medium">{error || 'Book not found.'}</p>
        <button onClick={() => navigate('/')} className="px-5 py-2.5 rounded-xl bg-purple-500/20 text-purple-300 text-sm font-medium hover:bg-purple-500/30 transition">← Back</button>
      </div>
    </div>
  )

  const sentimentColors = { positive: 'bg-emerald-500', negative: 'bg-red-500', neutral: 'bg-gray-500' }
  const sentimentBadge = { positive: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30', negative: 'bg-red-500/15 text-red-400 border-red-500/30', neutral: 'bg-gray-500/15 text-gray-400 border-gray-500/30' }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {/* Back button */}
      <motion.button initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} onClick={() => navigate('/')}
        className="flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-6 transition-colors group">
        <svg className="w-4 h-4 group-hover:-translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
        Back to Dashboard
      </motion.button>

      {/* ═══ Cover Header with gradient overlay ═══ */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="relative rounded-2xl overflow-hidden mb-8">
        <div className="h-64 sm:h-72" style={{ background: `linear-gradient(135deg, #1a1a28, #0f0f18)` }}>
          {book.cover_image_url && (
            <img src={book.cover_image_url} alt="" className="w-full h-full object-cover opacity-30 blur-sm" />
          )}
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0f] via-[#0a0a0f]/60 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8 flex items-end gap-6">
          <img src={book.cover_image_url || 'https://placehold.co/120x180/12121a/8b5cf6?text=No+Cover'} alt={book.title}
            className="w-24 sm:w-32 rounded-xl shadow-2xl ring-1 ring-white/10 shrink-0 -mb-2"
            onError={e => { e.target.src = 'https://placehold.co/120x180/12121a/8b5cf6?text=No+Cover' }} />
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight tracking-tight">{book.title}</h1>
            <p className="text-gray-400 mt-1 font-medium">by {book.author}</p>
            <div className="flex flex-wrap items-center gap-3 mt-3">
              <StarRating rating={book.rating} size="lg" />
              <GenreBadge genre={book.genre} />
              {book.sentiment && (
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${sentimentBadge[book.sentiment] || sentimentBadge.neutral}`}>
                  {book.sentiment === 'positive' ? '😊' : book.sentiment === 'negative' ? '😔' : '😐'} {book.sentiment}
                </span>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {/* ═══ Two-column layout ═══ */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        {/* Left 65% — Description + AI Summary + Sentiment */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="lg:col-span-3 space-y-6">
          <div>
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Description</h2>
            <p className="text-gray-300 text-sm leading-relaxed">{book.description || 'No description available.'}</p>
          </div>

          {book.summary && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}
              className="glass-card p-5 border-purple-500/15 glow-purple">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-purple-500/20">
                  <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" /></svg>
                </div>
                <h2 className="text-sm font-bold text-purple-400 uppercase tracking-wider">AI Summary</h2>
              </div>
              <p className="text-gray-300 text-sm leading-relaxed">{book.summary}</p>
            </motion.div>
          )}

          {/* Sentiment bar */}
          {book.sentiment && (
            <div className="glass-card p-5">
              <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Sentiment Analysis</h2>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-2 rounded-full bg-white/5 overflow-hidden">
                  <motion.div initial={{ width: 0 }} animate={{ width: book.sentiment === 'positive' ? '85%' : book.sentiment === 'negative' ? '30%' : '50%' }}
                    transition={{ duration: 0.8, delay: 0.5 }}
                    className={`h-2 rounded-full ${sentimentColors[book.sentiment]}`} />
                </div>
                <span className="text-xs font-semibold text-gray-300 capitalize w-16">{book.sentiment}</span>
              </div>
            </div>
          )}

          {book.book_url && (
            <a href={book.book_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-purple-400 hover:text-purple-300 transition-colors font-medium">
              View on books.toscrape.com
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
            </a>
          )}
        </motion.div>

        {/* Right 35% — Recommendations */}
        <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 }} className="lg:col-span-2">
          <div className="glass-card p-5 sticky top-20">
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <svg className="w-4 h-4 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
              You Might Also Like
            </h2>
            {recsLoading ? (
              <div className="space-y-3">{[1,2,3].map(i => (
                <div key={i} className="flex gap-3 p-2"><div className="w-12 h-16 skeleton rounded-lg shrink-0" /><div className="flex-1 space-y-2"><div className="h-3 skeleton w-3/4" /><div className="h-2.5 skeleton w-1/2" /></div></div>
              ))}</div>
            ) : recs.length === 0 ? (
              <p className="text-xs text-gray-500">No recommendations yet.</p>
            ) : (
              <div className="space-y-2">{recs.map(rec => (
                <motion.div key={rec.id} whileHover={{ x: 4 }} onClick={() => navigate(`/books/${rec.id}`)}
                  className="flex items-center gap-3 p-2.5 rounded-xl cursor-pointer hover:bg-white/5 transition-colors group">
                  <img src={rec.cover_image_url || 'https://placehold.co/48x64/12121a/8b5cf6?text=...'} alt={rec.title}
                    className="w-12 h-16 rounded-lg object-cover shrink-0 ring-1 ring-white/5"
                    onError={e => { e.target.src = 'https://placehold.co/48x64/12121a/8b5cf6?text=...' }} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-gray-300 group-hover:text-purple-400 transition-colors line-clamp-2">{rec.title}</p>
                    <p className="text-[10px] text-gray-500 mt-0.5">{rec.author}</p>
                  </div>
                </motion.div>
              ))}</div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  )
}
