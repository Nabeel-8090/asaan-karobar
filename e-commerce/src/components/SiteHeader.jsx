import { Menu, Search, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext.jsx';
import NeonLogo from './NeonLogo.jsx';

export default function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { count } = useCart();
  const navigate = useNavigate();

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
          <NavLink to="/shop" onClick={() => setMenuOpen(false)}>Shop all</NavLink>
          <NavLink to="/shop?category=Electronics%20%26%20Audio" onClick={() => setMenuOpen(false)}>Electronics</NavLink>
          <NavLink to="/shop?category=Stationery" onClick={() => setMenuOpen(false)}>Stationery</NavLink>
          <NavLink to="/shop?category=Kitchen%20%26%20Dining" onClick={() => setMenuOpen(false)}>Kitchen</NavLink>
          <NavLink to="/shop?category=Room%20Decor" onClick={() => setMenuOpen(false)}>Room Decor</NavLink>
          <NavLink to="/track-order" onClick={() => setMenuOpen(false)}>Track order</NavLink>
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
