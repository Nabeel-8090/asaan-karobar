import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, formatPrice } from '../api.js';
import { useCart } from '../context/CartContext.jsx';

const money = formatPrice;

export default function CheckoutPage() {
  const { items, subtotal, clearCart } = useCart();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  if (!items.length) return <Navigate to="/cart" replace />;

  async function submitOrder(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    const form = new FormData(event.currentTarget);
    try {
      const { order } = await api.createOrder({
        customer: {
          name: form.get('name'),
          email: form.get('email'),
          phone: form.get('phone'),
          address: form.get('address'),
        },
        items: items.map(({ product, quantity }) => ({ productId: product.id, quantity })),
      });
      try {
        const stored = JSON.parse(localStorage.getItem('neon_recent_orders') || '[]');
        const nextIds = [order.id, ...(Array.isArray(stored) ? stored : []).filter((id) => id !== order.id)].slice(0, 10);
        localStorage.setItem('neon_recent_orders', JSON.stringify(nextIds));
      } catch {
        // ignore storage errors
      }
      clearCart();
      navigate(`/order-confirmation?orderId=${encodeURIComponent(order.id)}`, { state: { order } });
    } catch (reason) {
      setError(reason.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="checkout-page section">
      <Link to="/cart" className="back-link"><ArrowLeft size={16} /> Back to bag</Link>
      <div className="checkout-heading"><p className="eyebrow">One last step</p><h1>Checkout</h1><p>Your next favorite is almost yours.</p></div>
      <div className="checkout-layout">
        <form className="checkout-form" onSubmit={submitOrder}>
          <div className="checkout-section-title"><span>01</span><div><h2>Contact details</h2><p>Where should we send your order updates?</p></div></div>
          <div className="form-grid">
            <label className="full-field">Full name<input name="name" autoComplete="name" maxLength="100" required /></label>
            <label>Email address<input name="email" type="email" autoComplete="email" maxLength="254" required /></label>
            <label>Phone number<input name="phone" type="tel" autoComplete="tel" maxLength="32" required /></label>
          </div>
          <div className="checkout-section-title"><span>02</span><div><h2>Delivery address</h2><p>Complimentary standard shipping.</p></div></div>
          <label className="full-field">Street address<textarea name="address" autoComplete="street-address" rows="3" maxLength="300" required /></label>
          <div className="checkout-section-title payment-title"><span>03</span><div><h2>Payment</h2><p>Safe, simple, and simulated for this demo.</p></div></div>
          <div className="mock-payment">
            <div className="mock-payment-icon"><LockKeyhole size={18} /></div>
            <div><strong>Demo payment</strong><p>No payment details are collected. Placing this order simulates a successful payment.</p></div>
            <span className="mock-tag">MOCK</span>
          </div>
          {error && <p className="notice notice-error">{error}</p>}
          <button className="button button-primary place-order-button" type="submit" disabled={submitting}>
            {submitting ? 'Placing your order…' : `Place order · ${money(subtotal)}`}
          </button>
          <p className="checkout-legal">By placing your order, you agree to our demo store terms. This checkout does not charge you.</p>
        </form>
        <aside className="checkout-summary order-summary">
          <h2>Your order</h2>
          <div className="checkout-products">
            {items.map(({ product, quantity }) => (
              <div className="checkout-product" key={product.id}>
                <div className={`checkout-product-image accent-${product.accent || 'neutral'}`}>{product.images?.[0] && <img src={product.images[0]} alt="" />}<span>{quantity}</span></div>
                <div><strong>{product.title}</strong><span>{money(product.price)}</span></div>
              </div>
            ))}
          </div>
          <div className="summary-line"><span>Subtotal</span><span>{money(subtotal)}</span></div>
          <div className="summary-line"><span>Shipping</span><span className="free-label">Free</span></div>
          <div className="summary-total"><span>Total</span><strong>{money(subtotal)}</strong></div>
          <p className="secure-note">Complimentary shipping · Easy returns</p>
        </aside>
      </div>
    </section>
  );
}
