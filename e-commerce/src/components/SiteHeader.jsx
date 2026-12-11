import { Menu, Search, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext.jsx';
import NeonLogo from './NeonLogo.jsx';

export default function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { count } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const activeCategory = new URLSearchParams(location.search).get('category') || '';
  const isShop = location.pathname === '/shop';

  function submitSearch(event) {
    event.preventDefault();
    navigate(`/shop${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''}`);
    setMenuOpen(false);
    setSearchOpen(false);
  }

  return (
    <header className="site-header">
      <div className="nav-shell">
        <button
          className="icon-button mobile-menu-button"
          type="button"
          aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
        <Link className="wordmark" to="/" aria-label="NEON Store home">
          <NeonLogo size={26} />
          <span>NEON Store</span>
        </Link>
        <nav className={`main-nav${menuOpen ? ' nav-open' : ''}`} aria-label="Main navigation">
          <Link className={isShop && !activeCategory ? 'active' : undefined} to="/shop" onClick={() => setMenuOpen(false)}>Shop all</Link>
          <Link className={isShop && activeCategory === 'Electronics & Audio' ? 'active' : undefined} to="/shop?category=Electronics%20%26%20Audio" onClick={() => setMenuOpen(false)}>Electronics</Link>
          <Link className={isShop && activeCategory === 'Stationery' ? 'active' : undefined} to="/shop?category=Stationery" onClick={() => setMenuOpen(false)}>Stationery</Link>
          <Link className={isShop && activeCategory === 'Kitchen & Dining' ? 'active' : undefined} to="/shop?category=Kitchen%20%26%20Dining" onClick={() => setMenuOpen(false)}>Kitchen</Link>
          <Link className={isShop && activeCategory === 'Room Decor' ? 'active' : undefined} to="/shop?category=Room%20Decor" onClick={() => setMenuOpen(false)}>Room Decor</Link>
          <Link className={location.pathname === '/track-order' ? 'active' : undefined} to="/track-order" onClick={() => setMenuOpen(false)}>Track order</Link>
        </nav>
        <form className={`nav-search${searchOpen ? ' search-open' : ''}`} role="search" onSubmit={submitSearch}>
          <button type="button" aria-label="Toggle search" aria-expanded={searchOpen} onClick={() => setSearchOpen(!searchOpen)}>
            <Search size={17} aria-hidden="true" />
          </button>
          <input
            type="search"
            aria-label="Search products"
            placeholder="Search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </form>
        <Link to="/cart" className="bag-link" aria-label={`Shopping bag, ${count} items`}>
          <ShoppingBag size={21} />
          <span className="bag-label">Bag</span>
          {count > 0 && <span className="bag-count">{count}</span>}
        </Link>
      </div>
    </header>
  );
}
