import { SearchX } from 'lucide-react';

export default function EmptyState({ title = 'Nothing here yet', text = 'Your information will appear here when it is available.' }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><SearchX size={22} /></span>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
