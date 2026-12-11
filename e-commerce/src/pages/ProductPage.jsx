import { ArrowLeft, Minus, Plus, ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatPrice } from '../api.js';
import StarRating from '../components/StarRating.jsx';
import { WhatsAppIcon, buildWhatsAppUrl } from '../components/WhatsAppButton.jsx';
import { useCart } from '../context/CartContext.jsx';

export default function ProductPage() {
  const { slug } = useParams();
  const [product, setProduct] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reviewMessage, setReviewMessage] = useState('');
  const [reviewError, setReviewError] = useState('');
  const { addItem } = useCart();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.product(slug)
      .then(async ({ product: data }) => {
        const { reviews: productReviews } = await api.reviews(data.id);
        if (active) {
          setProduct(data);
          setReviews(productReviews);
          setQuantity(1);
        }
      })
      .catch((reason) => {
        if (active) setError(reason.message);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  async function submitReview(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setReviewMessage('');
    setReviewError('');
    const form = new FormData(formElement);
    try {
      const { review, product: updatedProduct } = await api.addReview(product.id, {
        customerName: form.get('customerName'),
        title: form.get('title'),
        body: form.get('body'),
        rating: Number(form.get('rating')),
      });
      setReviews((current) => [review, ...current]);
      setProduct(updatedProduct);
      setReviewMessage('Thanks for sharing your experience.');
      formElement.reset();
    } catch (reason) {
      setReviewError(reason.message);
    }
  }

  if (loading) return <div className="page-message"><div className="loading-spinner" />Loading product…</div>;
  if (error || !product) return <div className="page-message"><h1>We couldn’t find that product.</h1><p>{error}</p><Link className="button button-primary" to="/shop">Back to the collection</Link></div>;

  return (
    <>
      <div className="breadcrumbs"><Link to="/shop"><ArrowLeft size={15} /> Shop</Link><span>/</span><span>{product.title}</span></div>
      <section className="product-detail">
        <div className={`product-detail-image accent-${product.accent || 'neutral'}`}>
          {product.images?.[0] && <img src={product.images[0]} alt={product.title} />}
          <span className="product-image-number">01 / PRODUCT</span>
        </div>
        <div className="product-detail-copy">
          <p className="eyebrow">{product.category}</p>
          <h1>{product.title}</h1>
          <StarRating rating={product.rating} count={product.reviewCount} />
          <p className="detail-price">{formatPrice(product.price)}</p>
          <p className="detail-description">{product.description}</p>
          <p className={`stock-message${product.stock < 5 ? ' stock-low' : ''}`}>
            {product.stock > 0 ? `${product.stock} in stock` : 'Currently out of stock'}
          </p>
          <div className="purchase-row">
            <div className="quantity-picker" aria-label="Quantity">
              <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity(Math.max(1, quantity - 1))}><Minus size={16} /></button>
              <span>{quantity}</span>
              <button type="button" aria-label="Increase quantity" disabled={product.stock < 1 || quantity >= product.stock} onClick={() => setQuantity(Math.min(product.stock, quantity + 1))}><Plus size={16} /></button>
            </div>
            <button
              type="button"
              className="button button-primary add-to-bag"
              disabled={product.stock < 1}
              onClick={() => addItem(product, quantity)}
            >
              <ShoppingBag size={17} /> Add to bag
            </button>
          </div>
          <a
            href={buildWhatsAppUrl(`Hi NEON E-Commerce, I have a question about ${product.title}.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="button button-outline whatsapp-product-link"
          >
            <WhatsAppIcon size={16} />
            <span>Ask on WhatsApp</span>
          </a>
          <div className="product-benefits">
            <span>Complimentary shipping</span><span>Easy 30-day returns</span><span>Secure checkout</span>
          </div>
          <div className="detail-accordions">
            <details><summary>Product details</summary><p>{product.description}</p></details>
            <details><summary>Shipping & returns</summary><p>Complimentary standard shipping. Return your purchase within 30 days in its original condition.</p></details>
          </div>
        </div>
      </section>

      <section className="reviews-section section" id="reviews">
        <div className="reviews-heading">
          <div><p className="eyebrow">Real experiences</p><h2>Reviews & ratings</h2></div>
          <StarRating rating={product.rating} count={product.reviewCount} />
        </div>
        <div className="reviews-layout">
          <div className="review-list">
            {reviews.length ? reviews.map((review) => (
              <article className="review-card" key={review.id}>
                <div className="review-topline"><StarRating rating={review.rating} compact /><time>{new Date(review.createdAt).toLocaleDateString()}</time></div>
                <h3>{review.title}</h3>
                <p>{review.body}</p>
                <span className="review-author">{review.customerName}{review.verified ? ' · Verified purchase' : ''}</span>
              </article>
            )) : <p className="muted-copy">Be the first to share your experience.</p>}
          </div>
          <form className="review-form" onSubmit={submitReview}>
            <h3>Write a review</h3>
            <label>Rating<select name="rating" defaultValue="5"><option value="5">5 — Loved it</option><option value="4">4 — Really good</option><option value="3">3 — It’s okay</option><option value="2">2 — Not for me</option><option value="1">1 — Disappointed</option></select></label>
            <label>Your name<input name="customerName" maxLength="80" required /></label>
            <label>Review title<input name="title" maxLength="120" required /></label>
            <label>Your review<textarea name="body" rows="4" maxLength="1200" required /></label>
            {reviewError && <p className="form-error">{reviewError}</p>}
            {reviewMessage && <p className="form-success">{reviewMessage}</p>}
            <button className="button button-primary" type="submit">Submit review</button>
          </form>
        </div>
      </section>
    </>
  );
}
