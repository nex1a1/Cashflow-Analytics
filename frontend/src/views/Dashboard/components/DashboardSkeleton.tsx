
export default function DashboardSkeleton() {
  const shimmer = 'bg-surface-elevated/50 animate-pulse';
  const surface = 'bg-surface-hover';
  const border = 'border-line';

  return (
    <div role="status" aria-busy="true" aria-label="กำลังโหลดข้อมูล" className="w-full pb-10 flex flex-col gap-4 animate-in fade-in duration-300">
      {/* What is left + the income / spending bars */}
      <div className={`h-[170px] w-full border ${border} ${surface} ${shimmer}`} />

      {/* Money flow + limits */}
      <div className="grid grid-cols-[minmax(0,1fr)_440px] gap-4">
        <div className={`h-[400px] rounded-none border ${border} ${surface} ${shimmer}`} />
        <div className={`h-[400px] rounded-none border ${border} ${surface} ${shimmer}`} />
      </div>

      {/* Categories */}
      <div className={`h-[430px] w-full rounded-none border ${border} ${surface} ${shimmer}`} />

      {/* Cashflow Table Skeleton */}
      <div className={`h-[400px] w-full rounded-none border ${border} ${surface} ${shimmer}`} />

    </div>
  );
}
