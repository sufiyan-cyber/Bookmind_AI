import { Routes, Route, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import Dashboard from './pages/Dashboard'
import BookDetail from './pages/BookDetail'
import QnA from './pages/QnA'

const pageTransition = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.25, 0.1, 0.25, 1] } },
  exit: { opacity: 0, y: -12, transition: { duration: 0.25 } },
}

function App() {
  const location = useLocation()

  return (
    <div className="min-h-screen flex flex-col">
      {/* Glassmorphism Navbar */}
      <nav className="sticky top-0 z-50 border-b border-white/[0.04]" style={{ background: 'rgba(10,10,15,0.75)', backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)' }}>
        <div className="max-w-7xl mx-auto flex items-center justify-between px-5 py-3">
          <NavLink to="/" className="flex items-center gap-2.5 group">
            <motion.div
              initial={{ rotateY: 90, opacity: 0 }}
              animate={{ rotateY: 0, opacity: 1 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
              className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-purple-500/25 group-hover:shadow-purple-500/40 transition-shadow"
            >
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </motion.div>
            <span className="text-lg font-bold text-gradient">BookMind</span>
          </NavLink>

          <div className="flex items-center gap-1">
            {[{ to: '/', label: 'Dashboard', end: true }, { to: '/ask', label: 'Ask AI' }].map(link => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                    isActive ? 'bg-purple-500/15 text-purple-400' : 'text-gray-400 hover:text-white hover:bg-white/5'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </div>
        </div>
      </nav>

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<motion.div {...pageTransition}><Dashboard /></motion.div>} />
            <Route path="/books/:id" element={<motion.div {...pageTransition}><BookDetail /></motion.div>} />
            <Route path="/ask" element={<motion.div {...pageTransition}><QnA /></motion.div>} />
          </Routes>
        </AnimatePresence>
      </main>
    </div>
  )
}

export default App
