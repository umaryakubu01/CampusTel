const dateFormat = new Intl.DateTimeFormat('en-NG', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos',
});
const timeFormat = new Intl.DateTimeFormat('en-NG', {
  hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Africa/Lagos',
});

export default function DateCell({ value }) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return <span>—</span>;
  return <time dateTime={date.toISOString()} className="date-cell">
    <span>{dateFormat.format(date)}</span><span>{timeFormat.format(date)}</span>
  </time>;
}
