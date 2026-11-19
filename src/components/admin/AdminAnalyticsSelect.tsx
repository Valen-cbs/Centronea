export default function AdminAnalyticsSelect<Value extends string>({ label, value, onChange, options }: {
  label: string;
  value: Value;
  onChange: (value: Value) => void;
  options: readonly { value: Value; label: string }[];
}) {
  return <div className="admin-analytics-segments" role="group" aria-label={label}>
    {options.map(option => <button key={option.value} type="button" className="touch-manipulation" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}
  </div>;
}
