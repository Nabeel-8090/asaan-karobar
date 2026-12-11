import { Link } from 'react-router-dom';
import NeonLogo from './NeonLogo.jsx';

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <Link className="wordmark footer-wordmark" to="/">
          <NeonLogo size={24} />
          <span>NEON E-Commerce</span>
        </Link>
        <div className="footer-message">
          <h2>Crafted for clear thinking.</h2>
          <p>Precision pens, pencils, registers, and desk essentials for study and studio work.</p>
        </div>
        <div className="footer-links">
          <Link to="/shop">Shop all</Link>
          <Link to="/shop?category=Registers%20%26%20Notebooks">Registers</Link>
          <Link to="/track-order">Track order</Link>
          <Link to="/cart">Your bag</Link>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© 2026 NEON E-Commerce</span>
        <span>Built by Team NEON — Stationery &amp; Desk Essentials.</span>
      </div>
    </footer>
  );
}
