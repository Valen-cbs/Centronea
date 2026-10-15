export default function AdminAnalyticsSelect({ label, value, onChange, options }) {
  return <label className="admin-home-compact-select">
    <span aria-hidden="true">{options.find(option => option.value === value)?.label}</span>
    <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    <span className="admin-home-select-chevron" aria-hidden="true" />
  </label>;
}
