export function BookCardSkeleton() {
  return (
    <div className="rounded-2xl overflow-hidden" style={{ background: '#12121a', border: '1px solid rgba(255,255,255,0.04)' }}>
      <div className="aspect-[2/3] skeleton" />
      <div className="p-3.5 space-y-2.5">
        <div className="h-4 skeleton w-4/5" />
        <div className="h-3 skeleton w-1/2" />
        <div className="flex gap-1">{[1,2,3,4,5].map(i => <div key={i} className="w-3.5 h-3.5 skeleton rounded-full" />)}</div>
      </div>
    </div>
  )
}

export function BookDetailSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="h-5 skeleton w-36 mb-8 rounded-lg" />
      <div className="relative rounded-2xl overflow-hidden mb-8">
        <div className="h-72 skeleton" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        <div className="lg:col-span-3 space-y-4">
          <div className="h-4 skeleton w-full" /><div className="h-4 skeleton w-full" /><div className="h-4 skeleton w-2/3" />
          <div className="h-[1px] bg-white/5 my-4" />
          <div className="glass-card p-5 space-y-3"><div className="h-5 skeleton w-1/4" /><div className="h-4 skeleton w-full" /><div className="h-4 skeleton w-5/6" /></div>
        </div>
        <div className="lg:col-span-2 glass-card p-5 space-y-3 h-fit">
          <div className="h-4 skeleton w-2/3 mb-4" />
          {[1,2,3].map(i => <div key={i} className="flex gap-3 p-2"><div className="w-12 h-16 skeleton rounded-lg shrink-0" /><div className="flex-1 space-y-2"><div className="h-3 skeleton w-3/4" /><div className="h-2.5 skeleton w-1/2" /></div></div>)}
        </div>
      </div>
    </div>
  )
}

export function LoadingDots() {
  return (
    <div className="flex items-center gap-1.5">
      {[0,1,2].map(i => (
        <div key={i} className="w-2 h-2 rounded-full bg-purple-400" style={{ animation: 'pulse-dot 1.4s infinite ease-in-out both', animationDelay: `${i*0.16}s` }} />
      ))}
    </div>
  )
}
