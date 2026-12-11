import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { commerceApi } from '../services/commerceApi';
import type { CartView } from '../types/commerce';
import { useAuth } from './AuthContext';

const EMPTY_CART: CartView = {
  cartReady: true,
  cartUuid: null,
  itemCount: 0,
  totalUnits: 0,
  currencyCode: 'BDT',
  currencySymbol: '৳',
  coupon: null,
  subtotalAmount: 0,
  itemDiscountAmount: 0,
  couponDiscountAmount: 0,
  discountAmount: 0,
  deliveryEstimateAmount: 0,
  taxAmount: 0,
  totalAmount: 0,
  hasManualQuoteItems: false,
  hasUnavailablePricingItems: false,
  lastCalculatedAt: null,
  items: [],
};

interface CartContextValue {
  cart: CartView;
  loading: boolean;
  mutating: boolean;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  refreshCart: () => Promise<void>;
  addItem: (body: Parameters<typeof commerceApi.addCartItem>[0]) => Promise<CartView>;
  updateItem: (
    itemId: number,
    body: Parameters<typeof commerceApi.updateCartItem>[1],
  ) => Promise<CartView>;
  removeItem: (itemId: number) => Promise<CartView>;
  clearCart: () => Promise<CartView>;
  applyCoupon: (code: string) => Promise<CartView>;
  removeCoupon: () => Promise<CartView>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [cart, setCart] = useState<CartView>(EMPTY_CART);
  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const refreshCart = useCallback(async () => {
    setLoading(true);
    try {
      const nextCart = await commerceApi.getCart();
      setCart(nextCart && Array.isArray(nextCart.items) ? nextCart : EMPTY_CART);
    } catch {
      setCart(EMPTY_CART);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCart();
  }, [refreshCart, user?.id]);

  const addItem = useCallback(async (body: Parameters<typeof commerceApi.addCartItem>[0]) => {
    setMutating(true);
    try {
      const nextCart = await commerceApi.addCartItem(body);
      const safe = nextCart && Array.isArray(nextCart.items) ? nextCart : EMPTY_CART;
      setCart(safe);
      return safe;
    } finally {
      setMutating(false);
    }
  }, []);

  const updateItem = useCallback(
    async (itemId: number, body: Parameters<typeof commerceApi.updateCartItem>[1]) => {
      setMutating(true);
      try {
        const nextCart = await commerceApi.updateCartItem(itemId, body);
        const safe = nextCart && Array.isArray(nextCart.items) ? nextCart : EMPTY_CART;
        setCart(safe);
        return safe;
      } finally {
        setMutating(false);
      }
    },
    [],
  );

  const removeItem = useCallback(async (itemId: number) => {
    setMutating(true);
    try {
      const nextCart = await commerceApi.removeCartItem(itemId);
      const safe = nextCart && Array.isArray(nextCart.items) ? nextCart : EMPTY_CART;
      setCart(safe);
      return safe;
    } finally {
      setMutating(false);
    }
  }, []);

  const clearCart = useCallback(async () => {
    setMutating(true);
    try {
      const nextCart = await commerceApi.clearCart();
      const safe = nextCart && Array.isArray(nextCart.items) ? nextCart : EMPTY_CART;
      setCart(safe);
      return safe;
    } finally {
      setMutating(false);
    }
  }, []);

  const applyCoupon = useCallback(async (code: string) => {
    setMutating(true);
    try {
      const nextCart = await commerceApi.applyCoupon(code);
      const safe = nextCart && Array.isArray(nextCart.items) ? nextCart : EMPTY_CART;
      setCart(safe);
      return safe;
    } finally {
      setMutating(false);
    }
  }, []);

  const removeCoupon = useCallback(async () => {
    setMutating(true);
    try {
      const nextCart = await commerceApi.removeCoupon();
      const safe = nextCart && Array.isArray(nextCart.items) ? nextCart : EMPTY_CART;
      setCart(safe);
      return safe;
    } finally {
      setMutating(false);
    }
  }, []);

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        mutating,
        drawerOpen,
        setDrawerOpen,
        refreshCart,
        addItem,
        updateItem,
        removeItem,
        clearCart,
        applyCoupon,
        removeCoupon,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within CartProvider.');
  }
  return ctx;
}
