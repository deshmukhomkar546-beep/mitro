import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { CartItemRecord, UserProfile } from '../shared/types.ts';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { getConsentChoice, setConsentChoice, trackEvent, type ConsentChoice } from '../lib/analytics.ts';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  message: string;
}

interface CartState {
  items: CartItemRecord[];
  itemCount: number;
  subtotalInr: number;
  shippingEstimateInr: number;
  freeShippingThresholdInr: number;
}

interface StoreContextValue {
  user: UserProfile | null;
  authLoading: boolean;
  cart: CartState;
  cartLoading: boolean;
  wishlistIds: number[];
  isCartDrawerOpen: boolean;
  isFeedbackOpen: boolean;
  feedbackOrderNumber: string | null;
  consent: ConsentChoice;
  toasts: ToastMessage[];
  setCartDrawerOpen: (open: boolean) => void;
  openFeedback: (orderNumber?: string) => void;
  closeFeedback: () => void;
  updateConsent: (choice: 'accepted' | 'rejected') => void;
  pushToast: (message: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  refreshSession: () => Promise<void>;
  refreshCart: () => Promise<void>;
  addToCart: (input: {
    productId: number;
    size: string;
    color: string;
    quantity: number;
    productName?: string;
    priceInr?: number;
  }) => Promise<boolean>;
  updateCartQuantity: (itemId: number, quantity: number) => Promise<void>;
  removeCartItem: (itemId: number) => Promise<void>;
  toggleWishlist: (productId: number, productName?: string) => Promise<boolean>;
  logout: () => Promise<void>;
  setUserDirectly: (user: UserProfile | null) => void;
}

const emptyCart: CartState = {
  items: [],
  itemCount: 0,
  subtotalInr: 0,
  shippingEstimateInr: 0,
  freeShippingThresholdInr: 2500,
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cart, setCart] = useState<CartState>(emptyCart);
  const [cartLoading, setCartLoading] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [isCartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [isFeedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackOrderNumber, setFeedbackOrderNumber] = useState<string | null>(null);
  const [consent, setConsent] = useState<ConsentChoice>(() => getConsentChoice());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, tone: ToastMessage['tone'] = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
      window.setTimeout(() => dismissToast(id), 4500);
    },
    [dismissToast],
  );

  const refreshCart = useCallback(async () => {
    setCartLoading(true);
    try {
      const data = await apiRequest<CartState>('/api/cart');
      setCart(data);
    } catch {
      // Keep current cart UI intact if network fails silently
    } finally {
      setCartLoading(false);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    setAuthLoading(true);
    try {
      const data = await apiRequest<{
        user: UserProfile | null;
        cartCount: number;
        wishlistIds: number[];
      }>('/api/auth/me');
      setUser(data.user);
      setWishlistIds(data.wishlistIds ?? []);
      if (data.user) {
        const cartData = await apiRequest<CartState>('/api/cart');
        setCart(cartData);
      } else {
        setCart(emptyCart);
      }
    } catch {
      setUser(null);
      setCart(emptyCart);
      setWishlistIds([]);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const addToCart = useCallback(
    async (input: {
      productId: number;
      size: string;
      color: string;
      quantity: number;
      productName?: string;
      priceInr?: number;
    }) => {
      if (!user) {
        pushToast('Please sign in to add pieces to your bag.', 'info');
        return false;
      }
      setCartLoading(true);
      try {
        const data = await apiRequest<CartState & { notice?: string }>('/api/cart', {
          method: 'POST',
          body: JSON.stringify({
            productId: input.productId,
            size: input.size,
            color: input.color,
            quantity: input.quantity,
          }),
        });
        setCart({
          items: data.items,
          itemCount: data.itemCount,
          subtotalInr: data.subtotalInr,
          shippingEstimateInr: data.shippingEstimateInr,
          freeShippingThresholdInr: data.freeShippingThresholdInr,
        });
        trackEvent('added_to_cart', {
          productId: input.productId,
          qty: input.quantity,
          priceInr: input.priceInr ?? 0,
        });
        pushToast(
          data.notice ?? `${input.productName ?? 'Item'} added to your bag.`,
          data.notice ? 'info' : 'success',
        );
        setCartDrawerOpen(true);
        return true;
      } catch (err) {
        const msg = err instanceof ApiClientError ? err.message : 'Could not add item to your bag.';
        pushToast(msg, 'error');
        return false;
      } finally {
        setCartLoading(false);
      }
    },
    [pushToast, user],
  );

  const updateCartQuantity = useCallback(
    async (itemId: number, quantity: number) => {
      setCartLoading(true);
      try {
        const data = await apiRequest<CartState & { notice?: string }>(`/api/cart/${itemId}`, {
          method: 'PATCH',
          body: JSON.stringify({ quantity }),
        });
        setCart({
          items: data.items,
          itemCount: data.itemCount,
          subtotalInr: data.subtotalInr,
          shippingEstimateInr: data.shippingEstimateInr,
          freeShippingThresholdInr: data.freeShippingThresholdInr,
        });
        if (data.notice) pushToast(data.notice, 'info');
      } catch (err) {
        const msg = err instanceof ApiClientError ? err.message : 'Could not update quantity.';
        pushToast(msg, 'error');
        void refreshCart();
      } finally {
        setCartLoading(false);
      }
    },
    [pushToast, refreshCart],
  );

  const removeCartItem = useCallback(
    async (itemId: number) => {
      const previous = cart;
      // Optimistic removal
      const nextItems = cart.items.filter((i) => i.id !== itemId);
      setCart({
        ...cart,
        items: nextItems,
        itemCount: nextItems.reduce((s, i) => s + i.quantity, 0),
        subtotalInr: nextItems.reduce((s, i) => s + i.product.priceInr * i.quantity, 0),
      });
      try {
        const data = await apiRequest<CartState>(`/api/cart/${itemId}`, { method: 'DELETE' });
        setCart(data);
        trackEvent('removed_from_cart', { itemId });
      } catch (err) {
        setCart(previous);
        pushToast(err instanceof ApiClientError ? err.message : 'Could not remove item.', 'error');
      }
    },
    [cart, pushToast],
  );

  const toggleWishlist = useCallback(
    async (productId: number, productName?: string) => {
      if (!user) {
        pushToast('Sign in to save pieces to your wishlist.', 'info');
        return false;
      }
      const currentlySaved = wishlistIds.includes(productId);
      setWishlistIds((prev) =>
        currentlySaved ? prev.filter((id) => id !== productId) : [...prev, productId],
      );
      try {
        const data = await apiRequest<{ saved: boolean; wishlistIds: number[] }>('/api/wishlist', {
          method: 'POST',
          body: JSON.stringify({ productId }),
        });
        setWishlistIds(data.wishlistIds);
        if (data.saved) {
          trackEvent('wishlist_add', { productId });
          pushToast(`${productName ?? 'Item'} saved to wishlist.`, 'success');
        } else {
          pushToast(`${productName ?? 'Item'} removed from wishlist.`, 'info');
        }
        return data.saved;
      } catch (err) {
        setWishlistIds((prev) =>
          currentlySaved ? [...prev, productId] : prev.filter((id) => id !== productId),
        );
        pushToast(err instanceof ApiClientError ? err.message : 'Could not update wishlist.', 'error');
        return currentlySaved;
      }
    },
    [pushToast, user, wishlistIds],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless
    }
    setUser(null);
    setCart(emptyCart);
    setWishlistIds([]);
    setCartDrawerOpen(false);
    pushToast('You have been signed out.', 'info');
  }, [pushToast]);

  const updateConsent = useCallback((choice: 'accepted' | 'rejected') => {
    setConsentChoice(choice);
    setConsent(choice);
  }, []);

  const openFeedback = useCallback((orderNumber?: string) => {
    setFeedbackOrderNumber(orderNumber ?? null);
    setFeedbackOpen(true);
  }, []);

  const closeFeedback = useCallback(() => {
    setFeedbackOpen(false);
    setFeedbackOrderNumber(null);
  }, []);

  return (
    <StoreContext.Provider
      value={{
        user,
        authLoading,
        cart,
        cartLoading,
        wishlistIds,
        isCartDrawerOpen,
        isFeedbackOpen,
        feedbackOrderNumber,
        consent,
        toasts,
        setCartDrawerOpen,
        openFeedback,
        closeFeedback,
        updateConsent,
        pushToast,
        dismissToast,
        refreshSession,
        refreshCart,
        addToCart,
        updateCartQuantity,
        removeCartItem,
        toggleWishlist,
        logout,
        setUserDirectly: setUser,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
