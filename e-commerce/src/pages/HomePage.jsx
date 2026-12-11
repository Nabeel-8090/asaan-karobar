import { ArrowRight, CircleCheck, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import NeonLogo from '../components/NeonLogo.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { useCart } from '../context/CartContext.jsx';

export default function HomePage() {
  const [products, setProducts] = useState([]);
  const [error, setError] = useState('');
  const { addItem } = useCart();

  useEffect(() => {
    api.products().then(({ products: data }) => setProducts(data)).catch((reason) => setError(reason.message));
  }, []);

  const featured = products.filter((product) => product.featured).slice(0, 3);

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow hero-eyebrow"><Sparkles size={14} /> Precision stationery</p>
          <h1>Put sharp<br />ideas on <span>paper.</span></h1>
          <p className="hero-description">
            Explore thoughtfully crafted pens, drafting pencils, lay-flat registers, and desk tools designed for everyday focus.
          </p>
          <div className="hero-actions">
            <Link to="/shop" className="button button-primary">Explore the collection <ArrowRight size={17} /></Link>
            <Link to="/shop?category=Registers%20%26%20Notebooks" className="text-link">Browse registers</Link>
          </div>
          <div className="hero-proof"><CircleCheck size={16} /> Archival paper, balanced ink, and studio-grade tools.</div>
        </div>
        <div className="hero-visual" aria-label="NEON E-Commerce stationery flatlay">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <img
            src="https://images.unsplash.com/photo-1456735190827-d1262f71b8a3?auto=format&fit=crop&w=1400&q=90"
            alt="Stationery notebooks, pens, and desk essentials"
          />
          <div className="hero-product-label"><span>01 / DESK STUDIO</span><strong>Made for every page.</strong></div>
        </div>
      </section>

      <section className="intro-strip">
        <NeonLogo size={26} />
        <p>Everyday writing, <strong>elevated.</strong></p>
        <span className="intro-caption">CURATED BY NEON E-COMMERCE</span>
      </section>

      <section className="section featured-section">
        <div className="section-heading">
          <div><p className="eyebrow">The collection</p><h2>Desk favorites to start with.</h2></div>
          <Link className="text-link desktop-link" to="/shop">Shop all 25 products <ArrowRight size={16} /></Link>
        </div>
        {error && <p className="notice notice-error">{error}</p>}
        {!products.length && !error && <div className="loading-grid">{[1, 2, 3].map((item) => <div className="skeleton" key={item} />)}</div>}
        <div className="product-grid">
          {featured.map((product) => <ProductCard key={product.id} product={product} onAdd={addItem} />)}
        </div>
        <Link className="button button-outline mobile-shop-link" to="/shop">Explore all products <ArrowRight size={16} /></Link>
      </section>

      <section className="dark-feature">
        <div className="dark-feature-image">
          <img src="https://images.unsplash.com/photo-1531346878377-a5be20888e57?auto=format&fit=crop&w=1200&q=85" alt="Hardcover registers and notebooks" loading="lazy" />
          <span className="image-index">NEON STUDIO 01</span>
        </div>
        <div className="dark-feature-copy">
          <p className="eyebrow">Registers &amp; notebooks</p>
          <h2>Built for long<br />study sessions.</h2>
          <p>Thread-bound hardcover registers, spiral A4 notebooks, and 120gsm dotted journals engineered to lie flat and resist bleed-through.</p>
          <Link className="button button-primary" to="/shop?category=Registers%20%26%20Notebooks">Explore registers <ArrowRight size={17} /></Link>
          <span className="feature-note">100GSM TO 120GSM ARCHIVAL PAPER.</span>
        </div>
      </section>

      <section className="section category-section">
        <div className="section-heading">
          <div><p className="eyebrow">Tools for every desk</p><h2>Stationery, in your element.</h2></div>
        </div>
        <div className="category-cards">
          <Link to="/shop?category=Pens" className="category-card category-pens">
            <img src="https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?auto=format&fit=crop&w=1000&q=85" alt="" loading="lazy" />
            <span className="category-overlay" />
            <span className="category-copy"><span>GEL, FOUNTAIN &amp; FINELINER</span><strong>Write without drag.</strong><span>Explore pens <ArrowRight size={15} /></span></span>
          </Link>
          <Link to="/shop?category=Desk%20%26%20Geometry" className="category-card category-desk">
            <img src="https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1000&q=85" alt="" loading="lazy" />
            <span className="category-overlay" />
            <span className="category-copy"><span>RULERS, COMPASSES &amp; ORGANIZERS</span><strong>Measure with precision.</strong><span>Explore desk &amp; geometry <ArrowRight size={15} /></span></span>
          </Link>
        </div>
      </section>
    </>
  );
}
