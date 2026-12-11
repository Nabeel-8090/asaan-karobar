import { Star } from 'lucide-react';

export default function StarRating({ rating, count, compact = false }) {
  return (
    <span className={`rating${compact ? ' rating-compact' : ''}`} aria-label={`${rating} out of 5 stars`}>
      <span className="rating-stars" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <Star key={index} size={14} fill={index < Math.round(rating) ? 'currentColor' : 'none'} />
        ))}
      </span>
      <span>{rating.toFixed(1)}</span>
      {count != null && <span className="rating-count">({count})</span>}
    </span>
  );
}
