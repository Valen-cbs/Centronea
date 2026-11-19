export default function CarDetailSkeleton() {
  return (
    <div aria-hidden="true" className="section-shell !max-w-[1600px] !px-2.5 xs:!px-3 sm:!px-6 lg:!px-8 space-y-3.5 sm:space-y-4">
      <div className="flex h-[38px] items-center">
        <div className="h-4 w-36 rounded-full skeleton" />
      </div>
      <section className="!mt-1 grid min-w-0 items-start gap-4 sm:!mt-2 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-6">
        <div className="space-y-2.5 sm:space-y-4">
          <div className="aspect-[4/3] rounded-2xl skeleton" />
          <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="aspect-[4/3] rounded-lg sm:rounded-xl skeleton" />
            ))}
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-dm-800 dark:bg-dm-900 sm:p-5">
            <div className="h-3 w-20 rounded-full skeleton" />
            <div className="h-10 w-4/5 rounded-xl skeleton" />
            <div className="h-7 w-2/3 rounded-lg skeleton" />
            <div className="h-20 rounded-xl skeleton" />
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div className="h-11 rounded-xl skeleton" />
              <div className="h-11 rounded-xl skeleton" />
            </div>
            <div className="h-28 rounded-xl skeleton" />
          </div>
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-dm-800 dark:bg-dm-900 sm:p-5">
            <div className="h-4 w-24 rounded-full skeleton" />
            <div className="h-20 rounded-xl skeleton" />
          </div>
        </div>
      </section>
    </div>
  );
}
