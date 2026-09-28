export default function CarDetailSkeleton() {
  return (
    <div className="section-shell !px-2.5 xs:!px-3 sm:!px-6 lg:!px-8 space-y-3.5 sm:space-y-4">
      <div className="h-6 w-28 rounded-full skeleton" />

      <section className="glass-panel overflow-hidden p-2 xs:p-2.5 sm:p-6 lg:p-8 rounded-2xl sm:rounded-3xl lg:rounded-[2rem] shadow-sm sm:shadow-md">
        <div className="grid gap-3.5 sm:gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-stretch">
          <div className="space-y-2.5 sm:space-y-4">
            <div className="aspect-[4/3] rounded-xl sm:rounded-2xl lg:rounded-[2rem] skeleton" />
            <div className="grid grid-cols-2 gap-1.5 sm:gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="aspect-[4/3] rounded-lg sm:rounded-xl skeleton" />
              ))}
            </div>
          </div>

          <div className="flex h-full flex-col gap-3 p-3.5 xs:p-4 sm:gap-5 sm:p-6 rounded-xl sm:rounded-2xl lg:rounded-[2rem] glass-panel">
            <div className="h-4 w-20 rounded-full skeleton" />
            <div className="h-8 w-4/5 rounded-xl skeleton" />
            <div className="h-20 rounded-xl skeleton" />
            <div className="h-12 rounded-xl skeleton" />
            <div className="min-h-28 flex-1 rounded-xl skeleton" />
          </div>
        </div>
      </section>
    </div>
  );
}
