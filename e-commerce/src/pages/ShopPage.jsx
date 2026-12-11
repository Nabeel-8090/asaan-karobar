import { SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import ProductCard from '../components/ProductCard.jsx';
import { useCart } from '../context/CartContext.jsx';

const categories = [
  'All products',
  'Pens',
  'Pencils',
  'Registers & Notebooks',
  'Markers & Highlighters',
  'Desk & Geometry',
];

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { addItem } = useCart();
  const search = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';
  const sort = searchParams.get('sort') || 'featured';

  useEffect(() => {
    setLoading(true);
    setError('');
    api.products({ q: search, category, sort })
      .then(({ products: data }) => setProducts(data))
      .catch((reason) => setError(reason.message))
      .finally(() => setLoading(false));
  }, [search, category, sort]);

  function updateParam(key, value) {
    const next = new URLSearchParams(searchParams);
    if (!value || (key === 'category' && value === 'All products')) next.delete(key);
    else next.set(key, value);
    setSearchParams(next);
  }

  return (
    <section className="shop-page section">
      <div className="shop-intro">
        <p className="eyebrow">The NEON E-Commerce collection</p>
        <h1>Stationery built<br /><span>for focus.</span></h1>
        <p>Pens, drafting pencils, hardcover registers, highlighters, and desk instruments ready to ship.</p>
      </div>
      <div className="shop-toolbar">
        <div className="category-filters" aria-label="Filter by category">
          {categories.map((name) => {
            const value = name === 'All products' ? '' : name;
            return (
              <button
                type="button"
                key={name}
                className={`filter-pill${(category || '') === value ? ' active' : ''}`}
                onClick={() => updateParam('category', name)}
              >
                {name}
              </button>
            );
          })}
        </div>
        <label className="sort-control">
          <SlidersHorizontal size={16} />
          <span className="sr-only">Sort products</span>
          <select value={sort} onChange={(event) => updateParam('sort', event.target.value)}>
            <option value="featured">Featured</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
            <option value="rating">Top rated</option>
            <option value="name">Name</option>
          </select>
        </label>
      </div>
      <p className="results-count">{loading ? 'Finding your favorites…' : `${products.length} ${products.length === 1 ? 'product' : 'products'}`}{search ? ` for “${search}”` : ''}</p>
      {error && <p className="notice notice-error">{error}</p>}
      {loading ? (
        <div className="product-grid">{[1, 2, 3, 4, 5, 6].map((item) => <div className="skeleton" key={item} />)}</div>
      ) : products.length ? (
        <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product} onAdd={addItem} />)}</div>
      ) : (
        <div className="empty-state"><h2>No matches just yet.</h2><p>Try a different search or browse another category.</p><button className="button button-primary" onClick={() => setSearchParams({})}>See all products</button></div>
      )}
    </section>
  );
}
