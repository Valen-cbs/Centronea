export default function LoadingGrid({ items = 12, catalog = false }) {
  return (
    <div className={`grid grid-cols-1 items-stretch sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${catalog ? 'gap-5 2xl:gap-6' : 'gap-6'}`}>
      {Array.from({ length: items }).map((_, index) => (
        <div key={index} className={catalog ? "overflow-hidden rounded-[20px] border border-slate-200 bg-white dark:border-white/10 dark:bg-[#101214]" : "glass-panel overflow-hidden"}>
          <div className={`skeleton w-full ${catalog ? 'aspect-[16/10]' : 'h-56'}`} />
          {catalog ? <div className="p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="skeleton h-4 w-20 rounded-full" />
              <div className="skeleton h-5 w-12 rounded-md" />
            </div>
            <div className="skeleton mt-1.5 h-5 w-3/4 rounded-md" />
            <div className="mt-2 flex gap-1.5">
              <div className="skeleton h-7 w-16 rounded-full" />
              <div className="skeleton h-7 w-24 rounded-full" />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-2 dark:border-white/[0.08]">
              <div className="skeleton h-6 w-1/2 rounded-md" />
              <div className="skeleton h-10 w-16 rounded-md" />
            </div>
          </div> : <div className="space-y-4 p-5">
            <div className="skeleton h-4 w-28 rounded-full" />
            <div className="skeleton h-8 w-3/4 rounded-full" />
            <div className="skeleton h-4 w-full rounded-full" />
            <div className="skeleton h-4 w-5/6 rounded-full" />
            <div className="skeleton h-12 w-full rounded-2xl" />
          </div>}
        </div>
      ))}
    </div>
  );
}
