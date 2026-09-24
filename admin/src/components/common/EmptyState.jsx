import { Inbox } from 'lucide-react';

export default function EmptyState({ title, description = 'New records will appear here when students submit them.' }) {
  return <div className="empty-state"><span className="empty-icon"><Inbox size={25} aria-hidden="true" /></span>
    <h3>{title}</h3><p>{description}</p>
  </div>;
}
