/**
 * SkeletonLoader & DashboardSkeleton — Clean matte Ink placeholders while fetching.
 */
export default function SkeletonLoader({ lines = 3, className = '' }) {
  return (
    <div className={`flex flex-col gap-2.5 animate-pulse ${className}`} aria-hidden="true">
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="h-3.5 rounded-md"
          style={{
            width: idx === lines - 1 ? '62%' : '100%',
            backgroundColor: 'var(--bg-elevated)',
          }}
        />
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 pt-6 flex flex-col gap-4 animate-pulse" aria-label="Loading forecast">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 desk-panel h-72 p-6 flex flex-col justify-between">
          <div className="h-4 w-44 rounded" style={{ backgroundColor: 'var(--bg-elevated)' }} />
          <div className="h-16 w-40 rounded" style={{ backgroundColor: 'var(--bg-elevated)' }} />
          <div className="h-8 w-full rounded" style={{ backgroundColor: 'var(--bg-elevated)' }} />
        </div>
        <div className="lg:col-span-5 desk-panel h-72 p-6 flex flex-col justify-between">
          <div className="h-4 w-32 rounded" style={{ backgroundColor: 'var(--bg-elevated)' }} />
          <div className="h-44 w-full rounded-xl" style={{ backgroundColor: 'var(--bg-elevated)' }} />
        </div>
      </div>

      <div className="desk-panel h-48 p-5" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="desk-panel h-56 p-5" />
        <div className="desk-panel h-56 p-5" />
      </div>
    </div>
  );
}
