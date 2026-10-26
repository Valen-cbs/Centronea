export default function AdminAnalyticsSelect({ label, value, onChange, options }) {
  return <div className="admin-analytics-segments" role="group" aria-label={label}>
    {options.map(option => <button key={option.value} type="button" className="touch-manipulation" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}
  </div>;
}
