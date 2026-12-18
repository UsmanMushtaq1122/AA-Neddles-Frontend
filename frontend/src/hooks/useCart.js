'use client';

import { useSelector, useDispatch } from 'react-redux';
import { useCallback, useEffect, useRef } from 'react';
import {
  addToCartAction,
  removeFromCartAction,
  updateQuantityAction,
  clearCartAction,
  toggleCartAction,
  openCartAction,
  closeCartAction,
  mergeCartFromApiAction,
  setCartFromApiAction,
  setSyncingAction,
  selectCartItems,
  selectCartIsOpen,
  selectCartSyncing,
  selectItemCount,
  selectSubtotal,
} from '@/store/slices/cartSlice';
import { selectIsAuthenticated } from '@/store/slices/authSlice';
import { cartApi } from '@/services/cart';
import { trackAddToCart } from '@/lib/meta-pixel';

function mapApiItem(item) {
  return {
    id: item.product?.id || item.productId,
    _cartItemId: item.id,
    title: item.product?.name || '',
    price: Number(item.product?.price ?? item.price ?? 0),
    image: item.product?.images?.[0]?.url || item.product?.image || '',
    slug: item.product?.slug || '',
    quantity: item.quantity,
    selectedSize: item.selectedSize || '',
    selectedColor: '',
  };
}

export function useCart() {
  const dispatch = useDispatch();
  const items = useSelector(selectCartItems);
  const isOpen = useSelector(selectCartIsOpen);
  const syncing = useSelector(selectCartSyncing);
  const itemCount = useSelector(selectItemCount);
  const subtotal = useSelector(selectSubtotal);
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const initialSyncDone = useRef(false);

  useEffect(() => {
    let mounted = true;
    if (isAuthenticated && !initialSyncDone.current) {
      initialSyncDone.current = true;
      if (mounted) dispatch(setSyncingAction(true));
      const localItems = [...items];
      cartApi.get()
        .then(async (res) => {
          if (!mounted || !res.success || !res.data) return;
          const apiItems = (res.data.items || []).map(mapApiItem);
          const getItemKey = (item) => `${item.id}:${item.selectedSize || ''}:${item.selectedColor || ''}`;
          const serverItemMap = new Map(apiItems.map((item) => [getItemKey(item), item]));

          if (!mounted) return;
          dispatch(mergeCartFromApiAction(apiItems));

          for (const localItem of localItems) {
            const serverItem = serverItemMap.get(getItemKey(localItem));
            if (!serverItem) {
              try { await cartApi.addItem(localItem.id, localItem.quantity, localItem.selectedSize); } catch {}
            } else if (localItem.quantity > serverItem.quantity) {
              try { await cartApi.updateItem(serverItem._cartItemId, localItem.quantity); } catch {}
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          if (mounted) dispatch(setSyncingAction(false));
        });
    } else if (!isAuthenticated) {
      initialSyncDone.current = false;
    }
    return () => {
      mounted = false;
    };
  }, [isAuthenticated, dispatch]);

  const addToCart = useCallback(
    async (product) => {
      dispatch(addToCartAction(product));
      if (isAuthenticated) {
        try {
          const result = await cartApi.addItem(product.id, product.quantity || 1, product.selectedSize || '');
          if (result?.success !== false) trackAddToCart(product);
        } catch {}
      } else {
        trackAddToCart(product);
      }
    },
    [dispatch, isAuthenticated]
  );

  const removeFromCart = useCallback(
    async (index, cartItemId) => {
      dispatch(removeFromCartAction(index));
      if (isAuthenticated && cartItemId) {
        try {
          await cartApi.removeItem(cartItemId);
        } catch {}
      }
    },
    [dispatch, isAuthenticated]
  );

  const updateQuantity = useCallback(
    async (index, quantity, cartItemId) => {
      dispatch(updateQuantityAction({ index, quantity }));
      if (isAuthenticated && cartItemId) {
        try {
          if (quantity <= 0) {
            await cartApi.removeItem(cartItemId);
          } else {
            await cartApi.updateItem(cartItemId, quantity);
          }
        } catch {}
      }
    },
    [dispatch, isAuthenticated]
  );

  const clearCart = useCallback(async () => {
    dispatch(clearCartAction());
    if (isAuthenticated) {
      try {
        await cartApi.clear();
      } catch {}
    }
  }, [dispatch, isAuthenticated]);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) return;
    dispatch(setSyncingAction(true));
    try {
      const res = await cartApi.get();
      if (res.success && res.data) {
        const apiItems = (res.data.items || []).map(mapApiItem);
        dispatch(setCartFromApiAction(apiItems));
      }
    } catch {}
    finally {
      dispatch(setSyncingAction(false));
    }
  }, [dispatch, isAuthenticated]);

  const toggleCart = useCallback(() => dispatch(toggleCartAction()), [dispatch]);
  const openCart = useCallback(() => dispatch(openCartAction()), [dispatch]);
  const closeCart = useCallback(() => dispatch(closeCartAction()), [dispatch]);

  return { items, isOpen, syncing, itemCount, subtotal, addToCart, removeFromCart, updateQuantity, clearCart, refreshCart, toggleCart, openCart, closeCart };
}
