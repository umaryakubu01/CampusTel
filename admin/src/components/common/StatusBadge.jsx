const labels = {
  pending: 'Pending', reviewing: 'Reviewing', resolved: 'Resolved', open: 'Open',
  in_progress: 'In Progress', closed: 'Closed', active: 'Active', inactive: 'Inactive',
};

export default function StatusBadge({ status, children }) {
  const key = String(status ?? '').trim().toLowerCase().replace(/[ -]+/g, '_');
  return <span className={`status-badge status--${Object.hasOwn(labels, key) ? key : 'unknown'}`}>
    {children ?? labels[key] ?? 'Unknown'}
  </span>;
}
