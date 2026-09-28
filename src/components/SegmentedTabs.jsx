export default function SegmentedTabs({
  tabs = [],
  activeTab,
  onChange,
  className = '',
}) {
  return (
    <div
      role="tablist"
      className={`w-full sm:w-auto flex items-center p-1 rounded-xl sm:rounded-2xl bg-slate-100/90 dark:bg-dm-800/90 border border-slate-200/80 dark:border-dm-700/80 shadow-inner dark:shadow-none ${className}`}
    >
      {tabs.map((tab) => {
        const isSelected = activeTab === tab.value;
        return (
          <button
            key={tab.value}
            role="tab"
            aria-selected={isSelected}
            type="button"
            onClick={() => onChange?.(tab.value)}
            className={`relative flex-1 sm:flex-initial h-full flex items-center justify-center px-2.5 sm:px-4 text-xs sm:text-sm font-semibold transition-colors duration-200 z-10 select-none text-center ${
              isSelected
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:text-dm-400 dark:hover:text-white'
            }`}
          >
            {isSelected && (
              <div
                className="absolute inset-0 rounded-lg sm:rounded-xl bg-white dark:bg-dm-950 shadow-sm border border-slate-200/70 dark:border-dm-700 -z-10 animate-card-fade-in"
              />
            )}
            <span className="truncate">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
