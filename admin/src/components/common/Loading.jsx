export default function Loading({ label = 'Loading…', fullPage = false }) {
  return <div className={`loading ${fullPage ? 'loading--page' : ''}`} role="status" aria-live="polite">
    <span className="spinner" aria-hidden="true" /><span>{label}</span>
  </div>;
}
