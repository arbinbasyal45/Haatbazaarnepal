import React, { useEffect, useState } from 'react';
import {
  Store,
  Package,
  TrendingUp,
  DollarSign,
  Plus,
  Edit,
  Trash2,
  CheckCircle,
  Clock,
  MapPin,
  AlertTriangle,
  Upload,
  ChevronRight,
  Eye,
  Settings,
  X
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { Product, OrderStatus } from '../types';
import { uploadProductImage } from '../lib/uploadProductImage';
import {
  calculateSellerEarningsSummary,
  getSellerSubOrderEntries,
} from '../utils/commission';
import { UserAvatar } from '../components/UserAvatar';
import { AvatarUploader } from '../components/AvatarUploader';
import { ProductImage } from '../components/CategoryIcon';

const MAX_PRODUCT_IMAGES = 5;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

interface SellerDashboardProps {
  onNavigate: (view: string, data?: any) => void;
}

export const SellerDashboard: React.FC<SellerDashboardProps> = ({ onNavigate }) => {
  const {
    currentUser,
    isAuthReady,
    currentSeller,
    products,
    addProduct,
    updateProduct,
    deleteProduct,
    orders,
    updateSellerSubOrderStatus,
    categories,
    showToast
  } = useMarketplace();

  const [activeTab, setActiveTab] = useState<'overview' | 'products' | 'orders' | 'settings'>('overview');
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageStatus, setImageStatus] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  useEffect(() => {
    if (imageFiles.length === 0) {
      setPreviewUrls([]);
      return;
    }
    const urls = imageFiles.map((file) => URL.createObjectURL(file));
    setPreviewUrls(urls);
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [imageFiles]);
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);

  // Form states for adding/editing product
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [brand, setBrand] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'cat-1');
  const [price, setPrice] = useState<number>(1000);
  const [discountPrice, setDiscountPrice] = useState<number | ''>('');
  const [stock, setStock] = useState<number>(10);
  const [condition, setCondition] = useState<'New' | 'Used'>('New');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [locationCity, setLocationCity] = useState(currentSeller?.locationCity || 'Kathmandu');

  if (!isAuthReady) {
    return (
      <div className="container mx-auto px-4 py-16 text-center space-y-3">
        <div className="w-8 h-8 border-4 border-emerald-800 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-medium text-stone-500">Checking your account session...</p>
      </div>
    );
  }

  // Strict pure multi-vendor gating: only approved sellers may list products or view seller hub
  if (!currentUser) {
    return (
      <div className="container mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-stone-900">Approved Seller Account Required</h2>
        <p className="text-xs text-stone-500">
          Sign in and complete seller onboarding to list products on HaatBazaar.
        </p>
        <button
          onClick={() => onNavigate('seller-register')}
          className="bg-emerald-800 text-white font-bold text-xs px-5 py-2.5 rounded-xl"
        >
          Apply as a Seller
        </button>
      </div>
    );
  }

  if (!currentSeller) {
    return (
      <div className="container mx-auto px-4 py-16 text-center space-y-4 max-w-md">
        <h2 className="text-xl font-bold text-stone-900">
          {currentUser.role === 'admin'
            ? 'Marketplace Admin Account'
            : 'Complete Seller Onboarding First'}
        </h2>
        <p className="text-xs text-stone-500 leading-relaxed">
          {currentUser.role === 'admin'
            ? 'HaatBazaar is a pure multi-vendor marketplace — only approved third-party sellers list inventory. Manage sellers, orders, and payouts from the Admin Panel.'
            : 'Only approved sellers can create and publish product listings on HaatBazaar (10% platform commission per sale).'}
        </p>
        <button
          onClick={() =>
            onNavigate(currentUser.role === 'admin' ? 'admin-dashboard' : 'seller-register')
          }
          className="bg-emerald-800 text-white font-bold text-xs px-5 py-2.5 rounded-xl"
        >
          {currentUser.role === 'admin' ? 'Open Admin Panel' : 'Become a Verified Seller'}
        </button>
      </div>
    );
  }

  if (currentSeller.status !== 'approved') {
    return (
      <div className="container mx-auto px-4 py-16 text-center space-y-4 max-w-md">
        <h2 className="text-xl font-bold text-stone-900">
          Seller Application {currentSeller.status === 'pending' ? 'Under Review' : 'Not Active'}
        </h2>
        <p className="text-xs text-stone-500 leading-relaxed">
          Store: <strong>{currentSeller.storeName}</strong> &bull; Status:{' '}
          <strong className="uppercase">{currentSeller.status}</strong>. You will be able to create
          and publish product listings once an administrator approves your seller account.
        </p>
        <button
          onClick={() => onNavigate('customer-dashboard')}
          className="bg-stone-900 text-white font-bold text-xs px-5 py-2.5 rounded-xl"
        >
          Return to My Account
        </button>
      </div>
    );
  }

  // Strictly scoped by seller_id ownership
  const myProducts = products.filter((p) => p.sellerId === currentSeller.id);
  const mySubOrderEntries = getSellerSubOrderEntries(orders, currentSeller.id);
  const earnings = calculateSellerEarningsSummary(mySubOrderEntries);

  const handleOpenAddProduct = () => {
    setEditingProductId(null);
    setTitle('');
    setDescription('');
    setBrand('');
    setCategoryId(categories[0]?.id || 'cat-1');
    setPrice(1000);
    setDiscountPrice('');
    setStock(10);
    setImageUrls([]);
    setImageFiles([]);
    setImageStatus(null);
    setImageError(null);
    setShowProductModal(true);
  };

  const handleOpenEditProduct = (prod: Product) => {
    setEditingProductId(prod.id);
    setTitle(prod.title);
    setDescription(prod.description);
    setBrand(prod.brand);
    setCategoryId(prod.categoryId);
    setPrice(prod.price);
    setDiscountPrice(prod.discountPrice || '');
    setStock(prod.stock);
    setImageUrls(prod.images.slice(0, MAX_PRODUCT_IMAGES));
    setImageFiles([]);
    setImageStatus(null);
    setImageError(null);
    setShowProductModal(true);
  };

  const handleSelectImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImageError(null);
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selected.length === 0) return;

    const remainingSlots = MAX_PRODUCT_IMAGES - (imageUrls.length + imageFiles.length);
    if (remainingSlots <= 0) {
      setImageError(`You can upload up to ${MAX_PRODUCT_IMAGES} images per product.`);
      return;
    }

    const validFiles: File[] = [];
    let firstError: string | null = null;

    for (const file of selected) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const normalizedExt = ext === 'jpg' ? 'jpeg' : ext;
      const mimeType = (file.type || (normalizedExt ? `image/${normalizedExt}` : '')).toLowerCase();
      if (!ALLOWED_IMAGE_TYPES.has(mimeType)) {
        firstError ??= 'Please upload JPG, PNG, WebP, or HEIC/HEIF images only.';
        continue;
      }

      if (file.size > MAX_IMAGE_BYTES) {
        firstError ??= `"${file.name}" exceeds the 10 MB size limit.`;
        continue;
      }

      validFiles.push(file);
    }

    if (validFiles.length > remainingSlots) {
      firstError ??= `You can upload up to ${MAX_PRODUCT_IMAGES} images per product. Extra photos were skipped.`;
    }

    const filesToAdd = validFiles.slice(0, remainingSlots);
    if (filesToAdd.length > 0) {
      setImageFiles((prev) => [...prev, ...filesToAdd]);
    }
    if (firstError) {
      setImageError(firstError);
    }
  };

  const handleRemoveExistingImage = (index: number) => {
    setImageError(null);
    setImageUrls((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRemoveNewImage = (index: number) => {
    setImageError(null);
    setImageFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const totalSelectedImages = imageUrls.length + imageFiles.length;

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !description || !price) return;

    if (imageUrls.length === 0 && imageFiles.length === 0) {
      setImageError('Please upload at least one product photo.');
      return;
    }

    let finalImageUrls = [...imageUrls];
    const ownerId = currentUser?.id ?? currentSeller?.userId ?? currentSeller?.id;

    if (imageFiles.length > 0) {
      if (!ownerId) {
        setImageError('You must be signed in to upload product photos.');
        return;
      }

      setUploadingImage(true);
      setImageStatus(
        imageFiles.length > 1
          ? `Optimizing ${imageFiles.length} photos...`
          : 'Optimizing photo...'
      );
      try {
        const summaries: string[] = [];
        const uploadedUrls = await Promise.all(
          imageFiles.map((file) =>
            uploadProductImage(file, ownerId, (progress) => {
              if (progress.stage === 'optimizing') {
                setImageStatus(progress.message);
              } else if (progress.stage === 'uploading') {
                setImageStatus(progress.message);
              } else if (progress.stage === 'done' && progress.result?.summary) {
                summaries.push(progress.result.summary);
              }
            })
          )
        );
        finalImageUrls = [...imageUrls, ...uploadedUrls].slice(0, MAX_PRODUCT_IMAGES);
        setImageUrls(finalImageUrls);
        setImageFiles([]);
        if (summaries.length > 0) {
          setImageStatus(
            `Optimized ${summaries.length} photo${summaries.length > 1 ? 's' : ''}: ${summaries.join(', ')}`
          );
        }
      } catch (err) {
        setImageStatus(null);
        setImageError(err instanceof Error ? err.message : 'Image upload failed.');
        return;
      } finally {
        setUploadingImage(false);
      }
    }

    const cat = categories.find((c) => c.id === categoryId);
    try {
      if (editingProductId) {
        await updateProduct(editingProductId, {
          title,
          description,
          brand,
          categoryId,
          categoryName: cat?.name || 'General',
          price,
          discountPrice: discountPrice ? Number(discountPrice) : undefined,
          stock,
          condition,
          images: finalImageUrls,
          locationCity
        });
      } else {
        if (!currentSeller) {
          showToast('Your seller store profile must be approved before adding products.');
          return;
        }
        await addProduct({
          sellerId: currentSeller.id,
          sellerStoreName: currentSeller.storeName,
          title,
          slug: title.toLowerCase().replace(/[^a-z0-9]/g, '-'),
          description,
          categoryId,
          categoryName: cat?.name || 'General',
          brand: brand || 'Generic',
          price,
          discountPrice: discountPrice ? Number(discountPrice) : undefined,
          images: finalImageUrls,
          stock,
          condition,
          specifications: [{ key: 'Condition', value: condition }],
          locationCity,
          locationProvince: currentSeller.locationProvince || 'Bagmati Province',
          isAvailable: true,
          approvalStatus: 'pending'
        });
      }
      setShowProductModal(false);
    } catch (err: any) {
      showToast(err?.message || 'Unable to save product.');
    }
  };

  return (
    <div className="container mx-auto px-4 py-8 space-y-6">
      {/* Seller Header */}
      <div className="bg-gradient-to-r from-emerald-950 to-teal-900 rounded-2xl p-6 text-white flex flex-wrap items-center justify-between gap-4 shadow-md">
        <div className="flex items-center gap-4">
          <UserAvatar
            src={currentUser.avatarUrl}
            name={currentUser.fullName}
            email={currentUser.email}
            sizeClass="w-14 h-14"
            textClass="text-lg"
            bgClass="bg-emerald-700 text-white"
            ringClass="ring-2 ring-amber-400/70"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] bg-amber-400 text-stone-900 font-black px-2 py-0.5 rounded uppercase">
                VERIFIED VENDOR
              </span>
              <span className="text-xs text-emerald-300">
                PAN: {currentSeller?.panNumber || 'Pending Verification'}
              </span>
            </div>
            <h1 className="text-2xl font-black font-serif mt-1">
              {currentSeller?.storeName || 'My Vendor Hub'}
            </h1>
            <p className="text-xs text-emerald-200">
              {currentSeller?.locationCity}, {currentSeller?.locationProvince} &bull; Rating:{' '}
              {currentSeller?.rating || 4.9} ★
            </p>
          </div>
        </div>

        <button
          onClick={handleOpenAddProduct}
          className="bg-amber-400 hover:bg-amber-300 text-stone-950 font-black text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Product</span>
        </button>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <span className="text-xs text-stone-500 font-medium">Gross Sales</span>
          <div className="text-xl font-black font-serif text-stone-900 mt-1">
            Rs. {earnings.grossSales.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-stone-400">
            {earnings.totalSubOrders} sub-order(s) received
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <span className="text-xs text-stone-500 font-medium">10% Platform Fee</span>
          <div className="text-xl font-black font-serif text-rose-700 mt-1">
            Rs. {earnings.platformFee.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-stone-400">Commission snapshot per sale</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <span className="text-xs text-stone-500 font-medium">Net Earnings (90%)</span>
          <div className="text-xl font-black font-serif text-emerald-800 mt-1">
            Rs. {earnings.netEarnings.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-emerald-700 font-bold">
            Item subtotal minus 10% fee
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-stone-500 font-medium">Payout Status</span>
            <span
              className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded ${
                earnings.pendingPayoutAmount > 0
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-emerald-100 text-emerald-900'
              }`}
            >
              {earnings.pendingPayoutAmount > 0 ? 'Pending' : 'Paid'}
            </span>
          </div>
          <div className="text-lg font-black font-serif text-stone-900 mt-1">
            Rs. {earnings.pendingPayoutAmount.toLocaleString('en-IN')} pending
          </div>
          <span className="text-[10px] text-stone-500">
            Paid: Rs. {earnings.paidOutAmount.toLocaleString('en-IN')} &bull;{' '}
            {earnings.deliveredUnpaidCount} delivered pending
          </span>
        </div>
      </div>

      {/* Navigation tabs */}
      <div className="flex border-b border-stone-200 gap-2 text-xs font-bold text-stone-600">
        <button
          onClick={() => setActiveTab('overview')}
          className={`pb-3 px-3 border-b-2 transition-colors ${
            activeTab === 'overview' ? 'border-emerald-800 text-emerald-900' : 'border-transparent'
          }`}
        >
          Store Inventory ({myProducts.length})
        </button>

        <button
          onClick={() => setActiveTab('orders')}
          className={`pb-3 px-3 border-b-2 transition-colors ${
            activeTab === 'orders' ? 'border-emerald-800 text-emerald-900' : 'border-transparent'
          }`}
        >
          My Sub-Orders ({mySubOrderEntries.length})
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className={`pb-3 px-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'settings' ? 'border-emerald-800 text-emerald-900' : 'border-transparent'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Profile &amp; Photo</span>
        </button>
      </div>

      {/* PRODUCTS TAB */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-stone-900">Your Listed Products</h3>
            <button
              onClick={handleOpenAddProduct}
              className="text-xs font-bold text-emerald-800 hover:underline flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Product</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 text-stone-700 font-bold border-b border-stone-200">
                <tr>
                  <th className="p-3">Product</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Selling Price</th>
                  <th className="p-3">Stock</th>
                  <th className="p-3">Sales</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {myProducts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-stone-400">
                      No products added yet. Click &ldquo;Add New Product&rdquo; to publish your first listing.
                    </td>
                  </tr>
                ) : (
                  myProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-stone-50">
                      <td className="p-3 flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-lg overflow-hidden border border-stone-200 bg-stone-50 shrink-0">
                          <ProductImage
                            images={p.images}
                            alt={p.title}
                            categoryName={p.categoryName}
                            className="w-full h-full object-cover"
                            placeholderClassName="w-full h-full bg-stone-50 flex items-center justify-center"
                            iconContainerSize="sm"
                          />
                        </div>
                        <div className="max-w-xs">
                          <div className="font-bold text-stone-900 truncate">{p.title}</div>
                          <div className="text-[10px] text-stone-400">{p.brand}</div>
                        </div>
                      </td>
                      <td className="p-3 text-stone-600">{p.categoryName}</td>
                      <td className="p-3 font-mono font-bold text-stone-900">
                        Rs. {(p.discountPrice || p.price).toLocaleString('en-IN')}
                      </td>
                      <td className="p-3">
                        <span
                          className={`font-bold px-2 py-0.5 rounded text-[10px] ${
                            p.stock <= 3
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {p.stock} units
                        </span>
                      </td>
                      <td className="p-3 text-stone-600">{p.salesCount} sold</td>
                      <td className="p-3 text-right space-x-2">
                        <button
                          onClick={() => handleOpenEditProduct(p)}
                          className="text-emerald-800 hover:text-emerald-950 p-1"
                          title="Edit"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => deleteProduct(p.id)}
                          className="text-stone-400 hover:text-rose-600 p-1"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ORDERS TAB (Seller Sub-Orders Only) */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-stone-900">Your Seller Sub-Orders</h3>
            <span className="text-[11px] text-stone-500">
              Sync tracking from Nepal Can Move / Upaya / Pick &amp; Drop
            </span>
          </div>

          <div className="space-y-3">
            {mySubOrderEntries.length === 0 ? (
              <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-xs text-stone-400">
                No customer sub-orders received yet.
              </div>
            ) : (
              mySubOrderEntries.map((entry) => {
                const { subOrder } = entry;
                const currentStatus = subOrder.shippingStatus;
                const trackingInputId = `seller-tracking-${entry.orderId}-${subOrder.id}`;
                const isPaidOut = subOrder.payoutStatus === 'paid';

                return (
                  <div
                    key={`${entry.orderId}-${subOrder.id}`}
                    className="bg-white rounded-xl border border-stone-200 p-4 space-y-3 shadow-xs text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-stone-900">
                          #{entry.orderNumber}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                            isPaidOut
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          Payout: {isPaidOut ? 'Paid' : 'Pending'}
                        </span>
                        <span className="text-stone-400">
                          {entry.customerName} ({entry.customerPhone})
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-stone-500">Shipping:</span>
                        <select
                          value={
                            [
                              'pending_confirmation',
                              'confirmed',
                              'handed_to_courier',
                              'out_for_delivery',
                              'delivered',
                              'cancelled',
                            ].includes(currentStatus)
                              ? currentStatus
                              : 'pending_confirmation'
                          }
                          onChange={(e) => {
                            const trackingEl = document.getElementById(
                              trackingInputId
                            ) as HTMLInputElement | null;
                            updateSellerSubOrderStatus(
                              entry.orderId,
                              currentSeller.id,
                              e.target.value as OrderStatus,
                              trackingEl?.value || subOrder.courierTrackingId
                            );
                          }}
                          className="bg-stone-50 border border-stone-300 rounded px-2 py-1 text-xs font-bold text-stone-800"
                        >
                          <option value="pending_confirmation">Pending Confirmation</option>
                          <option value="confirmed">Confirmed</option>
                          <option value="handed_to_courier">Handed to Courier</option>
                          <option value="out_for_delivery">Out for Delivery</option>
                          <option value="delivered">Delivered</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </div>
                    </div>

                    {/* Line items belonging only to this seller */}
                    <div className="space-y-1.5">
                      {subOrder.items.map((item) => {
                        const prodStock = products.find((p) => p.id === item.productId)?.stock;
                        const lineSub = item.itemSubtotal ?? item.price * item.quantity;
                        const lineRatePct = Math.round((item.commissionRate ?? 0.1) * 100);
                        const lineFee =
                          item.commissionAmount ?? Math.round(lineSub * (item.commissionRate ?? 0.1) * 100) / 100;
                        const lineNet =
                          item.sellerPayoutAmount ?? Math.round((lineSub - lineFee) * 100) / 100;
                        return (
                          <div
                            key={`${item.productId}-${item.title}`}
                            className="flex flex-wrap items-center justify-between gap-2 bg-stone-50 rounded-lg px-3 py-2 border border-stone-100"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-stone-800">
                                {item.title}{' '}
                                <span className="text-stone-500 font-normal">
                                  &times; {item.quantity}
                                </span>
                                {typeof prodStock === 'number' && (
                                  <span className="ml-2 text-[10px] text-stone-500">
                                    ({prodStock} in stock)
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-stone-500 mt-0.5">
                                {lineRatePct}% fee: Rs. {lineFee.toLocaleString('en-IN')} &bull; Net ({100 - lineRatePct}%):{' '}
                                <span className="font-semibold text-emerald-800">
                                  Rs. {lineNet.toLocaleString('en-IN')}
                                </span>
                              </div>
                            </div>
                            <div className="font-mono font-bold text-stone-900">
                              Rs. {lineSub.toLocaleString('en-IN')}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Commission Snapshot */}
                    <div className="grid grid-cols-3 gap-2 bg-emerald-50/60 border border-emerald-100 rounded-lg p-2.5 text-[11px]">
                      <div>
                        <span className="text-stone-500 block">Gross (Items Only)</span>
                        <span className="font-mono font-bold text-stone-900">
                          Rs. {subOrder.itemSubtotal.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-500 block">
                          {Math.round(subOrder.commissionRate * 100)}% Platform Fee
                        </span>
                        <span className="font-mono font-bold text-rose-700">
                          - Rs. {subOrder.commissionAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-500 block">
                          Net Earnings ({100 - Math.round(subOrder.commissionRate * 100)}%)
                        </span>
                        <span className="font-mono font-bold text-emerald-900">
                          Rs. {subOrder.sellerPayoutAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    {isPaidOut && subOrder.payoutReference && (
                      <div className="text-[11px] text-emerald-800 font-medium">
                        Settled via {subOrder.payoutMethod === 'esewa' ? 'eSewa' : 'Bank Transfer'}{' '}
                        &bull; Ref: <span className="font-mono font-bold">{subOrder.payoutReference}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-stone-600">
                      <div>
                        <span className="font-bold">Shipping to:</span>{' '}
                        {entry.shippingAddress.street}, {entry.shippingAddress.city},{' '}
                        {entry.shippingAddress.province}
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <input
                          id={trackingInputId}
                          type="text"
                          defaultValue={subOrder.courierTrackingId || ''}
                          placeholder="Courier Tracking ID (optional)"
                          className="flex-1 sm:w-56 bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1 text-xs font-mono outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const trackingEl = document.getElementById(
                              trackingInputId
                            ) as HTMLInputElement | null;
                            updateSellerSubOrderStatus(
                              entry.orderId,
                              currentSeller.id,
                              currentStatus,
                              trackingEl?.value || '',
                              'Courier tracking updated by seller'
                            );
                          }}
                          className="bg-emerald-800 hover:bg-emerald-900 text-white font-bold px-3 py-1 rounded-lg text-xs"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SELLER PROFILE & PHOTO TAB */}
      {activeTab === 'settings' && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-5 max-w-xl shadow-xs">
          <div>
            <h3 className="text-base font-bold text-stone-900">Seller Profile &amp; Photo</h3>
            <p className="text-xs text-stone-500 mt-0.5">
              This photo appears across the header, your account, and vendor hub.
            </p>
          </div>
          <div className="pb-4 border-b border-stone-100">
            <AvatarUploader label="Seller Profile Photo" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-stone-50 border border-stone-200 rounded-lg p-3">
              <div className="text-[11px] text-stone-500 font-medium">Account Name</div>
              <div className="font-bold text-stone-900 mt-0.5">
                {currentUser.fullName || currentUser.email.split('@')[0]}
              </div>
            </div>
            <div className="bg-stone-50 border border-stone-200 rounded-lg p-3">
              <div className="text-[11px] text-stone-500 font-medium">Store Name</div>
              <div className="font-bold text-stone-900 mt-0.5">{currentSeller.storeName}</div>
            </div>
            <div className="bg-stone-50 border border-stone-200 rounded-lg p-3">
              <div className="text-[11px] text-stone-500 font-medium">Email</div>
              <div className="font-bold text-stone-900 mt-0.5 truncate">{currentUser.email}</div>
            </div>
            <div className="bg-stone-50 border border-stone-200 rounded-lg p-3">
              <div className="text-[11px] text-stone-500 font-medium">Location</div>
              <div className="font-bold text-stone-900 mt-0.5">
                {currentSeller.locationCity}, {currentSeller.locationProvince}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT PRODUCT MODAL */}
      {showProductModal && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-black font-serif text-stone-900">
              {editingProductId ? 'Edit Product Listing' : 'Publish New Product to HaatBazaar'}
            </h3>

            <form onSubmit={handleSaveProduct} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Product Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Handmade Palpali Dhaka Scarf"
                  className="w-full p-2.5 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Category *</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full p-2.5 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">Brand Name</label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g. Goldstar, Apple, Local"
                    className="w-full p-2.5 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Price (NPR) *</label>
                  <input
                    type="number"
                    required
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full p-2.5 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">Discount Price (NPR)</label>
                  <input
                    type="number"
                    value={discountPrice}
                    onChange={(e) => setDiscountPrice(e.target.value ? Number(e.target.value) : '')}
                    placeholder="Optional"
                    className="w-full p-2.5 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">Stock Quantity *</label>
                  <input
                    type="number"
                    required
                    value={stock}
                    onChange={(e) => setStock(Number(e.target.value))}
                    className="w-full p-2.5 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-bold text-stone-700">Product Photos *</label>
                  <span className="text-[11px] font-medium text-stone-500">
                    {totalSelectedImages}/{MAX_PRODUCT_IMAGES} images
                  </span>
                </div>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                  multiple
                  disabled={uploadingImage || totalSelectedImages >= MAX_PRODUCT_IMAGES}
                  onChange={handleSelectImages}
                  className="w-full p-2.5 bg-stone-50 border border-stone-200 rounded-lg outline-hidden disabled:opacity-60"
                />
                <p className="mt-1 text-[11px] text-stone-400">
                  JPG, PNG, WebP, or HEIC up to 10 MB each (max {MAX_PRODUCT_IMAGES} photos, auto-optimized to ~350 KB).
                </p>

                {imageStatus && !imageError && (
                  <p className="mt-1 text-[11px] font-medium text-emerald-700" role="status">
                    {imageStatus}
                  </p>
                )}

                {(imageUrls.length > 0 || previewUrls.length > 0) && (
                  <div className="mt-3 grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                    {imageUrls.map((url, idx) => (
                      <div
                        key={`existing-${url}-${idx}`}
                        className="relative group aspect-square rounded-lg overflow-hidden border border-stone-200 bg-stone-100"
                      >
                        <img
                          src={url}
                          alt={`Product photo ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute bottom-1 left-1 bg-emerald-900/85 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                            Main
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveExistingImage(idx)}
                          disabled={uploadingImage}
                          aria-label={`Remove image ${idx + 1}`}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-stone-900/80 hover:bg-rose-600 text-white flex items-center justify-center shadow-sm transition-colors disabled:opacity-50"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}

                    {previewUrls.map((url, idx) => (
                      <div
                        key={`new-${url}`}
                        className="relative group aspect-square rounded-lg overflow-hidden border border-emerald-300 bg-stone-100"
                      >
                        <img
                          src={url}
                          alt={`Selected product preview ${imageUrls.length + idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        {imageUrls.length === 0 && idx === 0 && (
                          <span className="absolute bottom-1 left-1 bg-emerald-900/85 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                            Main
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveNewImage(idx)}
                          disabled={uploadingImage}
                          aria-label={`Remove selected image ${imageUrls.length + idx + 1}`}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-stone-900/80 hover:bg-rose-600 text-white flex items-center justify-center shadow-sm transition-colors disabled:opacity-50"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {imageError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
                    {imageError}
                  </p>
                )}
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">Detailed Description *</label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe authentic Nepali origin, features, warranty, specifications..."
                  className="w-full p-2.5 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2 bg-stone-100 text-stone-700 rounded-lg font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingImage}
                  className="px-5 py-2 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white rounded-lg font-bold"
                >
                  {uploadingImage ? 'Uploading...' : 'Save & Publish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
