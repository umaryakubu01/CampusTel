import StatusBadge from '../common/StatusBadge';

export default function StatCard({ title, value, status, detail, tone, icon: Icon }) {
  return <article className={`stat-card stat-card--${tone}`} aria-label={title}>
    <span className="stat-icon"><Icon size={24} strokeWidth={1.8} aria-hidden="true" /></span>
    <h2>{title}</h2><div className="stat-value-line"><strong>{new Intl.NumberFormat('en-NG').format(value)}</strong>
      <StatusBadge status={status}>{detail}</StatusBadge>
    </div>
  </article>;
}
