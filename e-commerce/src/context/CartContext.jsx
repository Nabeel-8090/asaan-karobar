import { createContext, useContext, useMemo, useState } from 'react';

const CartContext = createContext(null);
const STORAGE_KEY = 'neon-ecommerce-cart';

function readCart() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(readCart);

  function update(next) {
    setItems(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  function addItem(product, quantity = 1) {
    const existing = items.find((item) => item.product.id === product.id);
    update(existing
      ? items.map((item) => item.product.id === product.id
        ? { ...item, product, quantity: Math.min(item.quantity + quantity, product.stock) }
        : item)
      : [...items, { product, quantity: Math.min(quantity, product.stock) }]);
  }

  function setQuantity(productId, quantity) {
    if (quantity < 1) {
      update(items.filter((item) => item.product.id !== productId));
      return;
    }
    update(items.map((item) => item.product.id === productId
      ? { ...item, quantity: Math.min(quantity, item.product.stock) }
      : item));
  }

  function removeItem(productId) {
    update(items.filter((item) => item.product.id !== productId));
  }

  function clearCart() {
    update([]);
  }

  const value = useMemo(() => ({
    items,
    count: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotal: items.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    addItem,
    setQuantity,
    removeItem,
    clearCart,
  }), [items]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within CartProvider');
  return context;
}
