import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import api from '../api'

const SUGGESTIONS = [
  'What fantasy books do you have?',
  'Recommend a book about science',
  'Which books have the highest ratings?',
]

export default function QnA() {
  const navigate = useNavigate()
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(true)
  const endRef = useRef(null)
  const inputRef = useRef(null)

  const scroll = () => endRef.current?.scrollIntoView({ behavior: 'smooth' })
  useEffect(() => { scroll() }, [messages, loading])

  // Load chat history
  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/books/chat-history/')
        const h = res.data.history || []
        const msgs = []
        ;[...h].reverse().forEach(e => {
          msgs.push({ type: 'question', text: e.question, id: `q-${e.id}` })
          msgs.push({ type: 'answer', text: e.answer, sources: e.sources_list || [], id: `a-${e.id}` })
        })
        setMessages(msgs)
      } catch {} finally { setHistoryLoading(false) }
    })()
  }, [])

  const handleSubmit = async (e) => {
    e?.preventDefault()
    const q = input.trim()
    if (!q || loading) return
    setMessages(p => [...p, { type: 'question', text: q, id: `q-${Date.now()}` }])
    setInput('')
    setLoading(true)
    try {
      const res = await api.post('/books/ask/', { question: q })
      setMessages(p => [...p, { type: 'answer', text: res.data.answer, sources: res.data.sources_list || [], id: `a-${res.data.id || Date.now()}` }])
    } catch {
      setMessages(p => [...p, { type: 'answer', text: 'Sorry, something went wrong. Please ensure books are scraped first.', sources: [], id: `err-${Date.now()}`, isError: true }])
    } finally { setLoading(false); inputRef.current?.focus() }
  }

  const askSuggestion = (s) => { setInput(s); setTimeout(() => { setInput(s); handleSubmit({ preventDefault: () => {} }) }, 50) }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 flex flex-col" style={{ height: 'calc(100vh - 57px)' }}>
      {/* Header */}
      <div className="py-6 shrink-0">
        <h1 className="text-2xl font-bold text-white">Ask <span className="text-gradient">BookMind</span></h1>
        <p className="text-gray-500 text-sm mt-1">AI-powered Q&A about your book collection</p>
      </div>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto pr-1 space-y-4 min-h-0 pb-2">
        {historyLoading && (
          <div className="flex justify-center py-8">
            <div className="flex items-center gap-3 text-gray-500 text-sm">
              <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
              Loading history...
            </div>
          </div>
        )}

        {/* Empty state with suggestions */}
        {!historyLoading && messages.length === 0 && (
          <div className="flex-1 flex items-center justify-center py-16">
            <div className="text-center space-y-5 max-w-md">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-purple-500/20 to-indigo-500/20 flex items-center justify-center">
                <svg className="w-7 h-7 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" /></svg>
              </div>
              <h3 className="text-lg font-semibold text-white">Start a conversation</h3>
              <p className="text-gray-500 text-sm">Try one of these:</p>
              <div className="space-y-2">
                {SUGGESTIONS.map((s, i) => (
                  <motion.button key={i} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    onClick={() => askSuggestion(s)}
                    className="block w-full text-left px-4 py-3 rounded-xl text-sm text-gray-300 hover:text-purple-300 transition-colors"
                    style={{ background: '#12121a', border: '1px solid rgba(255,255,255,0.05)' }}>
                    "{s}"
                  </motion.button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Messages */}
        <AnimatePresence>
          {messages.map(msg => (
            <motion.div key={msg.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}
              className={`flex ${msg.type === 'question' ? 'justify-end' : 'justify-start'}`}>
              {msg.type === 'question' ? (
                <div className="max-w-[80%] px-4 py-3 rounded-2xl rounded-br-sm text-sm text-white"
                  style={{ background: 'linear-gradient(135deg, rgba(139,92,246,0.3), rgba(99,102,241,0.3))', border: '1px solid rgba(139,92,246,0.3)' }}>
                  {msg.text}
                </div>
              ) : (
                <div className="max-w-[88%] space-y-2.5">
                  <div className={`px-5 py-4 rounded-2xl rounded-bl-sm text-sm leading-relaxed ${msg.isError ? 'text-red-400' : 'text-gray-300'}`}
                    style={{ background: '#12121a', border: '1px solid rgba(255,255,255,0.05)' }}>
                    <div className="flex items-center gap-2 mb-2.5">
                      <div className="w-5 h-5 rounded-md bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center shrink-0">
                        <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" /></svg>
                      </div>
                      <span className="text-xs font-semibold text-purple-400">BookMind AI</span>
                    </div>
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  </div>
                  {/* Clickable source chips */}
                  {msg.sources?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pl-1">
                      <span className="text-[10px] text-gray-500 self-center mr-1">Sources:</span>
                      {msg.sources.map((src, i) => (
                        <button key={i} onClick={() => {
                          // Navigate to book detail if we can find the book
                          // For now, chips are visual indicators
                        }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] bg-purple-500/10 text-purple-300 border border-purple-500/15 hover:bg-purple-500/20 transition-colors cursor-default"
                          title={src}>
                          📚 {src.length > 28 ? src.slice(0,28) + '…' : src}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Loading */}
        {loading && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex justify-start">
            <div className="px-5 py-4 rounded-2xl rounded-bl-sm" style={{ background: '#12121a', border: '1px solid rgba(255,255,255,0.05)' }}>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-5 h-5 rounded-md bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center">
                  <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" /></svg>
                </div>
                <span className="text-xs font-semibold text-purple-400">BookMind AI</span>
              </div>
              <div className="flex items-center gap-2 text-gray-400 text-sm">
                <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
                Thinking...
              </div>
            </div>
          </motion.div>
        )}
        <div ref={endRef} />
      </div>

      {/* Input Bar — pinned to bottom */}
      <div className="pt-3 pb-4 shrink-0 border-t border-white/[0.04]">
        <form onSubmit={handleSubmit} className="flex gap-2.5">
          <input ref={inputRef} type="text" value={input} onChange={e => setInput(e.target.value)}
            placeholder="Ask a question about the books..." disabled={loading}
            className="flex-1 px-4 py-3 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50 transition-all disabled:opacity-50"
            style={{ background: 'rgba(18,18,26,0.8)', border: '1px solid rgba(255,255,255,0.06)' }} />
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} type="submit" disabled={loading || !input.trim()}
            className="px-4 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-sm font-semibold shadow-lg shadow-purple-500/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" /></svg>
            Send
          </motion.button>
        </form>
      </div>
    </div>
  )
}
