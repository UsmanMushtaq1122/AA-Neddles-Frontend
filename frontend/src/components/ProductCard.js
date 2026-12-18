'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Heart, ArrowRight, ScanSearch } from 'lucide-react';
import { useCart } from '@/hooks/useCart';
import { useWishlist } from '@/hooks/useWishlist';
import { useToast } from '@/hooks/useToast';
import QuickViewModal from '@/components/QuickViewModal';
import WhatsAppOrderLink from '@/components/WhatsAppOrderLink';
import { productCardImageUrl } from '@/lib/cloudinary';

export default function ProductCard({ product }) {
  const [imageError, setImageError] = useState(false);
  const [quickViewOpen, setQuickViewOpen] = useState(false);
  const { addToCart } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { addToast } = useToast();

  const handleQuickView = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setQuickViewOpen(true);
  };

  const handleWishlistToggle = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const wasWishlisted = isWishlisted(product.id);
    toggleWishlist(product);
    addToast(wasWishlisted ? 'Removed from wishlist' : 'Added to wishlist', 'info');
  };

  if (!product) return null;

  const stock = Number(product.stock);
  const isOutOfStock = !Number.isFinite(stock) || stock <= 0;
  const slug = product.slug || product.id;
  const sellingPrice = Number(product.price);
  const compareAtPrice = Number(product.compareAtPrice);
  const hasDiscount =
    product.compareAtPrice != null &&
    Number.isFinite(sellingPrice) &&
    sellingPrice > 0 &&
    Number.isFinite(compareAtPrice) &&
    compareAtPrice > sellingPrice;
  const discountPercentage =
    hasDiscount
      ? Math.round(((compareAtPrice - sellingPrice) / compareAtPrice) * 100)
      : 0;

  return (
    <>
    <div className="group relative block rounded-3xl md:rounded-[20px] max-md:rounded-[16px] transition-all duration-300 ease hover:-translate-y-1 hover:shadow-[0_12px_30px_rgba(0,0,0,0.12)] will-change-transform">
      <div className="relative aspect-[3/4] overflow-hidden bg-noor-cream rounded-3xl md:rounded-[20px] max-md:rounded-[16px]">
        <Link href={`/product/${slug}`} className="block w-full h-full" aria-label={product.title}>
          {product.images?.[0] && !imageError ? (
            <Image
              src={productCardImageUrl(product.images[0])}
              alt={product.title ? `${product.title} — AA Needles` : 'AA Needles product'}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
              className="object-cover group-hover:scale-105 transition-transform duration-700"
              quality={90}
              onError={() => setImageError(true)}
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-noor-gray">
              <span className="ty-caption">No Image</span>
            </div>
          )}
        </Link>

        {discountPercentage > 0 && (
          <span className="pointer-events-none absolute left-0 top-0 z-20 rounded-tl-xl rounded-tr-xl rounded-br-md bg-[#c9dfad] px-2.5 py-1 text-xs font-semibold text-[#24301e] shadow-sm">
            {discountPercentage}% OFF
          </span>
        )}

        {isOutOfStock && (
          <span className="pointer-events-none absolute left-1/2 top-1/2 z-[5] -translate-x-1/2 -translate-y-1/2 bg-black/85 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white">
            SOLD OUT
          </span>
        )}

        {product.badge ? (
          <span className={`absolute left-3 px-3 py-1 bg-noor-maroon text-white text-xs font-medium shadow-sm z-10 rounded-full ${discountPercentage > 0 ? 'top-10' : 'top-3'}`}>
            {product.badge}
          </span>
        ) : product.isNew ? (
          <span className={`absolute left-3 px-3 py-1 bg-white text-black text-xs font-medium shadow-sm z-10 rounded-full ${discountPercentage > 0 ? 'top-10' : 'top-3'}`}>
            New
          </span>
        ) : null}

        {/* Mobile touch-accessible wishlist toggle */}
        <button
          type="button"
          onClick={handleWishlistToggle}
          className="md:hidden absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-white/90 backdrop-blur-xs flex items-center justify-center shadow-sm"
          aria-label={isWishlisted(product.id) ? 'Remove from wishlist' : 'Add to wishlist'}
        >
          <Heart
            size={16}
            className={isWishlisted(product.id) ? 'fill-noor-maroon text-noor-maroon' : 'text-zinc-600'}
          />
        </button>

        {!isOutOfStock && (
          <WhatsAppOrderLink
            product={product}
            iconOnly
            className="absolute bottom-3 right-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-md text-[#25D366] transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2 md:hidden"
          />
        )}

        <div className="absolute bottom-0 left-0 right-0 p-3 translate-y-full group-hover:translate-y-0 group-focus-within:translate-y-0 transition-transform duration-300 z-10 pointer-events-auto">
          <div className="flex items-center bg-white/95 backdrop-blur-sm rounded-xl shadow-lg px-4 py-2.5">
            <Link href={`/product/${slug}`} className="flex items-center gap-2 text-sm font-medium text-zinc-800 flex-1 hover:text-noor-maroon transition-colors">
              View Details
              <ArrowRight size={16} strokeWidth={2} />
            </Link>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleQuickView}
                className="flex items-center justify-center w-9 h-9 rounded-full hover:bg-zinc-100 transition-colors"
                aria-label="Quick view"
              >
                <ScanSearch size={20} className="text-zinc-500" />
              </button>
              {!isOutOfStock && (
                <WhatsAppOrderLink
                  product={product}
                  iconOnly
                  className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[#25D366]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] text-[#25D366]"
                />
              )}
              <button
                type="button"
                onClick={handleWishlistToggle}
                className="flex items-center justify-center w-9 h-9 rounded-full hover:bg-zinc-100 transition-colors"
                aria-label="Add to wishlist"
              >
                <Heart
                  size={20}
                  className={isWishlisted(product.id) ? 'fill-noor-maroon text-noor-maroon' : 'text-zinc-400 hover:text-noor-gold transition-colors'}
                />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 px-1">
        <Link href={`/product/${slug}`} className="block">
          <h3 className="ty-body text-black font-normal line-clamp-2 hover:text-noor-maroon transition-colors">
            {product.title}
          </h3>
          {hasDiscount ? (
            <div className="flex items-center gap-2 mt-1">
              <p className="ty-price font-bold text-noor-maroon">
                {`Rs. ${product.price.toLocaleString()}`}
              </p>
              <p className="text-[13px] text-zinc-400 line-through">
                {`Rs. ${product.compareAtPrice.toLocaleString()}`}
              </p>
            </div>
          ) : (
            <p className="ty-price font-bold text-black mt-1">
              {`Rs. ${product.price?.toLocaleString()}`}
            </p>
          )}
        </Link>
      </div>
    </div>

    <QuickViewModal key={`qv-${product.id}-${String(quickViewOpen)}`} product={product} isOpen={quickViewOpen} onClose={() => setQuickViewOpen(false)} />
    </>
  );
}
