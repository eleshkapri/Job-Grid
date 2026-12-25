export function SkeletonBlock({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]/60 ${className}`}
    />
  );
}

export function StatCardsSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-busy="true" aria-label="Loading summary metrics">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="jg-card p-5 space-y-3">
          <SkeletonBlock className="h-3 w-24 rounded-full" />
          <SkeletonBlock className="h-9 w-16 rounded-lg" />
          <SkeletonBlock className="h-5 w-28 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton({ count = 8, className = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' }) {
  return (
    <div className={`grid gap-4 ${className}`} aria-busy="true" aria-label="Loading items">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="jg-card p-5 h-48 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-start justify-between">
              <SkeletonBlock className="w-10 h-10 rounded-xl" />
              <SkeletonBlock className="h-5 w-20 rounded-full" />
            </div>
            <SkeletonBlock className="h-4 w-4/5" />
            <SkeletonBlock className="h-3 w-1/2" />
          </div>
          <SkeletonBlock className="h-8 w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }) {
  return (
    <div className="divide-y divide-[var(--border-hairline)] p-4 space-y-3" aria-busy="true" aria-label="Loading table rows">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 pt-3 first:pt-0">
          <div className="space-y-1.5 flex-1">
            <SkeletonBlock className="h-4 w-48 max-w-full" />
            <SkeletonBlock className="h-3 w-28" />
          </div>
          <SkeletonBlock className="h-6 w-20 rounded-full shrink-0" />
          <SkeletonBlock className="h-4 w-16 hidden sm:block shrink-0" />
          <SkeletonBlock className="h-4 w-20 hidden md:block shrink-0" />
        </div>
      ))}
    </div>
  );
}
