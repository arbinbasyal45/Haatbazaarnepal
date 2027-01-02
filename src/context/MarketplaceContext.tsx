/**
 * Global Marketplace Context (Production — Supabase Auth + Postgres)
 * Zero mock/demo products, users, sellers, or placeholder cart items.
 * All catalog, user profiles, roles, carts, wishlists, and orders come strictly from Supabase.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Address,
  CartItem,
  Coupon,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Product,
  ProductCategory,
  ProductReview,
  PromotionalBanner,
  SellerProfile,
  UserProfile,
  WebsiteSettings,
} from '../types';
import { isSupabaseConfigured, requireSupabase, supabase } from '../lib/supabase';
import {
  buildAuthCallbackUrl,
  formatOAuthErrorMessage,
  isGoogleAuthEnabled,
  LAST_SIGNUP_EMAIL_KEY,
} from '../lib/authHelpers';
import {
  buildUserFromSession,
  calculateCartTotals,
  clampQuantityToStock,
  DEFAULT_SETTINGS,
  extractMissingColumnName,
  getAuthDisplayName,
  getRemainingStock,
  getStockLimitMessage,
  isMissingTableError,
  mapAddressRow,
  mapBannerRow,
  mapCategoryRow,
  mapCouponRow,
  mapOrderRow,
  mapProductRow,
  mapProfileRow,
  mapReviewRow,
  mapSellerRow,
  mapSettingsRow,
  slugify,
  SupabaseAuthUserLike,
} from '../utils/marketplace';
import {
  buildOrderItemRows,
  buildOrderItemsWithCommission,
  buildSellerSubOrders,
  getOrderSellerSubOrders,
  PLATFORM_COMMISSION_RATE,
} from '../utils/commission';

interface AuthResult {
  success: boolean;
  error?: string;
  needsEmailConfirmation?: boolean;
}

interface MarketplaceContextType {
  // Supabase Status
  isConfigured: boolean;
  isLoadingCatalog: boolean;
  isAuthReady: boolean;
  catalogError: string | null;
  refreshCatalog: () => Promise<void>;

  // Auth & RBAC
  currentUser: UserProfile | null;
  users: UserProfile[];
  sellers: SellerProfile[];
  currentSeller: SellerProfile | null;
  login: (email: string, password: string) => Promise<AuthResult>;
  register: (
    name: string,
    email: string,
    password: string,
    nextPath?: string
  ) => Promise<AuthResult>;
  resendConfirmationEmail: (email: string, nextPath?: string) => Promise<AuthResult>;
  signInWithGoogle: () => Promise<AuthResult>;
  resetPassword: (email: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  updateUserProfile: (
    profile: Partial<UserProfile>
  ) => Promise<{ success: boolean; error?: string }>;
  saveAddress: (address: Omit<Address, 'id'>) => Promise<Address | null>;
  deleteAddress: (id: string) => Promise<void>;

  // Seller specific
  registerSeller: (
    data: Omit<
      SellerProfile,
      'id' | 'userId' | 'status' | 'rating' | 'ratingCount' | 'totalSales' | 'revenue' | 'createdAt'
    >
  ) => Promise<SellerProfile>;
  updateSellerProfile: (sellerId: string, data: Partial<SellerProfile>) => Promise<void>;

  // Categories & Banners
  categories: ProductCategory[];
  banners: PromotionalBanner[];
  addCategory: (cat: Omit<ProductCategory, 'id'>) => Promise<void>;
  updateCategory: (id: string, cat: Partial<ProductCategory>) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  addBanner: (banner: Omit<PromotionalBanner, 'id'>) => Promise<void>;
  updateBanner: (id: string, banner: Partial<PromotionalBanner>) => Promise<void>;
  deleteBanner: (id: string) => Promise<void>;

  // Products
  products: Product[];
  addProduct: (
    productData: Omit<
      Product,
      'id' | 'createdAt' | 'updatedAt' | 'rating' | 'reviewCount' | 'viewsCount' | 'salesCount'
    >
  ) => Promise<Product>;
  updateProduct: (id: string, productData: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  approveProduct: (id: string, approved: boolean) => Promise<void>;

  // Cart & Wishlist
  cart: CartItem[];
  addToCart: (product: Product, quantity?: number) => Promise<boolean>;
  updateCartQuantity: (productId: string, quantity: number) => Promise<void>;
  removeFromCart: (productId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  wishlist: string[];
  toggleWishlist: (productId: string) => Promise<void>;

  // Checkout & Coupons
  coupons: Coupon[];
  activeCoupon: Coupon | null;
  applyCoupon: (code: string) => { success: boolean; message: string; discount?: number };
  removeCoupon: () => void;
  cartSubtotal: number;
  deliveryFee: number;
  discountTotal: number;
  cartGrandTotal: number;
  createOrder: (data: {
    shippingAddress: Address;
    paymentMethod: PaymentMethod;
    customerNotes?: string;
    clearCartAfterCreate?: boolean;
    paymentStatus?: PaymentStatus;
    orderStatus?: OrderStatus;
    paymentDetails?: Order['paymentDetails'];
  }) => Promise<Order>;
  saveOrderPaymentDetails: (
    orderId: string,
    details: Record<string, any>
  ) => Promise<Order | null>;
  confirmEsewaPayment: (data: {
    orderId: string;
    transactionUuid: string;
    transactionCode: string;
    totalAmount: string;
  }) => Promise<Order | null>;
  confirmKhaltiPayment: (data: {
    orderId: string;
    pidx: string;
    transactionId?: string | null;
    totalAmountPaisa?: number;
  }) => Promise<Order | null>;
  verifyBankTransferPayment: (orderId: string) => Promise<Order | null>;

  // Orders
  orders: Order[];
  updateOrderStatus: (
    orderId: string,
    status: OrderStatus,
    note?: string,
    courierTrackingId?: string
  ) => Promise<void>;
  updateSellerSubOrderStatus: (
    orderId: string,
    sellerId: string,
    status: OrderStatus,
    courierTrackingId?: string,
    note?: string
  ) => Promise<void>;
  settleSellerPayout: (data: {
    sellerId: string;
    targets: { orderId: string; subOrderId: string }[];
    method: 'bank_transfer' | 'esewa';
    reference: string;
    note?: string;
  }) => Promise<boolean>;
  updatePaymentStatus: (
    orderId: string,
    status: PaymentStatus,
    details?: Record<string, any>
  ) => Promise<void>;

  // Reviews
  reviews: ProductReview[];
  addReview: (review: Omit<ProductReview, 'id' | 'createdAt' | 'status'>) => Promise<void>;
  replyReview: (reviewId: string, reply: string) => Promise<void>;

  // Admin Controls & Settings
  settings: WebsiteSettings;
  updateSettings: (settings: Partial<WebsiteSettings>) => Promise<void>;
  approveSeller: (sellerId: string, approved: boolean) => Promise<void>;
  suspendUser: (userId: string, suspend: boolean) => Promise<void>;

  // Global Notification / Toast helper
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const MarketplaceContext = createContext<MarketplaceContextType | undefined>(undefined);

export const MarketplaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [sellers, setSellers] = useState<SellerProfile[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [activeCoupon, setActiveCoupon] = useState<Coupon | null>(null);
  const [banners, setBanners] = useState<PromotionalBanner[]>([]);
  const [settings, setSettings] = useState<WebsiteSettings>(DEFAULT_SETTINGS);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(isSupabaseConfigured);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(!isSupabaseConfigured);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const activeAuthUserIdRef = useRef<string | null>(null);
  const catalogSchemaMissingRef = useRef<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3800);
  }, []);

  // Load public catalog strictly from Supabase
  const refreshCatalog = useCallback(async () => {
    if (!supabase) {
      setProducts([]);
      setCategories([]);
      setBanners([]);
      setSellers([]);
      setReviews([]);
      setIsLoadingCatalog(false);
      return;
    }

    setIsLoadingCatalog(true);
    setCatalogError(null);
    try {
      const [catRes, prodRes, banRes, revRes, selRes, setRes] = await Promise.all([
        supabase.from('categories').select('*').order('display_order', { ascending: true }),
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        supabase.from('banners').select('*').eq('active', true).order('display_order', { ascending: true }),
        supabase.from('reviews').select('*').eq('status', 'published').order('created_at', { ascending: false }),
        supabase.from('sellers').select('*').order('created_at', { ascending: false }),
        supabase.from('website_settings').select('*').eq('id', 1).maybeSingle(),
      ]);

      if (isMissingTableError(catRes.error) || isMissingTableError(prodRes.error)) {
        // Database schema hasn't been applied in Supabase yet; show clean empty state instead of erroring
        catalogSchemaMissingRef.current = true;
        setCategories([]);
        setProducts([]);
        setBanners([]);
        setReviews([]);
        setSellers([]);
        setCatalogError(null);
        return;
      }

      if (catRes.error) throw catRes.error;
      if (prodRes.error) throw prodRes.error;

      catalogSchemaMissingRef.current = false;
      setCategories((catRes.data || []).map(mapCategoryRow));
      setProducts((prodRes.data || []).map(mapProductRow));
      if (!banRes.error) setBanners((banRes.data || []).map(mapBannerRow));
      if (!revRes.error) setReviews((revRes.data || []).map(mapReviewRow));
      if (!selRes.error) setSellers((selRes.data || []).map(mapSellerRow));
      if (!setRes.error && setRes.data) setSettings(mapSettingsRow(setRes.data));
    } catch (err: any) {
      if (isMissingTableError(err)) {
        catalogSchemaMissingRef.current = true;
        setCategories([]);
        setProducts([]);
        setBanners([]);
        setReviews([]);
        setSellers([]);
        setCatalogError(null);
        return;
      }
      console.error('Failed to load catalog from Supabase:', err);
      setCatalogError('Unable to load marketplace data right now.');
    } finally {
      setIsLoadingCatalog(false);
    }
  }, []);

  // Load authenticated user's profile, role, addresses, cart, wishlist, orders, and admin lists
  // Never clears currentUser if profiles query fails or returns no row.
  const loadUserContext = useCallback(
    async (authUser: SupabaseAuthUserLike) => {
      if (!supabase) return;
      const authUserId = authUser.id;
      const fallbackUser = buildUserFromSession(authUser);

      try {
        const [profileRes, addressRes, cartRes, wishRes, orderRes, couponRes] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', authUserId).maybeSingle(),
          supabase.from('addresses').select('*').eq('user_id', authUserId).order('created_at', { ascending: false }),
          supabase.from('cart_items').select('product_id, quantity, products (*)').eq('user_id', authUserId),
          supabase.from('wishlists').select('product_id').eq('user_id', authUserId),
          supabase.from('orders').select('*').order('created_at', { ascending: false }),
          supabase.from('coupons').select('*').order('created_at', { ascending: false }),
        ]);

        if (activeAuthUserIdRef.current !== authUserId) return;

        const addresses = !addressRes.error ? (addressRes.data || []).map(mapAddressRow) : [];

        if (!profileRes.error && profileRes.data) {
          const mappedProfile = mapProfileRow(profileRes.data, addresses);
          const mergedUser: UserProfile = {
            ...fallbackUser,
            ...mappedProfile,
            fullName: mappedProfile.fullName || fallbackUser.fullName,
            email: mappedProfile.email || fallbackUser.email,
            avatarUrl: mappedProfile.avatarUrl || fallbackUser.avatarUrl,
            emailVerified: mappedProfile.emailVerified || Boolean(authUser.email_confirmed_at),
            savedAddresses: addresses,
          };
          setCurrentUser(mergedUser);

          // Best-effort sync email_verified = true when Supabase Auth confirms the user's email
          if (authUser.email_confirmed_at && !mappedProfile.emailVerified) {
            void supabase
              .from('profiles')
              .update({ email_verified: true })
              .eq('id', authUserId);
          }

          // Admin-only collections
          if (mergedUser.role === 'admin') {
            const [allProfilesRes, allSellersRes, allBannersRes] = await Promise.all([
              supabase.from('profiles').select('*').order('created_at', { ascending: false }),
              supabase.from('sellers').select('*').order('created_at', { ascending: false }),
              supabase.from('banners').select('*').order('display_order', { ascending: true }),
            ]);
            if (activeAuthUserIdRef.current !== authUserId) return;
            if (!allProfilesRes.error) {
              setUsers((allProfilesRes.data || []).map((r) => mapProfileRow(r)));
            }
            if (!allSellersRes.error) {
              setSellers((allSellersRes.data || []).map(mapSellerRow));
            }
            if (!allBannersRes.error) {
              setBanners((allBannersRes.data || []).map(mapBannerRow));
            }
          } else {
            setUsers([]);
          }
        } else {
          // Keep authenticated session user visible with metadata fallback name
          setCurrentUser((prev) =>
            prev && prev.id === authUserId
              ? {
                  ...prev,
                  fullName: prev.fullName || getAuthDisplayName(authUser),
                  savedAddresses: addresses.length > 0 ? addresses : prev.savedAddresses,
                }
              : buildUserFromSession(authUser, addresses)
          );
          setUsers([]);
        }

        if (!cartRes.error && cartRes.data) {
          const mappedCart: CartItem[] = [];
          for (const row of cartRes.data as any[]) {
            if (row.products) {
              const prod = mapProductRow(row.products);
              mappedCart.push({
                productId: prod.id,
                product: prod,
                quantity: Number(row.quantity || 1),
                selectedPrice: prod.discountPrice ?? prod.price,
              });
            }
          }
          setCart(mappedCart);
        }

        if (!wishRes.error && wishRes.data) {
          setWishlist(wishRes.data.map((w: any) => String(w.product_id)));
        }

        if (!orderRes.error && orderRes.data) {
          setOrders(orderRes.data.map(mapOrderRow));
        }

        if (!couponRes.error && couponRes.data) {
          setCoupons(couponRes.data.map(mapCouponRow));
        }

        // Refresh products/sellers so RLS-scoped seller/admin views see pending items
        if (!catalogSchemaMissingRef.current) {
          await refreshCatalog();
        }
      } catch (err) {
        console.error('Failed to enrich user context from Supabase:', err);
        if (activeAuthUserIdRef.current !== authUserId) return;
        setCurrentUser((prev) => (prev && prev.id === authUserId ? prev : fallbackUser));
      }
    },
    [refreshCatalog]
  );

  // Initial load & auth subscription
  useEffect(() => {
    refreshCatalog();

    if (!supabase) {
      setIsAuthReady(true);
      return;
    }

    let active = true;
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!active) return;
        if (session?.user) {
          // Immediately populate React user state from Supabase session
          activeAuthUserIdRef.current = session.user.id;
          setCurrentUser((prev) =>
            prev && prev.id === session.user.id ? prev : buildUserFromSession(session.user)
          );
          setIsAuthReady(true);
          void loadUserContext(session.user);
        } else {
          activeAuthUserIdRef.current = null;
          setCurrentUser(null);
          setIsAuthReady(true);
        }
      })
      .catch((err) => {
        console.error('Failed to retrieve Supabase session:', err);
        if (active) setIsAuthReady(true);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        // Immediately reflect signed-in session without blocking on profiles query
        activeAuthUserIdRef.current = session.user.id;
        setCurrentUser((prev) =>
          prev && prev.id === session.user.id
            ? {
                ...prev,
                email: session.user.email || prev.email,
                fullName: prev.fullName || getAuthDisplayName(session.user),
                emailVerified: Boolean(session.user.email_confirmed_at) || prev.emailVerified,
              }
            : buildUserFromSession(session.user)
        );
        setIsAuthReady(true);
        void loadUserContext(session.user);
      } else {
        activeAuthUserIdRef.current = null;
        setCurrentUser(null);
        setUsers([]);
        setOrders([]);
        setCart([]);
        setWishlist([]);
        setCoupons([]);
        setActiveCoupon(null);
        setIsAuthReady(true);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadUserContext, refreshCatalog]);

  // Attach sellerId to currentUser if matching seller row exists
  const currentSeller = useMemo(
    () => (currentUser ? sellers.find((s) => s.userId === currentUser.id) || null : null),
    [currentUser, sellers]
  );

  const hydratedUser = useMemo(() => {
    if (!currentUser) return null;
    if (currentSeller && !currentUser.sellerId) {
      return { ...currentUser, sellerId: currentSeller.id };
    }
    return currentUser;
  }, [currentUser, currentSeller]);

  // Auth Methods (strictly Supabase Auth)
  const login = async (email: string, password: string): Promise<AuthResult> => {
    if (!supabase) {
      return {
        success: false,
        error: 'Supabase is not configured. Please add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
      };
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      return { success: false, error: error.message };
    }
    if (data.user) {
      activeAuthUserIdRef.current = data.user.id;
      setCurrentUser((prev) =>
        prev && prev.id === data.user!.id ? prev : buildUserFromSession(data.user!)
      );
      setIsAuthReady(true);
      void loadUserContext(data.user);
    }
    showToast('Signed in successfully.');
    return { success: true };
  };

  const register = async (
    name: string,
    email: string,
    password: string,
    nextPath?: string
  ): Promise<AuthResult> => {
    if (!supabase) {
      return {
        success: false,
        error: 'Supabase is not configured. Please add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
      };
    }
    const cleanEmail = email.trim();
    const emailRedirectTo = buildAuthCallbackUrl(window.location.origin, nextPath);
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo,
        data: {
          full_name: name.trim(),
        },
      },
    });
    if (error) {
      return { success: false, error: error.message };
    }
    try {
      window.localStorage.setItem(LAST_SIGNUP_EMAIL_KEY, cleanEmail);
    } catch {
      // Ignore storage errors in restricted contexts
    }
    if (data.session && data.user) {
      activeAuthUserIdRef.current = data.user.id;
      setCurrentUser((prev) =>
        prev && prev.id === data.user!.id ? prev : buildUserFromSession(data.user!)
      );
      setIsAuthReady(true);
      void loadUserContext(data.user);
      showToast(`Welcome to HaatBazaar, ${name.trim()}!`);
      return { success: true };
    }
    return { success: true, needsEmailConfirmation: true };
  };

  const resendConfirmationEmail = async (
    email: string,
    nextPath?: string
  ): Promise<AuthResult> => {
    if (!supabase) {
      return {
        success: false,
        error: 'Supabase is not configured. Please add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
      };
    }
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      return { success: false, error: 'Please enter your email address first.' };
    }
    const emailRedirectTo = buildAuthCallbackUrl(window.location.origin, nextPath);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: cleanEmail,
        options: {
          emailRedirectTo,
        },
      });
      if (error) {
        return { success: false, error: error.message };
      }
      try {
        window.localStorage.setItem(LAST_SIGNUP_EMAIL_KEY, cleanEmail);
      } catch {
        // Ignore storage errors
      }
      showToast('Confirmation email sent. Please check your inbox.');
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Unable to resend confirmation email.',
      };
    }
  };

  const signInWithGoogle = async (): Promise<AuthResult> => {
    if (!isGoogleAuthEnabled(import.meta.env.VITE_ENABLE_GOOGLE_AUTH)) {
      return {
        success: false,
        error: 'Google Sign-In is temporarily unavailable. Please sign in with your email and password.',
      };
    }
    if (!supabase) {
      return {
        success: false,
        error: 'Supabase is not configured. Please add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
      };
    }
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) {
        return { success: false, error: formatOAuthErrorMessage(error.message) };
      }
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: formatOAuthErrorMessage(err?.message || 'Unable to start Google sign-in.'),
      };
    }
  };

  const resetPassword = async (email: string): Promise<AuthResult> => {
    if (!supabase) {
      return {
        success: false,
        error: 'Supabase is not configured. Please add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
      };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin,
    });
    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true };
  };

  const logout = async () => {
    activeAuthUserIdRef.current = null;
    if (supabase) {
      await supabase.auth.signOut();
    }
    setCurrentUser(null);
    setUsers([]);
    setOrders([]);
    setCart([]);
    setWishlist([]);
    setCoupons([]);
    setActiveCoupon(null);
    showToast('Signed out successfully.');
  };

  const updateUserProfile = async (
    profile: Partial<UserProfile>
  ): Promise<{ success: boolean; error?: string }> => {
    if (!currentUser) {
      return { success: false, error: 'You must be signed in to update your profile.' };
    }
    try {
      const sb = requireSupabase();
      const nextAvatarUrl =
        profile.avatarUrl !== undefined
          ? profile.avatarUrl.trim() || null
          : currentUser.avatarUrl ?? null;

      const { data, error } = await sb
        .from('profiles')
        .update({
          full_name: profile.fullName ?? currentUser.fullName,
          phone: profile.phone ?? currentUser.phone ?? null,
          avatar_url: nextAvatarUrl,
        })
        .eq('id', currentUser.id)
        .select('*')
        .single();

      if (error) {
        showToast(error.message);
        return { success: false, error: error.message };
      }
      if (data) {
        const updated = mapProfileRow(data, currentUser.savedAddresses);
        setCurrentUser(updated);
        setUsers((prev) => prev.map((u) => (u.id === currentUser.id ? updated : u)));
        showToast('Profile updated successfully.');
        return { success: true };
      }
      return { success: false, error: 'Unable to update profile.' };
    } catch (err: any) {
      const message = err?.message || 'Unable to update profile.';
      showToast(message);
      return { success: false, error: message };
    }
  };

  const saveAddress = async (addressData: Omit<Address, 'id'>): Promise<Address | null> => {
    if (!currentUser) return null;
    const sb = requireSupabase();
    if (addressData.isDefault) {
      await sb.from('addresses').update({ is_default: false }).eq('user_id', currentUser.id);
    }
    const { data, error } = await sb
      .from('addresses')
      .insert({
        user_id: currentUser.id,
        full_name: addressData.fullName,
        phone: addressData.phone,
        street: addressData.street,
        city: addressData.city,
        province: addressData.province,
        postal_code: addressData.postalCode || null,
        is_default: Boolean(addressData.isDefault),
      })
      .select('*')
      .single();

    if (error || !data) {
      showToast(error?.message || 'Unable to save address.');
      return null;
    }
    const saved = mapAddressRow(data);
    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            savedAddresses: [
              saved,
              ...prev.savedAddresses.map((a) => (saved.isDefault ? { ...a, isDefault: false } : a)),
            ],
          }
        : prev
    );
    showToast('Delivery address saved.');
    return saved;
  };

  const deleteAddress = async (id: string) => {
    if (!currentUser) return;
    const sb = requireSupabase();
    const { error } = await sb.from('addresses').delete().eq('id', id).eq('user_id', currentUser.id);
    if (error) {
      showToast(error.message);
      return;
    }
    setCurrentUser((prev) =>
      prev ? { ...prev, savedAddresses: prev.savedAddresses.filter((a) => a.id !== id) } : prev
    );
    showToast('Address removed.');
  };

  // Seller Registration (always submits as pending for admin approval)
  const registerSeller = async (
    data: Omit<
      SellerProfile,
      'id' | 'userId' | 'status' | 'rating' | 'ratingCount' | 'totalSales' | 'revenue' | 'createdAt'
    >
  ): Promise<SellerProfile> => {
    if (!currentUser) throw new Error('Please sign in to submit a seller application.');
    const sb = requireSupabase();
    const { data: row, error } = await sb
      .from('sellers')
      .insert({
        user_id: currentUser.id,
        store_name: data.storeName,
        store_slug: data.storeSlug || slugify(data.storeName),
        description: data.description,
        phone: data.phone,
        email: data.email || currentUser.email,
        pan_number: data.panNumber,
        business_registration_number: data.businessRegistrationNumber || null,
        location_city: data.locationCity,
        location_province: data.locationProvince,
        bank_details: data.bankDetails,
        status: 'pending',
        commission_rate: data.commissionRate || 10,
      })
      .select('*')
      .single();

    if (error || !row) {
      throw new Error(error?.message || 'Unable to submit seller application.');
    }
    const created = mapSellerRow(row);
    setSellers((prev) => [created, ...prev]);
    showToast('Seller application submitted and pending admin approval.');
    return created;
  };

  const updateSellerProfile = async (sellerId: string, data: Partial<SellerProfile>) => {
    const sb = requireSupabase();
    const { data: row, error } = await sb
      .from('sellers')
      .update({
        store_name: data.storeName,
        description: data.description,
        phone: data.phone,
        location_city: data.locationCity,
        location_province: data.locationProvince,
        bank_details: data.bankDetails,
      })
      .eq('id', sellerId)
      .select('*')
      .single();
    if (error) {
      showToast(error.message);
      return;
    }
    if (row) {
      const mapped = mapSellerRow(row);
      setSellers((prev) => prev.map((s) => (s.id === sellerId ? mapped : s)));
      showToast('Store settings updated.');
    }
  };

  // Categories
  const addCategory = async (cat: Omit<ProductCategory, 'id'>) => {
    const sb = requireSupabase();
    const { data: row, error } = await sb
      .from('categories')
      .insert({
        name: cat.name,
        slug: cat.slug || slugify(cat.name),
        description: cat.description || null,
        icon_name: cat.iconName || 'Boxes',
        image_url: cat.imageUrl || null,
        display_order: cat.displayOrder || categories.length + 1,
        featured: Boolean(cat.featured),
      })
      .select('*')
      .single();
    if (error || !row) {
      showToast(error?.message || 'Unable to add category.');
      return;
    }
    setCategories((prev) => [...prev, mapCategoryRow(row)]);
    showToast(`Category "${cat.name}" added.`);
  };

  const updateCategory = async (id: string, cat: Partial<ProductCategory>) => {
    const sb = requireSupabase();
    const { data: row, error } = await sb
      .from('categories')
      .update({
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        image_url: cat.imageUrl,
        display_order: cat.displayOrder,
        featured: cat.featured,
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error || !row) {
      showToast(error?.message || 'Unable to update category.');
      return;
    }
    setCategories((prev) => prev.map((c) => (c.id === id ? mapCategoryRow(row) : c)));
    showToast('Category updated.');
  };

  const deleteCategory = async (id: string) => {
    const sb = requireSupabase();
    const { error } = await sb.from('categories').delete().eq('id', id);
    if (error) {
      showToast(error.message);
      return;
    }
    setCategories((prev) => prev.filter((c) => c.id !== id));
    showToast('Category deleted.');
  };

  // Banners
  const addBanner = async (banner: Omit<PromotionalBanner, 'id'>) => {
    const sb = requireSupabase();
    const { data: row, error } = await sb
      .from('banners')
      .insert({
        title: banner.title,
        subtitle: banner.subtitle || null,
        image_url: banner.imageUrl,
        target_link: banner.targetLink || '/search',
        category_slug: banner.categorySlug || null,
        badge: banner.badge || null,
        background_color_hex: banner.backgroundColorHex || '#064e3b',
        active: banner.active,
        display_order: banner.displayOrder || banners.length + 1,
      })
      .select('*')
      .single();
    if (error || !row) {
      showToast(error?.message || 'Unable to add banner.');
      return;
    }
    setBanners((prev) => [...prev, mapBannerRow(row)]);
    showToast('Hero banner created.');
  };

  const updateBanner = async (id: string, banner: Partial<PromotionalBanner>) => {
    const sb = requireSupabase();
    const { data: row, error } = await sb
      .from('banners')
      .update({
        title: banner.title,
        subtitle: banner.subtitle,
        image_url: banner.imageUrl,
        badge: banner.badge,
        active: banner.active,
        display_order: banner.displayOrder,
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error || !row) {
      showToast(error?.message || 'Unable to update banner.');
      return;
    }
    setBanners((prev) => prev.map((b) => (b.id === id ? mapBannerRow(row) : b)));
    showToast('Banner updated.');
  };

  const deleteBanner = async (id: string) => {
    const sb = requireSupabase();
    const { error } = await sb.from('banners').delete().eq('id', id);
    if (error) {
      showToast(error.message);
      return;
    }
    setBanners((prev) => prev.filter((b) => b.id !== id));
    showToast('Banner removed.');
  };

  // Products (Pure Multi-Vendor: only approved sellers may create listings; strict seller_id ownership)
  const addProduct = async (
    productData: Omit<
      Product,
      'id' | 'createdAt' | 'updatedAt' | 'rating' | 'reviewCount' | 'viewsCount' | 'salesCount'
    >
  ): Promise<Product> => {
    if (!currentUser) {
      throw new Error('Please sign in and complete approved seller onboarding to list products.');
    }
    if (!currentSeller || currentSeller.status !== 'approved') {
      throw new Error(
        'Only approved sellers can list products on HaatBazaar. Complete seller onboarding and wait for approval.'
      );
    }
    const sb = requireSupabase();
    const { data: row, error } = await sb
      .from('products')
      .insert({
        seller_id: currentSeller.id,
        seller_store_name: currentSeller.storeName,
        title: productData.title,
        slug: productData.slug || slugify(productData.title),
        description: productData.description,
        category_id: productData.categoryId || null,
        category_name: productData.categoryName,
        brand: productData.brand,
        price: productData.price,
        discount_price: productData.discountPrice ?? null,
        images: productData.images,
        stock: productData.stock,
        condition: productData.condition,
        specifications: productData.specifications,
        location_city: productData.locationCity,
        location_province: productData.locationProvince,
        is_available: productData.isAvailable,
        approval_status: 'pending',
      })
      .select('*')
      .single();

    if (error || !row) {
      throw new Error(error?.message || 'Unable to add product.');
    }
    const created = mapProductRow(row);
    setProducts((prev) => [created, ...prev]);
    showToast(`Product "${created.title}" submitted for admin approval.`);
    return created;
  };

  const updateProduct = async (id: string, productData: Partial<Product>) => {
    const existing = products.find((p) => p.id === id);
    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin && (!currentSeller || currentSeller.status !== 'approved' || existing?.sellerId !== currentSeller.id)) {
      showToast('You can only edit products owned by your approved seller store.');
      return;
    }

    const sb = requireSupabase();
    const { data: row, error } = await sb
      .from('products')
      .update({
        title: productData.title,
        description: productData.description,
        brand: productData.brand,
        category_id: productData.categoryId || undefined,
        category_name: productData.categoryName,
        price: productData.price,
        discount_price: productData.discountPrice ?? null,
        images: productData.images,
        stock: productData.stock,
        condition: productData.condition,
        location_city: productData.locationCity,
        is_available: productData.isAvailable,
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error || !row) {
      showToast(error?.message || 'Unable to update product.');
      return;
    }
    setProducts((prev) => prev.map((p) => (p.id === id ? mapProductRow(row) : p)));
    showToast('Product updated.');
  };

  const deleteProduct = async (id: string) => {
    const existing = products.find((p) => p.id === id);
    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin && (!currentSeller || currentSeller.status !== 'approved' || existing?.sellerId !== currentSeller.id)) {
      showToast('You can only delete products owned by your approved seller store.');
      return;
    }

    const sb = requireSupabase();
    const { error } = await sb.from('products').delete().eq('id', id);
    if (error) {
      showToast(error.message);
      return;
    }
    setProducts((prev) => prev.filter((p) => p.id !== id));
    showToast('Product deleted.');
  };

  const approveProduct = async (id: string, approved: boolean) => {
    const sb = requireSupabase();
    const { data: row, error } = await sb
      .from('products')
      .update({ approval_status: approved ? 'approved' : 'rejected' })
      .eq('id', id)
      .select('*')
      .single();
    if (error || !row) {
      showToast(error?.message || 'Unable to update product status.');
      return;
    }
    setProducts((prev) => prev.map((p) => (p.id === id ? mapProductRow(row) : p)));
    showToast(`Product ${approved ? 'approved' : 'rejected'}.`);
  };

  // Cart
  const addToCart = async (product: Product, quantity = 1): Promise<boolean> => {
    const liveProduct = products.find((p) => p.id === product.id) ?? product;
    const stock = Math.max(0, liveProduct.stock);
    const priceToCharge = liveProduct.discountPrice ?? liveProduct.price;
    const existing = cart.find((item) => item.productId === product.id);
    const existingQty = existing?.quantity || 0;
    const remaining = getRemainingStock(stock, existingQty);

    if (stock <= 0 || remaining <= 0) {
      showToast(getStockLimitMessage(stock, existingQty));
      return false;
    }

    const requestedTotal = existingQty + Math.max(0, Math.floor(quantity));
    if (requestedTotal <= existingQty) {
      return false;
    }

    const nextQty = clampQuantityToStock(requestedTotal, stock);
    if (requestedTotal > stock) {
      showToast(getStockLimitMessage(stock, existingQty));
    }

    if (currentUser && supabase) {
      const { error } = await supabase.from('cart_items').upsert(
        {
          user_id: currentUser.id,
          product_id: product.id,
          quantity: nextQty,
        },
        { onConflict: 'user_id,product_id' }
      );
      if (error) {
        showToast(error.message);
        return false;
      }
    }

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id);
      if (idx > -1) {
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          product: liveProduct,
          quantity: nextQty,
          selectedPrice: priceToCharge,
        };
        return copy;
      }
      return [
        ...prev,
        { productId: product.id, product: liveProduct, quantity: nextQty, selectedPrice: priceToCharge },
      ];
    });
    if (requestedTotal <= stock) {
      showToast(`Added "${liveProduct.title.slice(0, 30)}" to cart.`);
    }
    return true;
  };

  const updateCartQuantity = async (productId: string, quantity: number) => {
    if (quantity <= 0) {
      await removeFromCart(productId);
      return;
    }

    const liveProduct = products.find((p) => p.id === productId);
    const cartItem = cart.find((item) => item.productId === productId);
    const stock = liveProduct?.stock ?? cartItem?.product.stock;

    let nextQty = Math.floor(quantity);
    if (typeof stock === 'number') {
      const clampedQty = clampQuantityToStock(nextQty, stock);
      if (clampedQty <= 0) {
        await removeFromCart(productId);
        showToast('This product is currently out of stock and was removed from your cart.');
        return;
      }
      if (nextQty > stock) {
        showToast(getStockLimitMessage(stock, 0));
      }
      nextQty = clampedQty;
    }

    if (currentUser && supabase) {
      const { error } = await supabase
        .from('cart_items')
        .update({ quantity: nextQty })
        .eq('user_id', currentUser.id)
        .eq('product_id', productId);
      if (error) {
        showToast(error.message);
        return;
      }
    }
    setCart((prev) =>
      prev.map((item) => (item.productId === productId ? { ...item, quantity: nextQty } : item))
    );
  };

  const removeFromCart = async (productId: string) => {
    if (currentUser && supabase) {
      await supabase
        .from('cart_items')
        .delete()
        .eq('user_id', currentUser.id)
        .eq('product_id', productId);
    }
    setCart((prev) => prev.filter((item) => item.productId !== productId));
    showToast('Item removed from cart.');
  };

  const clearCart = async () => {
    if (currentUser && supabase) {
      await supabase.from('cart_items').delete().eq('user_id', currentUser.id);
    }
    setCart([]);
  };

  // Wishlist
  const toggleWishlist = async (productId: string) => {
    if (!currentUser || !supabase) {
      showToast('Please sign in to save items to your wishlist.');
      return;
    }
    const exists = wishlist.includes(productId);
    if (exists) {
      const { error } = await supabase
        .from('wishlists')
        .delete()
        .eq('user_id', currentUser.id)
        .eq('product_id', productId);
      if (error) {
        showToast(error.message);
        return;
      }
      setWishlist((prev) => prev.filter((id) => id !== productId));
      showToast('Removed from wishlist.');
    } else {
      const { error } = await supabase
        .from('wishlists')
        .insert({ user_id: currentUser.id, product_id: productId });
      if (error) {
        showToast(error.message);
        return;
      }
      setWishlist((prev) => [...prev, productId]);
      showToast('Added to wishlist.');
    }
  };

  // Calculations (shared pure helper)
  const totals = useMemo(
    () =>
      calculateCartTotals(
        cart,
        settings.defaultDeliveryFee,
        settings.freeDeliveryThreshold,
        activeCoupon
      ),
    [cart, settings.defaultDeliveryFee, settings.freeDeliveryThreshold, activeCoupon]
  );

  const applyCoupon = (code: string) => {
    const coupon = coupons.find(
      (c) => c.code.toUpperCase() === code.trim().toUpperCase() && c.isActive
    );
    if (!coupon) {
      return { success: false, message: 'Invalid or inactive coupon code.' };
    }
    if (coupon.minPurchaseAmount && totals.subtotal < coupon.minPurchaseAmount) {
      return {
        success: false,
        message: `Minimum order amount of Rs. ${coupon.minPurchaseAmount.toLocaleString('en-IN')} required.`,
      };
    }
    setActiveCoupon(coupon);
    return { success: true, message: `Coupon ${coupon.code} applied!` };
  };

  const removeCoupon = () => {
    setActiveCoupon(null);
    showToast('Coupon removed.');
  };

  // Orders
  const createOrder = async ({
    shippingAddress,
    paymentMethod,
    customerNotes,
    clearCartAfterCreate = true,
    paymentStatus = 'pending',
    orderStatus = 'pending',
    paymentDetails,
  }: {
    shippingAddress: Address;
    paymentMethod: PaymentMethod;
    customerNotes?: string;
    clearCartAfterCreate?: boolean;
    paymentStatus?: PaymentStatus;
    orderStatus?: OrderStatus;
    paymentDetails?: Order['paymentDetails'];
  }): Promise<Order> => {
    if (!currentUser) throw new Error('Please sign in before placing an order.');
    if (cart.length === 0) throw new Error('Cart is empty.');
    const sb = requireSupabase();

    const orderNumber = `HB-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
    const sellerIds = Array.from(new Set(cart.map((item) => item.product.sellerId)));
    const nowIso = new Date().toISOString();

    const baseNote = customerNotes || 'Order placed by customer';
    const orderNote = activeCoupon?.code ? `${baseNote} (Coupon: ${activeCoupon.code})` : baseNote;

    const orderItemsSnapshot = buildOrderItemsWithCommission(cart, PLATFORM_COMMISSION_RATE);
    const sellerSubOrdersSnapshot = buildSellerSubOrders(
      orderItemsSnapshot,
      orderStatus,
      PLATFORM_COMMISSION_RATE
    );

    const orderPayload: Record<string, any> = {
      order_number: orderNumber,
      user_id: currentUser.id,
      customer_name: shippingAddress.fullName,
      customer_email: currentUser.email,
      customer_phone: shippingAddress.phone,
      shipping_address: shippingAddress,
      items: orderItemsSnapshot,
      subtotal: totals.subtotal,
      delivery_fee: totals.deliveryFee,
      discount_amount: totals.discountTotal,
      total_amount: totals.grandTotal,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      order_status: orderStatus,
      payment_details: {
        ...(paymentDetails || { gateway: paymentMethod }),
        sellerSubOrders: sellerSubOrdersSnapshot,
      },
      status_history: [
        {
          status: orderStatus,
          timestamp: nowIso,
          note: orderNote,
        },
      ],
      seller_ids: sellerIds,
    };

    const REQUIRED_ORDER_COLUMNS = new Set(['user_id', 'items', 'total_amount', 'payment_method']);
    let row: Record<string, any> | null = null;
    let error: any = null;

    for (let attempt = 0; attempt < 10; attempt++) {
      const res = await sb.from('orders').insert(orderPayload).select('*').single();
      row = res.data;
      error = res.error;
      if (!error) break;

      // Fall back gracefully if DB CHECK constraint does not yet include newer status labels
      if (error.code === '23514') {
        let adjusted = false;
        if (
          orderPayload.payment_status === 'pending_verification' ||
          orderPayload.payment_status === 'cod_pending'
        ) {
          orderPayload.payment_details = {
            ...(orderPayload.payment_details || {}),
            pendingStatusNote: String(orderPayload.payment_status),
          };
          orderPayload.payment_status = 'pending';
          adjusted = true;
        }
        if (orderPayload.order_status === 'pending_confirmation') {
          orderPayload.payment_details = {
            ...(orderPayload.payment_details || {}),
            fulfillmentStatus: 'pending_confirmation',
          };
          orderPayload.order_status = 'pending';
          orderPayload.status_history = [
            {
              status: 'pending',
              timestamp: nowIso,
              note: `${orderNote} [Stage: pending_confirmation]`,
            },
          ];
          adjusted = true;
        }
        if (adjusted) continue;
      }

      const missingCol = extractMissingColumnName(error, 'orders');
      if (missingCol && missingCol in orderPayload && !REQUIRED_ORDER_COLUMNS.has(missingCol)) {
        delete orderPayload[missingCol];
        continue;
      }
      break;
    }

    if (error || !row) {
      throw new Error(error?.message || 'Unable to place order.');
    }

    const created = mapOrderRow(row);

    // Best-effort sync of immutable 10% commission snapshot rows to public.order_items
    // (never blocks checkout if the optional table has not been migrated yet)
    try {
      const itemRows = buildOrderItemRows(created.id, orderItemsSnapshot, orderStatus);
      if (itemRows.length > 0) {
        const { error: oiErr } = await sb.from('order_items').insert(itemRows);
        if (oiErr && !isMissingTableError(oiErr)) {
          console.warn('Could not mirror order_items commission snapshot:', oiErr.message);
        }
      }
    } catch (oiCatchErr) {
      console.warn('Skipping order_items commission mirror:', oiCatchErr);
    }

    setOrders((prev) => [created, ...prev]);
    if (clearCartAfterCreate) {
      await clearCart();
      setActiveCoupon(null);
      showToast(`Order #${created.orderNumber} placed.`);
    }
    return created;
  };

  const saveOrderPaymentDetails = useCallback(
    async (orderId: string, details: Record<string, any>): Promise<Order | null> => {
      const sb = requireSupabase();
      const target = orders.find((o) => o.id === orderId);
      const mergedDetails = { ...(target?.paymentDetails || {}), ...details };

      const { data: row, error } = await sb
        .from('orders')
        .update({ payment_details: mergedDetails })
        .eq('id', orderId)
        .select('*')
        .maybeSingle();

      if (error) {
        // Ignore if legacy schema lacks payment_details column
        if (extractMissingColumnName(error, 'orders') === 'payment_details') {
          return target || null;
        }
        throw new Error(error.message || 'Unable to save payment reference on order.');
      }

      const updated = row ? mapOrderRow(row) : null;
      if (updated) {
        setOrders((prev) =>
          prev.some((o) => o.id === updated.id)
            ? prev.map((o) => (o.id === updated.id ? updated : o))
            : [updated, ...prev]
        );
      }
      return updated;
    },
    [orders]
  );

  const confirmEsewaPayment = useCallback(
    async ({
      orderId,
      transactionUuid,
      transactionCode,
      totalAmount,
    }: {
      orderId: string;
      transactionUuid: string;
      transactionCode: string;
      totalAmount: string;
    }): Promise<Order | null> => {
      const sb = requireSupabase();
      const nowIso = new Date().toISOString();
      const { data: existingRow } = await sb
        .from('orders')
        .select('payment_details')
        .eq('id', orderId)
        .maybeSingle();
      const existingDetails =
        existingRow && typeof existingRow.payment_details === 'object' && existingRow.payment_details
          ? (existingRow.payment_details as Record<string, any>)
          : {};

      const updatePayload: Record<string, any> = {
        payment_status: 'paid',
        order_status: 'confirmed',
        payment_details: {
          ...existingDetails,
          gateway: 'esewa',
          transactionId: transactionUuid,
          referenceCode: transactionCode,
          paidAt: nowIso,
          amount: totalAmount,
        },
      };

      let row: Record<string, any> | null = null;
      let error: any = null;

      for (let attempt = 0; attempt < 6; attempt++) {
        const res = await sb
          .from('orders')
          .update(updatePayload)
          .eq('id', orderId)
          .select('*')
          .maybeSingle();

        row = res.data;
        error = res.error;
        if (!error) break;

        // If table CHECK constraint restricts payment_status to ('pending','processing','completed',...)
        if (error.code === '23514' && updatePayload.payment_status === 'paid') {
          updatePayload.payment_status = 'completed';
          continue;
        }

        const missingCol = extractMissingColumnName(error, 'orders');
        if (missingCol && missingCol !== 'payment_status' && missingCol in updatePayload) {
          delete updatePayload[missingCol];
          continue;
        }
        break;
      }

      if (error) {
        throw new Error(error.message || 'Unable to confirm eSewa payment.');
      }

      const updatedOrder = row ? mapOrderRow(row) : null;
      if (updatedOrder) {
        setOrders((prev) =>
          prev.some((o) => o.id === updatedOrder.id)
            ? prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
            : [updatedOrder, ...prev]
        );
      }

      await clearCart();
      setActiveCoupon(null);
      showToast('eSewa payment verified and order confirmed.');
      return updatedOrder;
    },
    [showToast, currentUser]
  );

  const confirmKhaltiPayment = useCallback(
    async ({
      orderId,
      pidx,
      transactionId,
      totalAmountPaisa,
    }: {
      orderId: string;
      pidx: string;
      transactionId?: string | null;
      totalAmountPaisa?: number;
    }): Promise<Order | null> => {
      const sb = requireSupabase();
      const nowIso = new Date().toISOString();
      const amountNpr =
        typeof totalAmountPaisa === 'number' && Number.isFinite(totalAmountPaisa)
          ? (totalAmountPaisa / 100).toFixed(2)
          : undefined;
      const { data: existingRow } = await sb
        .from('orders')
        .select('payment_details')
        .eq('id', orderId)
        .maybeSingle();
      const existingDetails =
        existingRow && typeof existingRow.payment_details === 'object' && existingRow.payment_details
          ? (existingRow.payment_details as Record<string, any>)
          : {};

      const updatePayload: Record<string, any> = {
        payment_status: 'paid',
        order_status: 'confirmed',
        payment_details: {
          ...existingDetails,
          gateway: 'khalti',
          pidx,
          transactionId: transactionId || pidx,
          referenceCode: transactionId || pidx,
          paidAt: nowIso,
          ...(amountNpr ? { amount: amountNpr } : {}),
        },
      };

      let row: Record<string, any> | null = null;
      let error: any = null;

      for (let attempt = 0; attempt < 6; attempt++) {
        const res = await sb
          .from('orders')
          .update(updatePayload)
          .eq('id', orderId)
          .select('*')
          .maybeSingle();

        row = res.data;
        error = res.error;
        if (!error) break;

        if (error.code === '23514' && updatePayload.payment_status === 'paid') {
          updatePayload.payment_status = 'completed';
          continue;
        }

        const missingCol = extractMissingColumnName(error, 'orders');
        if (missingCol && missingCol !== 'payment_status' && missingCol in updatePayload) {
          delete updatePayload[missingCol];
          continue;
        }
        break;
      }

      if (error) {
        throw new Error(error.message || 'Unable to confirm Khalti payment.');
      }

      const updatedOrder = row ? mapOrderRow(row) : null;
      if (updatedOrder) {
        setOrders((prev) =>
          prev.some((o) => o.id === updatedOrder.id)
            ? prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
            : [updatedOrder, ...prev]
        );
      }

      await clearCart();
      setActiveCoupon(null);
      showToast('Khalti payment verified and order confirmed.');
      return updatedOrder;
    },
    [showToast, currentUser]
  );

  const verifyBankTransferPayment = useCallback(
    async (orderId: string): Promise<Order | null> => {
      const sb = requireSupabase();
      const target = orders.find((o) => o.id === orderId);
      const nowIso = new Date().toISOString();
      const history = [
        ...(target?.statusHistory || []),
        {
          status: 'confirmed' as OrderStatus,
          timestamp: nowIso,
          note: 'Bank transfer payment manually verified by admin.',
        },
      ];

      const updatePayload: Record<string, any> = {
        payment_status: 'paid',
        order_status: 'confirmed',
        status_history: history,
        payment_details: {
          ...(target?.paymentDetails || { gateway: 'bank_transfer' }),
          gateway: 'bank_transfer',
          paidAt: nowIso,
          verifiedBy: currentUser?.email || currentUser?.fullName || 'admin',
        },
      };

      let row: Record<string, any> | null = null;
      let error: any = null;

      for (let attempt = 0; attempt < 6; attempt++) {
        const res = await sb
          .from('orders')
          .update(updatePayload)
          .eq('id', orderId)
          .select('*')
          .maybeSingle();

        row = res.data;
        error = res.error;
        if (!error) break;

        if (error.code === '23514' && updatePayload.payment_status === 'paid') {
          updatePayload.payment_status = 'completed';
          continue;
        }

        const missingCol = extractMissingColumnName(error, 'orders');
        if (missingCol && missingCol !== 'payment_status' && missingCol in updatePayload) {
          delete updatePayload[missingCol];
          continue;
        }
        break;
      }

      if (error) {
        showToast(error.message || 'Unable to verify bank transfer payment.');
        return null;
      }

      const updatedOrder = row ? mapOrderRow(row) : null;
      if (updatedOrder) {
        setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)));
      }
      showToast('Bank transfer marked as paid and order confirmed.');
      return updatedOrder;
    },
    [orders, currentUser, showToast]
  );

  const updateOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    note?: string,
    courierTrackingId?: string
  ) => {
    const sb = requireSupabase();
    const target = orders.find((o) => o.id === orderId);
    const trimmedTracking = courierTrackingId?.trim();
    const trackingSuffix = trimmedTracking ? ` (Tracking ID: ${trimmedTracking})` : '';
    const historyNote = `${note || `Order updated to ${status}`}${trackingSuffix}`;
    const history = [
      ...(target?.statusHistory || []),
      { status, timestamp: new Date().toISOString(), note: historyNote },
    ];

    const mergedDetails: Record<string, any> = {
      ...(target?.paymentDetails || { gateway: target?.paymentMethod || 'cod' }),
      fulfillmentStatus: status,
      ...(trimmedTracking ? { courierTrackingId: trimmedTracking } : {}),
    };

    const updatePayload: Record<string, any> = {
      order_status: status,
      status_history: history,
      payment_details: mergedDetails,
    };

    let row: Record<string, any> | null = null;
    let error: any = null;

    for (let attempt = 0; attempt < 6; attempt++) {
      const res = await sb
        .from('orders')
        .update(updatePayload)
        .eq('id', orderId)
        .select('*')
        .single();

      row = res.data;
      error = res.error;
      if (!error) break;

      if (error.code === '23514') {
        if (
          updatePayload.order_status === 'handed_to_courier' ||
          updatePayload.order_status === 'out_for_delivery'
        ) {
          updatePayload.order_status = 'shipped';
          continue;
        }
        if (updatePayload.order_status === 'pending_confirmation') {
          updatePayload.order_status = 'pending';
          continue;
        }
      }

      const missingCol = extractMissingColumnName(error, 'orders');
      if (missingCol && missingCol !== 'order_status' && missingCol in updatePayload) {
        delete updatePayload[missingCol];
        continue;
      }
      break;
    }

    if (error || !row) {
      showToast(error?.message || 'Unable to update order status.');
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === orderId ? mapOrderRow(row) : o)));
    showToast(`Order status updated to "${status.replace(/_/g, ' ').toUpperCase()}".`);
  };

  const updateSellerSubOrderStatus = async (
    orderId: string,
    sellerId: string,
    status: OrderStatus,
    courierTrackingId?: string,
    note?: string
  ) => {
    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin && (!currentSeller || currentSeller.status !== 'approved' || currentSeller.id !== sellerId)) {
      showToast('You can only update shipping status for your own seller sub-orders.');
      return;
    }

    const target = orders.find((o) => o.id === orderId);
    if (!target) {
      showToast('Order not found.');
      return;
    }

    const sb = requireSupabase();
    const trimmedTracking = courierTrackingId?.trim();
    const existingSubs = getOrderSellerSubOrders(target);
    const updatedSubs = existingSubs.map((sub) =>
      sub.sellerId === sellerId
        ? {
            ...sub,
            shippingStatus: status,
            ...(trimmedTracking ? { courierTrackingId: trimmedTracking } : {}),
          }
        : sub
    );

    const allDelivered = updatedSubs.every((s) => s.shippingStatus === 'delivered');
    const nextParentStatus: OrderStatus =
      updatedSubs.length === 1 || allDelivered ? status : target.orderStatus;

    const trackingSuffix = trimmedTracking ? ` (Tracking ID: ${trimmedTracking})` : '';
    const historyNote = `${note || `Seller sub-order updated to ${status}`}${trackingSuffix}`;
    const history = [
      ...(target.statusHistory || []),
      { status: nextParentStatus, timestamp: new Date().toISOString(), note: historyNote },
    ];

    const mergedDetails: Record<string, any> = {
      ...(target.paymentDetails || { gateway: target.paymentMethod }),
      sellerSubOrders: updatedSubs,
      ...(updatedSubs.length === 1 ? { fulfillmentStatus: status } : {}),
      ...(trimmedTracking ? { courierTrackingId: trimmedTracking } : {}),
    };

    const updatePayload: Record<string, any> = {
      order_status: nextParentStatus,
      status_history: history,
      payment_details: mergedDetails,
    };

    let row: Record<string, any> | null = null;
    let error: any = null;

    for (let attempt = 0; attempt < 6; attempt++) {
      const res = await sb
        .from('orders')
        .update(updatePayload)
        .eq('id', orderId)
        .select('*')
        .single();

      row = res.data;
      error = res.error;
      if (!error) break;

      if (error.code === '23514') {
        if (
          updatePayload.order_status === 'handed_to_courier' ||
          updatePayload.order_status === 'out_for_delivery'
        ) {
          updatePayload.order_status = 'shipped';
          continue;
        }
        if (updatePayload.order_status === 'pending_confirmation') {
          updatePayload.order_status = 'pending';
          continue;
        }
      }

      const missingCol = extractMissingColumnName(error, 'orders');
      if (missingCol && missingCol !== 'order_status' && missingCol in updatePayload) {
        delete updatePayload[missingCol];
        continue;
      }
      break;
    }

    if (error || !row) {
      showToast(error?.message || 'Unable to update sub-order status.');
      return;
    }

    // Best-effort sync of seller sub-order shipping status to public.order_items
    try {
      const { error: oiErr } = await sb
        .from('order_items')
        .update({
          shipping_status: status,
          ...(trimmedTracking ? { courier_tracking_id: trimmedTracking } : {}),
        })
        .eq('order_id', orderId)
        .eq('seller_id', sellerId);
      if (oiErr && !isMissingTableError(oiErr)) {
        console.warn('Could not sync order_items shipping status:', oiErr.message);
      }
    } catch (oiCatchErr) {
      console.warn('Skipping order_items shipping sync:', oiCatchErr);
    }

    setOrders((prev) => prev.map((o) => (o.id === orderId ? mapOrderRow(row) : o)));
    showToast(`Sub-order marked as "${status.replace(/_/g, ' ').toUpperCase()}".`);
  };

  const settleSellerPayout = async ({
    sellerId,
    targets,
    method,
    reference,
    note,
  }: {
    sellerId: string;
    targets: { orderId: string; subOrderId: string }[];
    method: 'bank_transfer' | 'esewa';
    reference: string;
    note?: string;
  }): Promise<boolean> => {
    if (currentUser?.role !== 'admin') {
      showToast('Only administrators can record seller payouts.');
      return false;
    }
    if (!reference.trim()) {
      showToast('Please enter a settlement transaction reference.');
      return false;
    }

    const sb = requireSupabase();
    const nowIso = new Date().toISOString();
    const targetsByOrder = new Map<string, Set<string>>();
    for (const t of targets) {
      const set = targetsByOrder.get(t.orderId) || new Set<string>();
      set.add(t.subOrderId);
      targetsByOrder.set(t.orderId, set);
    }

    const updatedOrdersMap = new Map<string, Order>();

    for (const [orderId, subIdSet] of targetsByOrder.entries()) {
      const order = orders.find((o) => o.id === orderId);
      if (!order) continue;
      const existingSubs = getOrderSellerSubOrders(order);
      const updatedSubs = existingSubs.map((sub) =>
        sub.sellerId === sellerId && subIdSet.has(sub.id)
          ? {
              ...sub,
              payoutStatus: 'paid' as const,
              payoutPaidAt: nowIso,
              payoutMethod: method,
              payoutReference: reference.trim(),
              ...(note?.trim() ? { payoutNote: note.trim() } : {}),
            }
          : sub
      );

      const mergedDetails: Record<string, any> = {
        ...(order.paymentDetails || { gateway: order.paymentMethod }),
        sellerSubOrders: updatedSubs,
      };

      const { data: row, error } = await sb
        .from('orders')
        .update({ payment_details: mergedDetails })
        .eq('id', orderId)
        .select('*')
        .single();

      if (error || !row) {
        showToast(error?.message || `Unable to settle payout for order #${order.orderNumber}.`);
        return false;
      }

      // Best-effort sync of manual payout settlement to public.order_items
      try {
        const { error: oiErr } = await sb
          .from('order_items')
          .update({
            payout_status: 'paid',
            payout_method: method,
            payout_reference: reference.trim(),
            payout_paid_at: nowIso,
          })
          .eq('order_id', orderId)
          .eq('seller_id', sellerId);
        if (oiErr && !isMissingTableError(oiErr)) {
          console.warn('Could not sync order_items payout settlement:', oiErr.message);
        }
      } catch (oiCatchErr) {
        console.warn('Skipping order_items payout sync:', oiCatchErr);
      }

      updatedOrdersMap.set(orderId, mapOrderRow(row));
    }

    setOrders((prev) => prev.map((o) => updatedOrdersMap.get(o.id) || o));
    showToast(`Seller payout settled via ${method === 'esewa' ? 'eSewa' : 'Bank Transfer'} (${reference.trim()}).`);
    return true;
  };

  const updatePaymentStatus = async (
    orderId: string,
    status: PaymentStatus,
    details?: Record<string, any>
  ) => {
    const sb = requireSupabase();
    const target = orders.find((o) => o.id === orderId);
    const mergedDetails = details ? { ...target?.paymentDetails, ...details } : target?.paymentDetails;
    const { data: row, error } = await sb
      .from('orders')
      .update({ payment_status: status, payment_details: mergedDetails || {} })
      .eq('id', orderId)
      .select('*')
      .single();
    if (error || !row) {
      showToast(error?.message || 'Unable to update payment status.');
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === orderId ? mapOrderRow(row) : o)));
    showToast(`Payment status updated to "${status.toUpperCase()}".`);
  };

  // Reviews
  const addReview = async (reviewData: Omit<ProductReview, 'id' | 'createdAt' | 'status'>) => {
    const sb = requireSupabase();
    const { data: row, error } = await sb
      .from('reviews')
      .insert({
        product_id: reviewData.productId,
        user_id: reviewData.userId,
        user_name: reviewData.userName,
        user_avatar: reviewData.userAvatar || null,
        rating: reviewData.rating,
        comment: reviewData.comment,
        verified_purchase: reviewData.verifiedPurchase,
        status: 'published',
      })
      .select('*')
      .single();
    if (error || !row) {
      showToast(error?.message || 'Unable to submit review.');
      return;
    }
    setReviews((prev) => [mapReviewRow(row), ...prev]);
    showToast('Review submitted.');
  };

  const replyReview = async (reviewId: string, reply: string) => {
    const sb = requireSupabase();
    const { error } = await sb.from('reviews').update({ seller_reply: reply }).eq('id', reviewId);
    if (error) {
      showToast(error.message);
      return;
    }
    setReviews((prev) => prev.map((r) => (r.id === reviewId ? { ...r, sellerReply: reply } : r)));
    showToast('Reply added.');
  };

  // Admin controls
  const updateSettings = async (newSettings: Partial<WebsiteSettings>) => {
    const sb = requireSupabase();
    const merged = { ...settings, ...newSettings };
    const { data: row, error } = await sb
      .from('website_settings')
      .upsert(
        {
          id: 1,
          site_name: merged.siteName,
          support_phone: merged.supportPhone,
          support_email: merged.supportEmail,
          office_address: merged.officeAddress,
          default_delivery_fee: merged.defaultDeliveryFee,
          free_delivery_threshold: merged.freeDeliveryThreshold,
          currency: merged.currency,
          esewa_merchant_code: merged.esewaMerchantCode,
          khalti_public_key: merged.khaltiPublicKey,
          bank_account_details: merged.bankAccountDetails,
          enable_cod: merged.enableCod,
          enable_esewa: merged.enableEsewa,
          enable_khalti: merged.enableKhalti,
          enable_bank_transfer: merged.enableBankTransfer,
          announcement_text: merged.announcementText || null,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();
    if (error || !row) {
      showToast(error?.message || 'Unable to update settings.');
      return;
    }
    setSettings(mapSettingsRow(row));
    showToast('Platform settings saved.');
  };

  const approveSeller = async (sellerId: string, approved: boolean) => {
    const sb = requireSupabase();
    const target = sellers.find((s) => s.id === sellerId);
    const { data: row, error } = await sb
      .from('sellers')
      .update({ status: approved ? 'approved' : 'suspended' })
      .eq('id', sellerId)
      .select('*')
      .single();
    if (error || !row) {
      showToast(error?.message || 'Unable to update seller status.');
      return;
    }
    if (approved && target) {
      await sb.from('profiles').update({ role: 'seller' }).eq('id', target.userId);
    }
    setSellers((prev) => prev.map((s) => (s.id === sellerId ? mapSellerRow(row) : s)));
    showToast(`Seller ${approved ? 'approved' : 'suspended'}.`);
  };

  const suspendUser = async (userId: string, suspend: boolean) => {
    const sb = requireSupabase();
    const { error } = await sb
      .from('profiles')
      .update({ status: suspend ? 'suspended' : 'active' })
      .eq('id', userId);
    if (error) {
      showToast(error.message);
      return;
    }
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, status: suspend ? 'suspended' : 'active' } : u))
    );
    showToast(`User ${suspend ? 'suspended' : 'reactivated'}.`);
  };

  return (
    <MarketplaceContext.Provider
      value={{
        isConfigured: isSupabaseConfigured,
        isLoadingCatalog,
        isAuthReady,
        catalogError,
        refreshCatalog,
        currentUser: hydratedUser,
        users,
        sellers,
        currentSeller,
        login,
        register,
        resendConfirmationEmail,
        signInWithGoogle,
        resetPassword,
        logout,
        updateUserProfile,
        saveAddress,
        deleteAddress,
        registerSeller,
        updateSellerProfile,
        categories,
        banners,
        addCategory,
        updateCategory,
        deleteCategory,
        addBanner,
        updateBanner,
        deleteBanner,
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        approveProduct,
        cart,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        wishlist,
        toggleWishlist,
        coupons,
        activeCoupon,
        applyCoupon,
        removeCoupon,
        cartSubtotal: totals.subtotal,
        deliveryFee: totals.deliveryFee,
        discountTotal: totals.discountTotal,
        cartGrandTotal: totals.grandTotal,
        createOrder,
        saveOrderPaymentDetails,
        confirmEsewaPayment,
        confirmKhaltiPayment,
        verifyBankTransferPayment,
        orders,
        updateOrderStatus,
        updateSellerSubOrderStatus,
        settleSellerPayout,
        updatePaymentStatus,
        reviews,
        addReview,
        replyReview,
        settings,
        updateSettings,
        approveSeller,
        suspendUser,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </MarketplaceContext.Provider>
  );
};

export const useMarketplace = () => {
  const context = useContext(MarketplaceContext);
  if (!context) {
    throw new Error('useMarketplace must be used within a MarketplaceProvider');
  }
  return context;
};
