import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatPrice } from '../api.js';
import StarRating from './StarRating.jsx';

export default function ProductCard({ product, onAdd }) {
  return (
    <article className={`product-card accent-${product.accent || 'neutral'}`}>
      <Link to={`/products/${product.slug}`} className="product-card-image" aria-label={`View ${product.title}`}>
        {product.images?.[0] && <img src={product.images[0]} alt={product.title} loading="lazy" />}
        {product.featured && <span className="product-badge">Bestseller</span>}
        <span className="product-open" aria-hidden="true"><ArrowUpRight size={18} /></span>
      </Link>
      <div className="product-card-copy">
        <div className="product-card-heading">
          <div>
            <p className="eyebrow">{product.category}</p>
            <Link to={`/products/${product.slug}`} className="product-title">{product.title}</Link>
          </div>
          <span className="product-price">{formatPrice(product.price)}</span>
        </div>
        <StarRating rating={product.rating} count={product.reviewCount} compact />
        <button
          className="button button-outline card-add"
          type="button"
          onClick={() => onAdd(product)}
          disabled={product.stock < 1}
        >
          {product.stock < 1 ? 'Out of stock' : 'Add to bag'}
        </button>
      </div>
    </article>
  );
}
