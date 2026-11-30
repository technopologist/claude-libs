import { Link } from 'react-router-dom';
import { DOMAIN } from '../config/domain';
import { formatPrice } from '../utils/pricing';
import { formatDuration } from '../utils/time';

export function ResourceImage({ resource, size = '' }) {
  return (
    <div className={`resource-image ${size}`} style={{ background: resource.color ?? 'var(--primary-soft)' }}>
      <span aria-hidden="true">{resource.emoji}</span>
    </div>
  );
}

export default function ResourceCard({ resource }) {
  return (
    <Link to={`/r/${resource.id}`} className="card">
      <ResourceImage resource={resource} />
      <div className="card-body">
        <span className="muted small">{resource.category}</span>
        <h3 className="card-title">{resource.name}</h3>
        <p className="muted small clamp">{resource.description}</p>
      </div>
      <div className="card-footer">
        <span>
          <strong className="price">{formatPrice(resource.pricePerSlot)}</strong>
          <span className="muted small"> / {formatDuration(DOMAIN.slotMinutes)}</span>
        </span>
        <span className="btn btn-primary btn-sm">Book</span>
      </div>
    </Link>
  );
}
