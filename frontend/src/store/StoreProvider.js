'use client';

import { useEffect, useState } from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import authReducer, { hydrateAuthAction, logoutAction } from './slices/authSlice';
import cartReducer, {
  hydrateCartAction,
  loadCart,
  updateCartPricesAction,
} from './slices/cartSlice';
import wishlistReducer, { hydrateWishlistAction, loadWishlist } from './slices/wishlistSlice';
import toastReducer from './slices/toastSlice';
import { productsApi } from '@/services/products';

function loadAuth() {
  if (typeof window === 'undefined') return null;
  try {
    const data = localStorage.getItem('aa-auth');
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
}

function makeStore() {
  return configureStore({
    reducer: {
      auth: authReducer,
      cart: cartReducer,
      wishlist: wishlistReducer,
      toast: toastReducer,
    },
  });
}

function HydrateStore({ store }) {
  useEffect(() => {
    let mounted = true;
    const authData = loadAuth();
    if (!mounted) return undefined;
    if (authData) {
      store.dispatch(hydrateAuthAction(authData));
    } else {
      store.dispatch(hydrateAuthAction(null));
    }
    const cartItems = loadCart();
    store.dispatch(hydrateCartAction(cartItems));
    store.dispatch(hydrateWishlistAction(loadWishlist()));

    if (!authData && Array.isArray(cartItems) && cartItems.length > 0) {
      const productIds = [...new Set(cartItems.map((item) => item.id))];
      Promise.all(
        productIds.map(async (id) => {
          try {
            const response = await productsApi.getById(id);
            const rawPrice = response?.data?.price;
            if (rawPrice == null) return null;
            const price = Number(rawPrice);
            return Number.isFinite(price) && price >= 0 ? { id, price } : null;
          } catch (error) {
            console.error(`Unable to refresh cart price for product ${id}:`, error);
            return null;
          }
        })
      ).then((priceUpdates) => {
        store.dispatch(updateCartPricesAction(priceUpdates.filter(Boolean)));
      });
    }

    const handleAuthExpired = () => {
      if (mounted) store.dispatch(logoutAction());
    };
    window.addEventListener('aa-auth-expired', handleAuthExpired);
    return () => {
      mounted = false;
      window.removeEventListener('aa-auth-expired', handleAuthExpired);
    };
  }, [store]);
  return null;
}

export default function StoreProvider({ children }) {
  const [store] = useState(() => makeStore());
  return (
    <Provider store={store}>
      <HydrateStore store={store} />
      {children}
    </Provider>
  );
}
