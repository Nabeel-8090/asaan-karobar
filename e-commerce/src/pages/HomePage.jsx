import { ArrowRight, CircleCheck, Headphones, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import NeonLogo from '../components/NeonLogo.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { useCart } from '../context/CartContext.jsx';

export default function HomePage() {
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [electronicsProducts, setElectronicsProducts] = useState([]);
  const [electronicsHighlightPool, setElectronicsHighlightPool] = useState([]);
  const [departmentImages, setDepartmentImages] = useState({
    stationery: '',
    kitchen: '',
    decor: '',
  });
  const [totalProducts, setTotalProducts] = useState(0);
  const [error, setError] = useState('');
  const { addItem } = useCart();

  useEffect(() => {
    Promise.all([
      api.products({ page: 1, limit: 3, sort: 'featured' }),
      api.products({ category: 'Electronics & Audio', page: 1, limit: 6, sort: 'featured' }),
      api.products({ category: 'Kitchen & Dining', page: 3, limit: 1, sort: 'featured' }),
      api.products({ category: 'Room Decor', page: 2, limit: 1, sort: 'featured' }),
      api.products({ category: 'Stationery', page: 2, limit: 1, sort: 'featured' }),
    ])
      .then(([allData, electronicsData, kitchenData, decorData, stationeryData]) => {
        const elecAll = electronicsData.products || [];
        setFeaturedProducts((allData.products || []).slice(0, 3));
        setTotalProducts(allData.total || 200);
        setElectronicsProducts(elecAll.slice(0, 3));
        setElectronicsHighlightPool(elecAll);
        setDepartmentImages({
          stationery: stationeryData.products?.[0]?.images?.[0] || '',
          kitchen: kitchenData.products?.[0]?.images?.[0] || '',
          decor: decorData.products?.[0]?.images?.[0] || '',
        });
      })
      .catch((reason) => setError(reason.message));
  }, []);

  const heroImage =
    electronicsHighlightPool[3]?.images?.[0]
    || electronicsHighlightPool[0]?.images?.[0]
    || '';
  const featureImage =
    electronicsHighlightPool[4]?.images?.[0]
    || electronicsHighlightPool[1]?.images?.[0]
    || '';
  const electronicsDeptImage =
    electronicsHighlightPool[5]?.images?.[0]
    || electronicsHighlightPool[2]?.images?.[0]
    || '';

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow hero-eyebrow"><Sparkles size={14} /> NEON General Store</p>
          <h1>Everyday gear,<br /><span>upgraded.</span></h1>
          <p className="hero-description">
            From wireless speakers, keyboards, mice, and studio headphones to stationery, kitchen essentials, and warm room decor — 200 curated items with live TCS delivery tracking.
          </p>
          <div className="hero-actions">
            <Link to="/shop" className="button button-primary">Explore {totalProducts || 200} products <ArrowRight size={17} /></Link>
            <Link to="/shop?category=Electronics%20%26%20Audio" className="text-link">Browse Electronics &amp; Audio</Link>
          </div>
          <div className="hero-proof"><CircleCheck size={16} /> Easy cancellations, 30-day returns &amp; instant simulated refunds.</div>
        </div>
        <div className="hero-visual" aria-label="NEON Store featured electronics and essentials">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          {heroImage && (
            <img
              src={heroImage}
              alt="NEON Store audio headphones and electronics"
            />
          )}
          <div className="hero-product-label"><span>01 / ELECTRONICS &amp; MORE</span><strong>Designed for daily life.</strong></div>
        </div>
      </section>

      <section className="intro-strip">
        <NeonLogo size={26} />
        <p>Tech, stationery, kitchen &amp; home — <strong>all in one store.</strong></p>
        <span className="intro-caption">CURATED BY NEON STORE</span>
      </section>

      <section className="section featured-section">
        <div className="section-heading">
          <div><p className="eyebrow">Featured collection</p><h2>Customer favorites across every room.</h2></div>
          <Link className="text-link desktop-link" to="/shop">Shop all {totalProducts || 200} products <ArrowRight size={16} /></Link>
        </div>
        {error && <p className="notice notice-error">{error}</p>}
        {!featuredProducts.length && !error && <div className="loading-grid">{[1, 2, 3].map((item) => <div className="skeleton" key={item} />)}</div>}
        <div className="product-grid">
          {featuredProducts.map((product) => <ProductCard key={product.id} product={product} onAdd={addItem} />)}
        </div>
        <Link className="button button-outline mobile-shop-link" to="/shop">Explore all products <ArrowRight size={16} /></Link>
      </section>

      <section className="dark-feature">
        <div className="dark-feature-image">
          {featureImage && (
            <img
              src={featureImage}
              alt="Wireless headphones, Bluetooth speakers, and desk electronics"
              loading="lazy"
            />
          )}
          <span className="image-index">NEON TECH 01</span>
        </div>
        <div className="dark-feature-copy">
          <p className="eyebrow"><Headphones size={13} /> Electronics &amp; Audio</p>
          <h2>Speakers, mice,<br />keyboards &amp; audio.</h2>
          <p>Bluetooth speakers, ergonomic wireless mice, hot-swap mechanical keyboards, ANC over-ear headphones, and wired/wireless handsfree tuned for work and play.</p>
          <Link className="button button-primary" to="/shop?category=Electronics%20%26%20Audio">Shop Electronics &amp; Audio <ArrowRight size={17} /></Link>
          <span className="feature-note">50 TECH &amp; AUDIO PRODUCTS IN STOCK.</span>
        </div>
      </section>

      <section className="section electronics-preview-section">
        <div className="section-heading">
          <div><p className="eyebrow">Dedicated tech department</p><h2>Electronics &amp; Audio highlights.</h2></div>
          <Link className="text-link desktop-link" to="/shop?category=Electronics%20%26%20Audio">View all 50 electronics <ArrowRight size={16} /></Link>
        </div>
        {electronicsProducts.length > 0 && (
          <div className="product-grid">
            {electronicsProducts.map((product) => (
              <ProductCard key={product.id} product={product} onAdd={addItem} />
            ))}
          </div>
        )}
      </section>

      <section className="section category-section">
        <div className="section-heading">
          <div><p className="eyebrow">Browse departments</p><h2>Everything for desk, kitchen &amp; home.</h2></div>
        </div>
        <div className="category-cards category-cards-4">
          <Link to="/shop?category=Electronics%20%26%20Audio" className="category-card category-pens">
            {electronicsDeptImage && (
              <img src={electronicsDeptImage} alt="Smart speaker and audio electronics" loading="lazy" />
            )}
            <span className="category-overlay" />
            <span className="category-copy"><span>SPEAKERS, MICE, KEYBOARDS &amp; HEADPHONES</span><strong>Electronics &amp; Audio</strong><span>Explore 50 items <ArrowRight size={15} /></span></span>
          </Link>
          <Link to="/shop?category=Stationery" className="category-card category-desk">
            {departmentImages.stationery && (
              <img src={departmentImages.stationery} alt="Stationery pens and notebooks" loading="lazy" />
            )}
            <span className="category-overlay" />
            <span className="category-copy"><span>PENS, REGISTERS &amp; DRAFTING TOOLS</span><strong>Stationery</strong><span>Explore 40 items <ArrowRight size={15} /></span></span>
          </Link>
          <Link to="/shop?category=Kitchen%20%26%20Dining" className="category-card category-kitchen">
            {departmentImages.kitchen && (
              <img src={departmentImages.kitchen} alt="Modern kitchen appliances and mugs" loading="lazy" />
            )}
            <span className="category-overlay" />
            <span className="category-copy"><span>APPLIANCES, MUGS &amp; COOKWARE</span><strong>Kitchen &amp; Dining</strong><span>Explore 40 items <ArrowRight size={15} /></span></span>
          </Link>
          <Link to="/shop?category=Room%20Decor" className="category-card category-decor">
            {departmentImages.decor && (
              <img src={departmentImages.decor} alt="Ambient lamps, vases, and room decor" loading="lazy" />
            )}
            <span className="category-overlay" />
            <span className="category-copy"><span>LAMPS, VASES, CLOCKS &amp; PLANTERS</span><strong>Room Decor</strong><span>Explore 35 items <ArrowRight size={15} /></span></span>
          </Link>
        </div>
      </section>
    </>
  );
}
