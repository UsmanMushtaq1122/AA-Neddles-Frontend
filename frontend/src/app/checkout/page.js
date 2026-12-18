'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Loader2, Truck, Shield, Lock, ChevronRight, ChevronDown, MapPin, Phone,
  Mail, User, Check, Store, Clock, Package, Tag, X, AlertCircle,
  Gift, MessageSquare, Banknote, Info, ArrowLeft,
} from 'lucide-react';
import { useCart } from '@/hooks/useCart';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { ordersApi } from '@/services/orders';
import { productsApi } from '@/services/products';
import { api } from '@/services';
import { roundPrice } from '@/lib/utils';
import FloatingInput from '@/components/checkout/FloatingInput';
import CheckoutSection from '@/components/checkout/CheckoutSection';
import PaymentCard from '@/components/checkout/PaymentCard';
import OrderSummaryContent, { CheckoutSkeleton } from '@/components/checkout/OrderSummaryContent';
import EmptyCart from '@/components/checkout/EmptyCart';
import OrderConfirmed from '@/components/checkout/OrderConfirmed';
import {
  EXPRESS_DAYS, STANDARD_DAYS, PAKISTAN_PROVINCES, CITIES_BY_PROVINCE,
  getEstimatedDelivery,
} from '@/components/checkout/constants';
import { settingsApi, DEFAULT_SHIPPING } from '@/services/settings';
import {
  getMetaTrackingContext,
  trackAddPaymentInfo,
  trackInitiateCheckout,
  trackPurchase,
  useMarketingConsent,
} from '@/lib/meta-pixel';
import { BUY_NOW_CHECKOUT_KEY } from '@/lib/checkout';

export default function CheckoutPage() {
  return <CheckoutContent />;
}

function getBuyNowCheckoutSource() {
  const isBuyNow = new URLSearchParams(window.location.search).get('mode') === 'buy-now';
  if (!isBuyNow) {
    return {
      loaded: true,
      isBuyNow: false,
      item: null,
      error: '',
    };
  }

  try {
    const storedItem = window.sessionStorage.getItem(BUY_NOW_CHECKOUT_KEY);
    if (!storedItem) throw new Error('Buy Now item is missing.');

    const parsedItem = JSON.parse(storedItem);
    const price = Number(parsedItem?.price);
    const quantity = Number(parsedItem?.quantity);
    if (
      !parsedItem ||
      typeof parsedItem.id !== 'string' ||
      typeof parsedItem.title !== 'string' ||
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      throw new Error('Buy Now item is invalid.');
    }

    return {
      loaded: true,
      isBuyNow: true,
      item: {
        ...parsedItem,
        price,
        quantity,
        image: typeof parsedItem.image === 'string' ? parsedItem.image : '',
        selectedSize:
          typeof parsedItem.selectedSize === 'string' ? parsedItem.selectedSize : '',
        selectedColor:
          typeof parsedItem.selectedColor === 'string' ? parsedItem.selectedColor : null,
      },
      error: '',
    };
  } catch (error) {
    console.error('Unable to load Buy Now checkout item', error);
    try {
      window.sessionStorage.removeItem(BUY_NOW_CHECKOUT_KEY);
    } catch (cleanupError) {
      console.error('Unable to clear invalid Buy Now checkout item', cleanupError);
    }
    return {
      loaded: true,
      isBuyNow: true,
      item: null,
      error: 'We could not load this product for checkout. Please return to the product page and try again.',
    };
  }
}

