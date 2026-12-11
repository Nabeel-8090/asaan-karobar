import { ArrowLeft, ArrowRight, Minus, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatPrice } from '../api.js';
import NeonLogo from '../components/NeonLogo.jsx';
import { useCart } from '../context/CartContext.jsx';

const money = formatPrice;

export default function CartPage() {
  const { items, subtotal, setQuantity, removeItem } = useCart();

  if (!items.length) {
    return (
      <section className="empty-cart">
        <div className="empty-cart-mark"><NeonLogo size={36} /></div>
        <p className="eyebrow">YOUR BAG</p>
        <h1>It’s a little quiet in here.</h1>
        <p>Find something that brings a little more wonder to your everyday.</p>
        <Link className="button button-primary" to="/shop">Explore the collection <ArrowRight size={17} /></Link>
      </section>
    );
  }

  return (
    <section className="cart-page section">
      <Link to="/shop" className="back-link"><ArrowLeft size={16} /> Continue shopping</Link>
      <div className="section-heading cart-heading"><div><p className="eyebrow">Almost yours</p><h1>Your bag <span>({items.length})</span></h1></div></div>
      <div className="cart-layout">
        <div className="cart-items">
          {items.map(({ product, quantity }) => (
            <article className="cart-item" key={product.id}>
              <Link to={`/products/${product.slug}`} className={`cart-item-image accent-${product.accent || 'neutral'}`}>
                {product.images?.[0] && <img src={product.images[0]} alt={product.title} />}
              </Link>
              <div className="cart-item-details">
                <p className="eyebrow">{product.category}</p>
                <Link to={`/products/${product.slug}`} className="cart-item-title">{product.title}</Link>
                <span className="cart-item-stock">{product.stock > 0 ? 'In stock' : 'Out of stock'}</span>
                <div className="cart-item-controls">
                  <div className="quantity-picker">
                    <button type="button" aria-label="Decrease quantity" onClick={() => setQuantity(product.id, quantity - 1)}><Minus size={14} /></button>
                    <span>{quantity}</span>
                    <button type="button" aria-label="Increase quantity" disabled={quantity >= product.stock} onClick={() => setQuantity(product.id, quantity + 1)}><Plus size={14} /></button>
                  </div>
                  <button className="remove-button" type="button" onClick={() => removeItem(product.id)}><Trash2 size={15} /> Remove</button>
                </div>
              </div>
              <strong className="cart-item-price">{money(product.price * quantity)}</strong>
            </article>
          ))}
        </div>
        <aside className="order-summary">
          <h2>Order summary</h2>
          <div className="summary-line"><span>Subtotal</span><span>{money(subtotal)}</span></div>
          <div className="summary-line"><span>Shipping</span><span className="free-label">Complimentary</span></div>
          <p className="summary-note">Taxes calculated at checkout.</p>
          <div className="summary-total"><span>Total</span><strong>{money(subtotal)}</strong></div>
          <Link className="button button-primary checkout-button" to="/checkout">Continue to checkout <ArrowRight size={17} /></Link>
          <p className="secure-note">Secure checkout · Simulated payment</p>
        </aside>
      </div>
    </section>
  );
}
