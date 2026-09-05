export default function CarDetailSkeleton() {
  return (
    <div className="section-shell space-y-8">
      <div className="h-6 w-40 rounded-full skeleton" />

      <section className="glass-panel overflow-hidden p-4 shadow-md sm:p-6 lg:p-8">
        <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-4">
            <div className="aspect-[4/3] rounded-[2rem] skeleton" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="aspect-[4/3] rounded-2xl skeleton" />
              ))}
            </div>
          </div>

          <div className="space-y-5">
            <div className="h-5 w-24 rounded-full skeleton" />
            <div className="h-10 w-4/5 rounded-2xl skeleton" />
            <div className="h-24 rounded-[2rem] skeleton" />
            <div className="h-14 rounded-2xl skeleton" />
            <div className="h-40 rounded-[2rem] skeleton" />
          </div>
        </div>
      </section>
    </div>
  );
}
