import { Link } from 'react-router-dom';
import NeonLogo from './NeonLogo.jsx';
import { WHATSAPP_NUMBER_DISPLAY, WhatsAppIcon, buildWhatsAppUrl } from './WhatsAppButton.jsx';

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <Link className="wordmark footer-wordmark" to="/">
          <NeonLogo size={24} />
          <span>NEON Store</span>
        </Link>
        <div className="footer-message">
          <h2>Everyday essentials, curated.</h2>
          <p>Electronics &amp; audio, stationery, kitchenware, and room decor shipped with live TCS tracking.</p>
        </div>
        <div className="footer-links">
          <Link to="/shop">Shop all</Link>
          <Link to="/shop?category=Electronics%20%26%20Audio">Electronics &amp; Audio</Link>
          <Link to="/shop?category=Stationery">Stationery</Link>
          <Link to="/shop?category=Kitchen%20%26%20Dining">Kitchen &amp; Dining</Link>
          <Link to="/shop?category=Room%20Decor">Room Decor</Link>
          <Link to="/track-order">Track order</Link>
          <a
            href={buildWhatsAppUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="footer-whatsapp-link"
          >
            <WhatsAppIcon size={14} />
            <span>WhatsApp: {WHATSAPP_NUMBER_DISPLAY}</span>
          </a>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© 2026 NEON Store</span>
        <span>Built by Team NEON — Electronics, Stationery, Kitchen &amp; Room Decor.</span>
      </div>
    </footer>
  );
}
