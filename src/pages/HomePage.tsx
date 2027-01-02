import React, { useState } from 'react';
import {
  ChevronRight,
  Flame,
  TrendingUp,
  ShieldCheck,
  Truck,
  RotateCcw,
  Headphones,
  CheckCircle2,
  PackageOpen,
  Sparkles,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { ProductCard } from '../components/ProductCard';
import { DEFAULT_EVERGREEN_BANNER } from '../utils/marketplace';

interface HomePageProps {
  onNavigate: (view: string, data?: any) => void;
  onOpenAuthModal?: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate, onOpenAuthModal }) => {
  const {
    currentUser,
    currentSeller,
    categories,
    products,
    banners,
    reviews,
    isLoadingCatalog,
    catalogError,
    refreshCatalog,
    showToast,
  } = useMarketplace();
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSubscribed, setNewsletterSubscribed] = useState(false);

  const displayBanners = banners.length > 0 ? banners : [DEFAULT_EVERGREEN_BANNER];
  const activeBanner = displayBanners[activeBannerIndex] || DEFAULT_EVERGREEN_BANNER;

  const approvedProducts = products.filter((p) => p.approvalStatus === 'approved');
  const featuredProducts = approvedProducts.filter((p) => p.isFeatured);
  const trendingProducts = approvedProducts.filter((p) => p.isTrending);
  const latestProducts = [...approvedProducts]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 8);
  const discountProducts = approvedProducts.filter(
    (p) => p.discountPrice != null && p.discountPrice < p.price
  );

  const handleNewsletterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newsletterEmail.trim()) {
      setNewsletterSubscribed(true);
      showToast('Thank you for subscribing to HaatBazaar updates!');
      setNewsletterEmail('');
    }
  };

  const handleSellClick = () => {
    if (!currentUser) {
      if (onOpenAuthModal) {
        onOpenAuthModal();
      } else {
        onNavigate('seller-register');
      }
      return;
    }

    if (
      currentUser.role === 'seller' ||
      currentUser.role === 'admin' ||
      currentSeller?.status === 'approved'
    ) {
      onNavigate('seller-dashboard');
      return;
    }

    onNavigate('seller-register');
  };

  return (
    <div className="space-y-10 pb-16">
      {/* Evergreen Hero Banner */}
      <section className="relative overflow-hidden bg-emerald-950 text-white">
        <div className="container mx-auto px-4 py-10 md:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 bg-amber-400 text-stone-900 text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-sm">
                <ShieldCheck className="w-3.5 h-3.5" />
                {activeBanner.badge || 'VERIFIED MARKETPLACE'}
              </div>

              <h1 className="text-3xl sm:text-4xl md:text-5xl font-black font-serif leading-tight text-white">
                {activeBanner.title}
              </h1>

              <p className="text-emerald-100 text-sm sm:text-base max-w-xl font-normal leading-relaxed">
                {activeBanner.subtitle}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('search', {})}
                  className="bg-amber-400 hover:bg-amber-300 text-stone-950 font-extrabold px-6 py-3 rounded-xl transition-all shadow-md shadow-amber-400/20 flex items-center gap-2 text-sm"
                >
                  <span>Browse Marketplace</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleSellClick}
                  className="bg-emerald-900/80 hover:bg-emerald-900 border border-emerald-700 text-white font-semibold px-5 py-3 rounded-xl transition-colors text-sm"
                >
                  Sell on HaatBazaar
                </button>
              </div>

              {displayBanners.length > 1 && (
                <div className="flex items-center gap-2 pt-4">
                  {displayBanners.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setActiveBannerIndex(i)}
                      className={`h-2 rounded-full transition-all ${
                        i === activeBannerIndex ? 'w-8 bg-amber-400' : 'w-2 bg-emerald-800'
                      }`}
                      aria-label={`Slide ${i + 1}`}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 relative">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl border-2 border-emerald-800 aspect-4/3 bg-emerald-900">
                {activeBanner.imageUrl && (
                  <img
                    src={activeBanner.imageUrl}
                    alt={activeBanner.title}
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/80 via-transparent to-transparent flex items-end p-6">
                  <div className="text-xs text-emerald-100 font-medium">
                    Nationwide delivery across Kathmandu, Pokhara, Chitwan, Biratnagar, and all 7 provinces.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trust & Value Pillars */}
      <section className="container mx-auto px-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 md:p-6 bg-white rounded-2xl border border-stone-200 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-stone-900">Nationwide Delivery</h4>
              <p className="text-[11px] text-stone-500">All 7 Provinces of Nepal</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-stone-900">Secure Payments</h4>
              <p className="text-[11px] text-stone-500">eSewa, Khalti &amp; Bank Transfer</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-stone-900">7-Day Easy Returns</h4>
              <p className="text-[11px] text-stone-500">Hassle-free guarantee</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-stone-900">24/7 Nepali Support</h4>
              <p className="text-[11px] text-stone-500">Direct phone &amp; email help</p>
            </div>
          </div>
        </div>
      </section>

      {/* Categories Section */}
      {categories.length > 0 && (
        <section className="container mx-auto px-4">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl sm:text-2xl font-black font-serif text-stone-900 tracking-tight">
                Shop by Category
              </h2>
              <p className="text-xs text-stone-500">Explore verified sellers across Nepal</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('search', {})}
              className="text-xs font-bold text-emerald-800 hover:text-emerald-950 flex items-center gap-1"
            >
              <span>View All</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3 sm:gap-4">
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => onNavigate('category', { categorySlug: category.slug })}
                className="group bg-white rounded-xl border border-stone-200 hover:border-emerald-600 p-3 flex flex-col items-center text-center cursor-pointer hover:shadow-md transition-all"
              >
                <div className="w-16 h-16 rounded-full overflow-hidden mb-2 bg-stone-100 ring-2 ring-stone-100 group-hover:ring-emerald-700/30 transition-all flex items-center justify-center">
                  {category.imageUrl ? (
                    <img
                      src={category.imageUrl}
                      alt={category.name}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                    />
                  ) : (
                    <PackageOpen className="w-6 h-6 text-emerald-800" />
                  )}
                </div>
                <span className="text-xs font-bold text-stone-800 group-hover:text-emerald-800 line-clamp-1">
                  {category.name}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Catalog Error or Loading or Empty State */}
      {isLoadingCatalog ? (
        <section className="container mx-auto px-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center">
            <div className="w-8 h-8 border-4 border-emerald-800 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-xs font-medium text-stone-500">Loading products...</p>
          </div>
        </section>
      ) : catalogError ? (
        <section className="container mx-auto px-4">
          <div className="bg-rose-50 rounded-2xl border border-rose-200 p-8 text-center space-y-3">
            <h2 className="text-base font-bold text-rose-900">Unable to load catalog</h2>
            <p className="text-xs text-rose-700">{catalogError}</p>
            <button
              type="button"
              onClick={() => {
                void refreshCatalog();
              }}
              className="bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs px-4 py-2 rounded-lg transition-colors"
            >
              Retry
            </button>
          </div>
        </section>
      ) : approvedProducts.length === 0 ? (
        <section className="container mx-auto px-4">
          <div
            data-testid="empty-catalog-state"
            className="bg-white rounded-2xl border border-stone-200 p-12 md:p-16 text-center space-y-4 shadow-xs"
          >
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-800 flex items-center justify-center mx-auto">
              <PackageOpen className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-black font-serif text-stone-900">No products yet</h2>
            <p className="text-xs sm:text-sm text-stone-500 max-w-md mx-auto leading-relaxed">
              Our marketplace catalog is currently empty. Approved products from verified sellers will appear here as soon as they are published.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('seller-register')}
                className="bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition-colors"
              >
                Become a Seller
              </button>
              <button
                type="button"
                onClick={() => onNavigate('search', {})}
                className="bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs px-5 py-2.5 rounded-xl transition-colors"
              >
                Browse Catalog
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          {featuredProducts.length > 0 && (
            <section className="container mx-auto px-4">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                  </div>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-black font-serif text-stone-900 tracking-tight">
                      Featured Products
                    </h2>
                    <p className="text-xs text-stone-500">Hand-picked listings from verified sellers</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('search', {})}
                  className="text-xs font-bold text-emerald-800 hover:underline flex items-center gap-1"
                >
                  <span>See more</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                {featuredProducts.slice(0, 4).map((product) => (
                  <ProductCard key={product.id} product={product} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}

          {discountProducts.length > 0 && (
            <section className="container mx-auto px-4">
              <div className="bg-gradient-to-r from-emerald-900 to-teal-950 rounded-2xl p-6 text-white mb-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-xs bg-rose-600 font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider text-white">
                      ACTIVE DISCOUNTS
                    </span>
                    <h3 className="text-2xl font-black font-serif mt-1">Discounted Products</h3>
                    <p className="text-xs text-emerald-200">Current price drops from verified sellers</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('search', {})}
                    className="bg-white hover:bg-emerald-50 text-emerald-950 font-bold px-4 py-2 rounded-xl text-xs transition-colors"
                  >
                    Browse All Deals
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                {discountProducts.slice(0, 4).map((product) => (
                  <ProductCard key={product.id} product={product} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}

          {trendingProducts.length > 0 && (
            <section className="container mx-auto px-4">
              <div className="flex items-center gap-2 mb-6">
                <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-800 flex items-center justify-center font-bold">
                  <Flame className="w-4 h-4 text-rose-600" />
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-black font-serif text-stone-900 tracking-tight">
                    Trending Now
                  </h2>
                  <p className="text-xs text-stone-500">Popular items across Nepal</p>
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                {trendingProducts.slice(0, 4).map((product) => (
                  <ProductCard key={product.id} product={product} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}

          <section className="container mx-auto px-4">
            <div className="flex items-center gap-2 mb-6">
              <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-800 flex items-center justify-center font-bold">
                <TrendingUp className="w-4 h-4 text-teal-700" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-black font-serif text-stone-900 tracking-tight">
                  Latest Arrivals
                </h2>
                <p className="text-xs text-stone-500">Recently listed products from our sellers</p>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
              {latestProducts.slice(0, 4).map((product) => (
                <ProductCard key={product.id} product={product} onNavigate={onNavigate} />
              ))}
            </div>
          </section>
        </>
      )}

      {/* Real Published Reviews Only */}
      {reviews.length > 0 && (
        <section className="container mx-auto px-4">
          <div className="text-center max-w-xl mx-auto mb-8">
            <h2 className="text-2xl font-black font-serif text-stone-900 tracking-tight">
              Customer Reviews
            </h2>
            <p className="text-xs text-stone-500 mt-1">Feedback submitted by shoppers across Nepal</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {reviews.slice(0, 3).map((rev) => (
              <div key={rev.id} className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs space-y-3">
                <div className="flex items-center gap-1 text-amber-500">
                  {'★'.repeat(rev.rating)}
                  {'☆'.repeat(5 - rev.rating)}
                </div>
                <p className="text-xs text-stone-700 leading-relaxed">{rev.comment}</p>
                <div className="flex items-center gap-3 pt-2 border-t border-stone-100">
                  <div className="w-8 h-8 rounded-full bg-emerald-800 text-white font-bold flex items-center justify-center text-xs">
                    {rev.userName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-stone-900">{rev.userName}</h5>
                    <p className="text-[10px] text-stone-400">
                      {rev.verifiedPurchase ? 'Verified Buyer' : 'Customer'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Newsletter Subscription */}
      <section className="container mx-auto px-4">
        <div className="bg-emerald-900 rounded-2xl p-8 text-center text-white relative overflow-hidden">
          <div className="max-w-xl mx-auto space-y-3 relative z-10">
            <span className="text-xs font-bold bg-amber-400 text-stone-900 px-3 py-1 rounded-full uppercase tracking-wider">
              HAATBAZAAR UPDATES
            </span>
            <h3 className="text-2xl sm:text-3xl font-black font-serif">
              Stay Updated on New Arrivals &amp; Offers
            </h3>
            <p className="text-xs text-emerald-100 max-w-md mx-auto">
              Subscribe to receive product launches, marketplace updates, and exclusive coupons.
            </p>

            {newsletterSubscribed ? (
              <div className="bg-emerald-950/80 border border-emerald-700 text-emerald-200 text-xs font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Thank you for subscribing to HaatBazaar updates.</span>
              </div>
            ) : (
              <form onSubmit={handleNewsletterSubmit} className="flex flex-col sm:flex-row gap-2 max-w-md mx-auto pt-2">
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Enter your email address"
                  aria-label="Email address for newsletter"
                  className="bg-white text-stone-900 text-xs px-4 py-3 rounded-xl flex-1 outline-hidden"
                />
                <button
                  type="submit"
                  className="bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold text-xs px-6 py-3 rounded-xl transition-colors shrink-0"
                >
                  Subscribe
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
