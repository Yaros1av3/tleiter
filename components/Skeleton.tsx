/* Серые «силуэты» вместо крутящегося круга, пока грузятся данные */

export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`sk ${className}`} />;
}

/* Готовый набор: список карточек */
export function SkeletonList({ rows = 5, withAvatar = true }: { rows?: number; withAvatar?: boolean }) {
  return (
    <div className="space-y-3 no-stagger" role="status" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="no-stagger flex items-center gap-3 rounded-[20px] bg-white p-4 ring-1 ring-[#ece6d3]" style={{ opacity: 1 - i * 0.12 }}>
          {withAvatar && <Skeleton className="h-12 w-12 shrink-0 !rounded-full" />}
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* Готовый набор: большая карточка + сетка */
export function SkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3 no-stagger" role="status" aria-label="Loading">
      <Skeleton className="h-32 w-full !rounded-[24px]" />
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: count }).map((_, i) => (
          <Skeleton key={i} className="h-24 !rounded-[20px]" />
        ))}
      </div>
    </div>
  );
}