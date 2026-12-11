import { ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import ProductCard from '../components/ProductCard.jsx';
import { useCart } from '../context/CartContext.jsx';

const categories = [
  'All products',
  'Electronics & Audio',
  'Stationery',
  'Kitchen & Dining',
  'Room Decor',
  'Everyday & Lifestyle',
];

const PAGE_SIZE = 12;

function getPageNumbers(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push('ellipsis-left');
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < total - 1) pages.push('ellipsis-right');
  pages.push(total);
  return pages;
}

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: PAGE_SIZE,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { addItem } = useCart();

  const search = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';
  const sort = searchParams.get('sort') || 'featured';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.products({ q: search, category, sort, page, limit: PAGE_SIZE })
      .then((data) => {
        if (!active) return;
        setProducts(data.products || []);
        setPagination({
          total: data.total ?? 0,
          page: data.page ?? page,
          limit: data.limit ?? PAGE_SIZE,
          totalPages: data.totalPages ?? 1,
        });
      })
      .catch((reason) => {
        if (active) setError(reason.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [search, category, sort, page]);

  function updateParam(key, value) {
    const next = new URLSearchParams(searchParams);
    if (!value || (key === 'category' && value === 'All products')) next.delete(key);
    else next.set(key, value);
    next.delete('page');
    setSearchParams(next);
  }

  function goToPage(nextPage) {
    const clamped = Math.max(1, Math.min(pagination.totalPages, nextPage));
    const next = new URLSearchParams(searchParams);
    if (clamped <= 1) next.delete('page');
    else next.set('page', String(clamped));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const startItem = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = pagination.total === 0 ? 0 : startItem + products.length - 1;
  const pageNumbers = getPageNumbers(pagination.page, pagination.totalPages);

  return (
    <section className="shop-page section">
      <div className="shop-intro">
        <p className="eyebrow">The NEON Store collection</p>
        <h1>Everyday essentials<br /><span>for home &amp; studio.</span></h1>
        <p>Electronics &amp; audio gear, stationery, kitchenware, room decor, and daily carry ready to ship via TCS.</p>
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

      <p className="results-count">
        {loading
          ? 'Finding your favorites…'
          : pagination.total === 0
            ? `0 products${search ? ` for “${search}”` : ''}`
            : `Showing ${startItem}–${endItem} of ${pagination.total} ${pagination.total === 1 ? 'product' : 'products'}${search ? ` for “${search}”` : ''}${pagination.totalPages > 1 ? ` · Page ${pagination.page} of ${pagination.totalPages}` : ''}`}
      </p>

      {error && <p className="notice notice-error">{error}</p>}
      {loading ? (
        <div className="product-grid">{[1, 2, 3, 4, 5, 6].map((item) => <div className="skeleton" key={item} />)}</div>
      ) : products.length ? (
        <>
          <div className="product-grid">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} onAdd={addItem} />
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <nav className="pagination" aria-label="Product pagination">
              <button
                type="button"
                className="pagination-btn"
                disabled={pagination.page <= 1}
                onClick={() => goToPage(pagination.page - 1)}
              >
                <ChevronLeft size={16} />
                <span>Previous</span>
              </button>

              <div className="pagination-pages">
                {pageNumbers.map((entry) =>
                  typeof entry === 'string' ? (
                    <span key={entry} className="pagination-ellipsis" aria-hidden="true">…</span>
                  ) : (
                    <button
                      key={entry}
                      type="button"
                      className={`pagination-page${entry === pagination.page ? ' active' : ''}`}
                      aria-current={entry === pagination.page ? 'page' : undefined}
                      onClick={() => goToPage(entry)}
                    >
                      {entry}
                    </button>
                  ),
                )}
              </div>

              <button
                type="button"
                className="pagination-btn"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => goToPage(pagination.page + 1)}
              >
                <span>Next</span>
                <ChevronRight size={16} />
              </button>
            </nav>
          )}
        </>
      ) : (
        <div className="empty-state">
          <h2>No matches just yet.</h2>
          <p>Try a different search or browse another category.</p>
          <button className="button button-primary" onClick={() => setSearchParams({})}>
            See all products
          </button>
        </div>
      )}
    </section>
  );
}