function CheckoutContent() {
  const router = useRouter();
  const {
    items: cartItems,
    subtotal: cartSubtotal,
    clearCart,
    refreshCart,
    syncing,
  } = useCart();
  const { user, isAuthenticated, hydrated } = useAuth();
  const { addToast } = useToast();
  const firstNameRef = useRef(null);
  const checkoutStarted = useRef(false);
  const paymentInfoTracked = useRef(false);
  const marketingConsent = useMarketingConsent();

  const [hydratedPage, setHydratedPage] = useState(false);
  const [checkoutSource, setCheckoutSource] = useState({
    loaded: false,
    isBuyNow: false,
    item: null,
    error: '',
  });
  const items = useMemo(
    () =>
      checkoutSource.isBuyNow && checkoutSource.item
        ? [checkoutSource.item]
        : cartItems,
    [checkoutSource.isBuyNow, checkoutSource.item, cartItems]
  );
  const subtotal = useMemo(
    () =>
      checkoutSource.isBuyNow && checkoutSource.item
        ? roundPrice(checkoutSource.item.price * checkoutSource.item.quantity)
        : cartSubtotal,
    [checkoutSource.isBuyNow, checkoutSource.item, cartSubtotal]
  );
  const checkoutRedirect = checkoutSource.isBuyNow
    ? '/checkout?mode=buy-now'
    : '/checkout';

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      const source = getBuyNowCheckoutSource();
      if (!source.isBuyNow || !source.item) {
        setCheckoutSource(source);
        return;
      }

      try {
        const response = await productsApi.getById(source.item.id);
        const price = Number(response?.data?.price);
        if (!Number.isFinite(price) || price <= 0) {
          throw new Error('The product price is unavailable.');
        }
        if (active) {
          setCheckoutSource({
            ...source,
            item: { ...source.item, price },
          });
        }
      } catch (error) {
        console.error('Unable to refresh Buy Now checkout price', error);
        if (active) {
          setCheckoutSource({
            ...source,
            error: 'We could not verify the current product price. Please return to the product page and try again.',
          });
        }
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  // Revalidate live product prices and cart state from the backend API on checkout mount
  useEffect(() => {
    if (isAuthenticated) {
      refreshCart();
    }
  }, [isAuthenticated, refreshCart]);

  // Fallback route protection in case the middleware matcher is bypassed
  useEffect(() => {
    if (hydrated && checkoutSource.loaded && !isAuthenticated) {
      router.replace(`/login?redirect=${encodeURIComponent(checkoutRedirect)}`);
    }
  }, [hydrated, checkoutSource.loaded, isAuthenticated, checkoutRedirect, router]);
  const [step, setStep] = useState('checkout');
  const [placing, setPlacing] = useState(false);
  const [confirmedOrderNumber, setConfirmedOrderNumber] = useState('');
  const [confirmedEmailAccepted, setConfirmedEmailAccepted] = useState(false);
  const [shipping, setShipping] = useState(DEFAULT_SHIPPING);
  const [openSection, setOpenSection] = useState('customer');
  const [customer, setCustomer] = useState({ firstName: '', lastName: '', email: '', phone: '' });
  const [address, setAddress] = useState({ country: 'Pakistan', province: '', city: '', area: '', line1: '', line2: '', postalCode: '' });
  const [deliveryMethod, setDeliveryMethod] = useState('standard');
  const paymentMethod = 'cod';
  const [giftNote, setGiftNote] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponState, setCouponState] = useState('idle');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [couponMessage, setCouponMessage] = useState('');
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  useEffect(() => {
    const timer = setTimeout(() => setHydratedPage(true), 0);
    setTimeout(() => firstNameRef.current?.focus(), 300);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    settingsApi.getShipping().then(setShipping);
  }, []);

  useEffect(() => {
    if (isAuthenticated && user) {
      setCustomer((prev) => ({
        ...prev,
        firstName: prev.firstName || user.name?.split(' ')[0] || '',
        lastName: prev.lastName || user.name?.split(' ').slice(1).join(' ') || '',
        email: prev.email || user.email || '',
        phone: prev.phone || user.phone || '',
      }));
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    if (!hydratedPage || !checkoutSource.loaded || syncing || !items.length || !marketingConsent || checkoutStarted.current) return;
    checkoutStarted.current = true;
    trackInitiateCheckout(items);
  }, [hydratedPage, checkoutSource.loaded, items, marketingConsent, syncing]);

  useEffect(() => {
    if (hydratedPage && checkoutSource.loaded && items.length === 0 && step !== 'confirmed') {
      const timer = setTimeout(() => setStep('empty'), 0);
      return () => clearTimeout(timer);
    }
  }, [hydratedPage, checkoutSource.loaded, items, step]);

  const shippingCost = useMemo(() => {
    if (deliveryMethod === 'express') return Number(shipping.expressShippingCost) || 0;
    return Number(shipping.freeShippingThreshold) > 0 && subtotal >= Number(shipping.freeShippingThreshold) ? 0 : Number(shipping.shippingCost) || 0;
  }, [deliveryMethod, subtotal, shipping]);

  const codFee = useMemo(
    () => (shipping.codEnabled ? Number(shipping.codFee) || 0 : 0),
    [shipping]
  );

  const total = useMemo(() => roundPrice(Math.max(0, subtotal - discountAmount + shippingCost + codFee)), [subtotal, discountAmount, shippingCost, codFee]);

  const estimatedDelivery = useMemo(() => {
    const days = deliveryMethod === 'express' ? EXPRESS_DAYS : STANDARD_DAYS;
    return getEstimatedDelivery(days);
  }, [deliveryMethod]);

  const availableCities = useMemo(() => {
    if (!address.province) return [];
    return CITIES_BY_PROVINCE[address.province] || [];
  }, [address.province]);

  const validateField = useCallback((field, value) => {
    switch (field) {
      case 'firstName': return !value.trim() ? 'First name is required' : '';
      case 'lastName': return !value.trim() ? 'Last name is required' : '';
      case 'email':
        if (!value.trim()) return 'Email is required';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Enter a valid email address';
        return '';
      case 'phone':
        if (!value.trim()) return 'Phone number is required';
        if (!/^(\+92|0)?3[0-9]{9}$/.test(value.replace(/[\s\-()]/g, '')))
          return 'Enter a valid PK phone (03XX XXXXXXX)';
        return '';
      case 'line1': return !value.trim() ? 'Address is required' : '';
      case 'province': return !value ? 'Province is required' : '';
      case 'city': return !value ? 'City is required' : '';
      default: return '';
    }
  }, []);

  const handleBlur = useCallback((field, value) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateField(field, value);
    setErrors((prev) => {
      const next = { ...prev };
      if (err) next[field] = err;
      else delete next[field];
      return next;
    });
  }, [validateField]);

  const validate = useCallback(() => {
    const e = {};
    e.firstName = validateField('firstName', customer.firstName);
    e.lastName = validateField('lastName', customer.lastName);
    e.email = validateField('email', customer.email);
    e.phone = validateField('phone', customer.phone);
    e.line1 = validateField('line1', address.line1);
    e.province = validateField('province', address.province);
    e.city = validateField('city', address.city);
    Object.keys(e).forEach((k) => { if (!e[k]) delete e[k]; });
    return e;
  }, [customer, address, validateField]);

  const scrollToError = (errs) => {
    const firstKey = Object.keys(errs)[0];
    if (!firstKey) return;
    const el = document.querySelector(`[data-field="${firstKey}"]`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const advanceSection = useCallback((from, to) => {
    let sectionErrors = {};
    if (from === 'customer') {
      ['firstName', 'lastName', 'email', 'phone'].forEach((f) => {
        const val = f === 'firstName' ? customer.firstName : f === 'lastName' ? customer.lastName : f === 'email' ? customer.email : customer.phone;
        const err = validateField(f, val);
        if (err) sectionErrors[f] = err;
      });
    } else if (from === 'shipping') {
      ['line1', 'province', 'city'].forEach((f) => {
        const val = f === 'line1' ? address.line1 : f === 'province' ? address.province : address.city;
        const err = validateField(f, val);
        if (err) sectionErrors[f] = err;
      });
    }
    setTouched((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(sectionErrors).map((k) => [k, true])) }));
    setErrors((prev) => ({ ...prev, ...sectionErrors }));
    if (Object.keys(sectionErrors).length === 0) setOpenSection(to);
  }, [customer, address, validateField]);

  const applyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponState('loading');
    try {
      const res = await api.post('/coupons/validate', {
        code: couponCode.trim(),
        orderTotal: subtotal,
      });
      if (res.success && res.data) {
        setDiscountAmount(res.data.discountAmount);
        setCouponState('success');
        setCouponMessage(res.data.message || 'Coupon applied!');
        addToast('Coupon applied successfully!', 'success');
      }
    } catch (err) {
      setDiscountAmount(0);
      setCouponState('error');
      setCouponMessage(err.message || 'Invalid coupon code');
    }
  };

  const removeCoupon = () => {
    setCouponCode('');
    setCouponState('idle');
    setDiscountAmount(0);
    setCouponMessage('');
  };

  const formatCardNumber = (val) => {
    const d = val.replace(/\D/g, '').slice(0, 16);
    return d.replace(/(.{4})/g, '$1 ').trim();
  };

  const formatExpiry = (val) => {
    const d = val.replace(/\D/g, '').slice(0, 4);
    return d.length >= 3 ? d.slice(0, 2) + '/' + d.slice(2) : d;
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (placing) return;
    const allErrors = validate();
    setErrors(allErrors);
    setTouched(Object.fromEntries(Object.keys(allErrors).map((k) => [k, true])));
    if (Object.keys(allErrors).length > 0) {
      scrollToError(allErrors);
      return;
    }
    if (!paymentInfoTracked.current && items.length && trackAddPaymentInfo(items)) {
      paymentInfoTracked.current = true;
    }
    setPlacing(true);
    try {
      const orderPayload = {
        items: items.map((item) => ({
          productId: item.id,
          quantity: item.quantity,
          price: item.price,
          selectedSize: item.selectedSize || '',
        })),
        shippingAddress: {
          firstName: customer.firstName, lastName: customer.lastName, email: customer.email, phone: customer.phone,
          addressLine1: address.line1, addressLine2: address.line2 || '', city: address.city, province: address.province, country: 'Pakistan', postalCode: address.postalCode || '',
        },
        paymentMethod: 'COD',
        deliveryMethod,
        ...(couponState === 'success' && couponCode.trim() ? { couponCode: couponCode.trim() } : {}),
        ...(giftNote.trim() ? { giftNote: giftNote.trim() } : {}),
        ...(orderNotes.trim() ? { notes: orderNotes.trim(), orderNotes: orderNotes.trim() } : {}),
        metaTracking: getMetaTrackingContext(),
      };
      const res = await ordersApi.create(orderPayload);
      if (res.success) {
        const order = res.data?.order || res.data;
        if (order?.metaPurchaseEventId) trackPurchase(order, order.metaPurchaseEventId);
        if (checkoutSource.isBuyNow) {
          try {
            window.sessionStorage.removeItem(BUY_NOW_CHECKOUT_KEY);
          } catch (error) {
            console.error('Unable to clear completed Buy Now checkout item', error);
          }
        } else {
          clearCart();
        }
        setConfirmedOrderNumber(order?.orderNumber || '');
        setConfirmedEmailAccepted(
          res.data?.order?.emailStatus === 'accepted' || res.data?.emailStatus === 'accepted'
        );
        setPlacing(false);
        setStep('confirmed');
        addToast('Order placed successfully!', 'success');
      } else {
        throw new Error(res.message || 'Failed to place order');
      }
    } catch (err) {
      if (err.status === 401 || err.message?.toLowerCase().includes('token') || err.message?.toLowerCase().includes('unauthorized') || err.message?.toLowerCase().includes('expired')) {
        addToast('Your session has expired. Please sign in to complete your order.', 'error');
        setTimeout(() => {
          router.push(`/login?redirect=${encodeURIComponent(checkoutRedirect)}`);
        }, 1500);
      } else {
        addToast(err.message || 'Failed to place order. Please try again.', 'error');
      }
    } finally {
      setPlacing(false);
    }
  };

  if (!hydratedPage || !checkoutSource.loaded) return <CheckoutSkeleton />;
  if (hydrated && !isAuthenticated) return <CheckoutSkeleton />;
  if (checkoutSource.error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-xl font-semibold text-noor-black">Unable to start checkout</h1>
        <p className="mt-3 text-sm text-zinc-500">{checkoutSource.error}</p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-12 items-center justify-center bg-noor-black px-8 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-noor-gold"
        >
          Continue shopping
        </Link>
      </div>
    );
  }
  if (step === 'empty') return <EmptyCart />;
  if (step === 'confirmed') {
    return (
      <OrderConfirmed
        email={customer.email}
        emailAccepted={confirmedEmailAccepted}
        orderNumber={confirmedOrderNumber}
      />
    );
  }

  return (
    <div>
      <div style={{ height: '88px' }} aria-hidden="true" />

      <div className="bg-white border-b border-zinc-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <div className="flex items-center justify-center gap-4 sm:gap-8 flex-wrap">
            {[
              { icon: <Check size={12} strokeWidth={3} />, text: 'Secure Checkout' },
              { icon: <Banknote size={12} />, text: 'Cash On Delivery' },
              { icon: <Package size={12} />, text: 'Easy Returns' },
              { icon: <Check size={12} strokeWidth={3} />, text: '100% Original' },
              { icon: <Shield size={12} />, text: 'Secure Payment' },
            ].map((item) => (
              <span key={item.text} className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-medium text-zinc-500 uppercase tracking-[0.06em]">
                <span className="text-emerald-500">{item.icon}</span>
                {item.text}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10">
        <div className="flex items-center justify-between mb-6 md:mb-8">
          <div>
            <h1 className="ty-h2 text-noor-black">Checkout</h1>
            <div className="flex items-center gap-1.5 mt-1">
              <Lock size={12} className="text-zinc-400" />
              <span className="ty-caption text-zinc-400">Secure checkout • SSL encrypted</span>
            </div>
          </div>
          <Link href="/" className="hidden sm:flex items-center gap-1.5 text-[12px] text-zinc-400 hover:text-noor-black transition-colors">
            <ArrowLeft size={14} /> Back to shop
          </Link>
        </div>

        <div className="flex items-center gap-0 mb-8 overflow-x-auto pb-2">
          {[
            { label: 'Cart', idx: 0 },
            { label: 'Information', idx: 1 },
            { label: 'Shipping', idx: 2 },
            { label: 'Payment', idx: 3 },
            { label: 'Confirmation', idx: 4 },
          ].map((s, i) => {
            const currentMap = { customer: 1, shipping: 2, delivery: 2, payment: 3 };
            const currentIdx = currentMap[openSection] || 0;
            const isActive = s.idx === currentIdx;
            const isCompleted = s.idx < currentIdx;
            return (
              <span key={s.label} className="flex items-center shrink-0">
                <span className={`text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.08em] transition-colors ${isActive ? 'text-noor-black font-bold' : isCompleted ? 'text-emerald-500' : 'text-zinc-300'}`}>
                  {s.label}
                </span>
                {i < 4 && <ChevronRight size={12} className="mx-1.5 sm:mx-2 text-zinc-200 shrink-0" />}
              </span>
            );
          })}
        </div>

        <form onSubmit={handlePlaceOrder} noValidate>
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 lg:gap-12">
            <div className="lg:col-span-3">
              <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
                <CheckoutSection
                  number={1} title="CUSTOMER INFORMATION"
                  subtitle={customer.email || 'Name, email, phone'}
                  completed={customer.firstName && customer.lastName && customer.email && customer.phone && !errors.firstName}
                  active={openSection === 'customer'}
                  onClick={() => setOpenSection('customer')}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FloatingInput ref={firstNameRef} label="First Name" id="firstName" required value={customer.firstName} onChange={(e) => setCustomer({ ...customer, firstName: e.target.value })} onBlur={() => handleBlur('firstName', customer.firstName)} error={touched.firstName ? errors.firstName : undefined} data-field="firstName" autoComplete="given-name" />
                    <FloatingInput label="Last Name" id="lastName" required value={customer.lastName} onChange={(e) => setCustomer({ ...customer, lastName: e.target.value })} onBlur={() => handleBlur('lastName', customer.lastName)} error={touched.lastName ? errors.lastName : undefined} data-field="lastName" autoComplete="family-name" />
                    <FloatingInput label="Email Address" id="email" type="email" required value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} onBlur={() => handleBlur('email', customer.email)} error={touched.email ? errors.email : undefined} data-field="email" autoComplete="email" />
                    <FloatingInput label="Phone Number" id="phone" type="tel" required value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} onBlur={() => handleBlur('phone', customer.phone)} error={touched.phone ? errors.phone : undefined} data-field="phone" placeholder="03XX XXXXXXX" autoComplete="tel" />
                  </div>
                  {!isAuthenticated && (
                    <p className="text-[12px] text-zinc-400 mt-4">
                      Already have an account?{' '}
                      <Link href="/login?redirect=/checkout" className="text-noor-maroon font-semibold hover:underline">Sign in</Link>
                    </p>
                  )}
                  <label className="flex items-center gap-3 cursor-pointer py-3 mt-1">
                    <input type="checkbox" className="w-4 h-4 accent-noor-black border-zinc-300 rounded" />
                    <span className="text-[12px] text-zinc-500">Email me with news and offers</span>
                  </label>
                  <button type="button" onClick={() => advanceSection('customer', 'shipping')} className="w-full py-3.5 bg-noor-black text-white text-[11px] font-semibold uppercase tracking-[0.12em] hover:bg-noor-gold transition-colors duration-300">
                    CONTINUE TO SHIPPING
                  </button>
                </CheckoutSection>

                <CheckoutSection
                  number={2} title="SHIPPING ADDRESS"
                  subtitle={address.line1 ? `${address.line1}, ${address.city}` : 'Where should we deliver?'}
                  completed={address.line1 && address.province && address.city && !errors.line1}
                  active={openSection === 'shipping'}
                  onClick={() => setOpenSection('shipping')}
                >
                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] uppercase tracking-[0.1em] font-medium text-zinc-400 mb-1.5 block">Country / Region</label>
                      <div className="w-full px-4 py-3.5 border border-zinc-200 bg-zinc-50 text-[13px] text-noor-black font-medium">Pakistan</div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FloatingInput as="select" label="Province" id="province" required value={address.province} onChange={(e) => setAddress({ ...address, province: e.target.value, city: '' })} onBlur={() => handleBlur('province', address.province)} error={touched.province ? errors.province : undefined} data-field="province">
                        <option value="">Select Province</option>
                        {PAKISTAN_PROVINCES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                      </FloatingInput>
                      <FloatingInput as="select" label="City" id="city" required value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} onBlur={() => handleBlur('city', address.city)} error={touched.city ? errors.city : undefined} data-field="city">
                        <option value="">{address.province ? 'Select City' : 'Select province first'}</option>
                        {availableCities.map((c) => <option key={c} value={c}>{c}</option>)}
                      </FloatingInput>
                    </div>
                    <FloatingInput label="Area / Locality" id="area" value={address.area} onChange={(e) => setAddress({ ...address, area: e.target.value })} placeholder="e.g. DHA Phase 5" />
                    <FloatingInput label="Address Line 1" id="line1" required value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value })} onBlur={() => handleBlur('line1', address.line1)} error={touched.line1 ? errors.line1 : undefined} data-field="line1" placeholder="Street address, house no." autoComplete="address-line1" />
                    <FloatingInput label="Address Line 2" id="line2" value={address.line2} onChange={(e) => setAddress({ ...address, line2: e.target.value })} placeholder="Apartment, suite, floor (optional)" autoComplete="address-line2" />
                    <FloatingInput label="Postal Code" id="postalCode" value={address.postalCode} onChange={(e) => setAddress({ ...address, postalCode: e.target.value })} placeholder="Optional" autoComplete="postal-code" />
                  </div>
                  <button type="button" onClick={() => advanceSection('shipping', 'delivery')} className="mt-5 w-full py-3.5 bg-noor-black text-white text-[11px] font-semibold uppercase tracking-[0.12em] hover:bg-noor-gold transition-colors duration-300">
                    CONTINUE TO DELIVERY
                  </button>
                </CheckoutSection>

                <CheckoutSection
                  number={3} title="DELIVERY METHOD"
                  subtitle={`${deliveryMethod === 'express' ? 'Express' : 'Standard'} • ${estimatedDelivery}`}
                  completed={false}
                  active={openSection === 'delivery'}
                  onClick={() => setOpenSection('delivery')}
                >
                  <div className="space-y-3">
                    {[
                      { id: 'standard', label: 'Standard Delivery', sub: '3\u20135 Business Days', cost: Number(shipping.freeShippingThreshold) > 0 && subtotal >= Number(shipping.freeShippingThreshold) ? 'Free' : `Rs.${shipping.shippingCost}`, icon: <Truck size={20} className="text-zinc-400" /> },
                      { id: 'express', label: 'Express Delivery', sub: '1\u20132 Business Days', cost: `Rs.${shipping.expressShippingCost}`, icon: <Clock size={20} className="text-zinc-400" /> },
                    ].map((opt) => (
                      <label key={opt.id} className={`flex items-center gap-4 p-4 border-2 rounded-lg cursor-pointer transition-all duration-200 ${deliveryMethod === opt.id ? 'border-noor-black bg-white shadow-sm' : 'border-zinc-200 bg-white hover:border-zinc-300'}`}>
                        <input type="radio" name="deliveryMethod" value={opt.id} checked={deliveryMethod === opt.id} onChange={() => setDeliveryMethod(opt.id)} className="sr-only" />
                        <span className={`w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${deliveryMethod === opt.id ? 'border-noor-black' : 'border-zinc-300'}`}>
                          {deliveryMethod === opt.id && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="w-2 h-2 rounded-full bg-noor-black" />}
                        </span>
                        <span className="shrink-0">{opt.icon}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] font-semibold text-noor-black">{opt.label}</p>
                          <p className="text-[11px] text-zinc-400">{opt.sub}</p>
                          <p className="text-[10px] text-zinc-300 mt-0.5">Expected: {getEstimatedDelivery(opt.id === 'express' ? EXPRESS_DAYS : STANDARD_DAYS)}</p>
                        </div>
                        <span className={`text-[13px] font-semibold shrink-0 ${opt.cost === 'Free' ? 'text-emerald-600' : 'text-noor-black'}`}>{opt.cost}</span>
                      </label>
                    ))}
                    {deliveryMethod === 'standard' && Number(shipping.freeShippingThreshold) > 0 && subtotal < Number(shipping.freeShippingThreshold) && subtotal > 0 && (
                      <div className="flex items-center gap-2 p-3 bg-noor-gold/5 border border-noor-gold/20 rounded-lg">
                        <Info size={14} className="text-noor-gold shrink-0" />
                        <p className="text-[11px] text-amber-700 font-medium">
                          Add Rs.{(Number(shipping.freeShippingThreshold) - subtotal).toLocaleString()} more for free standard shipping
                        </p>
                      </div>
                    )}
                  </div>
                  <button type="button" onClick={() => setOpenSection('payment')} className="mt-5 w-full py-3.5 bg-noor-black text-white text-[11px] font-semibold uppercase tracking-[0.12em] hover:bg-noor-gold transition-colors duration-300">
                    CONTINUE TO PAYMENT
                  </button>
                </CheckoutSection>

                <CheckoutSection
                  number={4} title="PAYMENT METHOD"
                  subtitle="Cash on Delivery (COD)"
                  completed={false}
                  active={openSection === 'payment'}
                  onClick={() => setOpenSection('payment')}
                >
                  <div className="space-y-3">
                    <PaymentCard
                      id="pay-cod"
                      selected={true}
                      onSelect={() => {}}
                      icon={<Banknote size={20} className="text-noor-gold" />}
                      label="Cash on Delivery (COD)"
                      description="Pay with cash when your parcel is delivered to your doorstep. Please ensure exact change is available."
                      popular
                    />
                  </div>

                  <div className="mt-6 pt-5 border-t border-zinc-100">
                    <div className="flex items-center gap-2 mb-3">
                      <Gift size={14} className="text-noor-gold" />
                      <span className="text-[11px] font-semibold text-noor-black uppercase tracking-[0.08em]">Gift Note (Optional)</span>
                    </div>
                    <div className="relative">
                      <textarea
                        value={giftNote}
                        onChange={(e) => setGiftNote(e.target.value.slice(0, 200))}
                        rows={3}
                        placeholder="Write a special message for your loved one..."
                        className="w-full px-4 py-3 border border-zinc-200 bg-white text-[13px] text-noor-black placeholder:text-zinc-300 focus:outline-none focus:ring-1 focus:ring-noor-gold/30 focus:border-noor-gold transition-all resize-none"
                      />
                      <span className="absolute bottom-2 right-3 text-[10px] text-zinc-300">{giftNote.length}/200</span>
                    </div>
                  </div>

                  <div className="mt-5">
                    <div className="flex items-center gap-2 mb-3">
                      <MessageSquare size={14} className="text-zinc-400" />
                      <span className="text-[11px] font-semibold text-noor-black uppercase tracking-[0.08em]">Order Notes (Optional)</span>
                    </div>
                    <textarea
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      rows={2}
                      placeholder="Any special delivery instructions? e.g. Call before delivery, leave at reception..."
                      className="w-full px-4 py-3 border border-zinc-200 bg-white text-[13px] text-noor-black placeholder:text-zinc-300 focus:outline-none focus:ring-1 focus:ring-noor-gold/30 focus:border-noor-gold transition-all resize-none"
                    />
                  </div>
                </CheckoutSection>
              </div>

              <div className="hidden lg:block mt-6">
                <motion.button whileTap={{ scale: 0.985 }} type="submit" disabled={placing} className="w-full py-4 bg-noor-black text-white text-[12px] font-semibold uppercase tracking-[0.14em] hover:bg-noor-gold transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3 rounded-lg">
                  {placing ? (<><Loader2 size={18} className="animate-spin" /> Processing Your Order...</>) : (<><Lock size={15} /> Place Secure Order — Rs.{total.toLocaleString()}</>)}
                </motion.button>
                <p className="text-center text-[10px] text-zinc-300 mt-3">
                  By placing your order, you agree to our{' '}
                  <Link href="/terms" className="underline hover:text-zinc-500">Terms & Conditions</Link>
                  {' '}and{' '}
                  <Link href="/privacy-policy" className="underline hover:text-zinc-500">Privacy Policy</Link>.
                </p>
              </div>
            </div>

            <div className="lg:col-span-2">
              <OrderSummaryContent items={items} subtotal={subtotal} shippingCost={shippingCost} discountAmount={discountAmount} total={total} codFee={codFee} couponCode={couponCode} setCouponCode={setCouponCode} couponState={couponState} couponMessage={couponMessage} applyCoupon={applyCoupon} removeCoupon={removeCoupon} mobile />

              <div className="hidden lg:block sticky top-28">
                <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
                  <OrderSummaryContent items={items} subtotal={subtotal} shippingCost={shippingCost} discountAmount={discountAmount} total={total} codFee={codFee} couponCode={couponCode} setCouponCode={setCouponCode} couponState={couponState} couponMessage={couponMessage} applyCoupon={applyCoupon} removeCoupon={removeCoupon} />
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>

      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-zinc-200 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] lg:hidden z-40">
        <motion.button whileTap={{ scale: 0.985 }} type="submit" disabled={placing} onClick={handlePlaceOrder} className="w-full py-4 bg-noor-black text-white text-[12px] font-semibold uppercase tracking-[0.14em] hover:bg-noor-gold transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3 rounded-lg">
          {placing ? (<><Loader2 size={18} className="animate-spin" /> Processing...</>) : (<><Lock size={15} /> Place Secure Order — Rs.{total.toLocaleString()}</>)}
        </motion.button>
        <p className="text-center text-[9px] text-zinc-300 mt-2">By placing your order you agree to our Terms & Privacy Policy</p>
      </div>
      <div className="h-32 lg:hidden" />
    </div>
  );
}
