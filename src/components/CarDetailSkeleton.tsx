export default function CarDetailSkeleton() {
  return (
    <div aria-hidden="true" className="section-shell car-detail-shell !px-2.5 xs:!px-3 sm:!px-6 lg:!px-8 space-y-3.5 sm:space-y-4">
      <div className="flex h-[38px] items-center">
        <div className="h-4 w-36 rounded-full skeleton" />
      </div>
      <section className="!mt-1 car-detail-overview sm:!mt-2">
        <div className="min-w-0 space-y-2.5 sm:space-y-4">
          <div className="car-detail-photo rounded-2xl skeleton" />
          <div className="flex gap-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="car-detail-thumbnail aspect-[4/3] rounded-lg skeleton" />
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-3.5 px-3 lg:px-0">
          <div className="h-4 w-20 rounded-full skeleton" />
          <div className="h-9 w-4/5 rounded-xl skeleton" />
          <div className="h-7 w-2/3 rounded-lg skeleton" />
          <div className="h-12 w-3/5 rounded-lg skeleton" />
          <div className="car-detail-actions">
            <div className="h-11 rounded-xl skeleton" />
            <div className="h-11 rounded-xl skeleton" />
          </div>
          <div className="h-36 rounded-xl skeleton" />
        </div>
      </section>
      <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-dm-800 sm:pt-6">
        <div className="h-5 w-28 rounded-full skeleton" />
        <div className="h-20 rounded-xl skeleton" />
      </div>
    </div>
  );
}
