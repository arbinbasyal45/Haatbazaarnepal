import React, { useState } from 'react';
import {
  Shield,
  Users,
  Store,
  Package,
  ShoppingCart,
  DollarSign,
  CheckCircle,
  XCircle,
  Plus,
  Trash2,
  Edit,
  Sliders,
  Settings,
  Tag,
  Image,
  AlertOctagon
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { ProductCategory, PromotionalBanner, Coupon, OrderStatus } from '../types';
import {
  COURIER_PARTNERS_HINT,
  FULFILLMENT_STATUS_OPTIONS,
  formatOrderStatusLabel,
  formatPaymentStatusLabel,
  isPaidStatus,
} from '../config/payments';
import {
  calculatePlatformCommissionSummary,
  getOrderSellerSubOrders,
  groupUnpaidDeliveredSubOrdersBySeller,
  groupUnpaidSubOrdersBySeller,
} from '../utils/commission';
import { UserAvatar } from '../components/UserAvatar';
import { AvatarUploader } from '../components/AvatarUploader';
import { CategoryIconTile, ProductImage } from '../components/CategoryIcon';
import { resolveCategoryIconKey } from '../utils/categoryIcons';

interface AdminDashboardProps {
  onNavigate: (view: string, data?: any) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const {
    currentUser,
    isAuthReady,
    users,
    sellers,
    products,
    orders,
    categories,
    banners,
    coupons,
    settings,
    approveSeller,
    suspendUser,
    approveProduct,
    updateOrderStatus,
    settleSellerPayout,
    verifyBankTransferPayment,
    addCategory,
    deleteCategory,
    addBanner,
    deleteBanner,
    updateSettings,
    showToast
  } = useMarketplace();

  const [activeTab, setActiveTab] = useState<
    'metrics' | 'orders' | 'payouts' | 'sellers' | 'products' | 'categories' | 'coupons' | 'banners' | 'settings' | 'users'
  >('metrics');

  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});
  const [verifyingOrderId, setVerifyingOrderId] = useState<string | null>(null);
  const [payoutMethodDrafts, setPayoutMethodDrafts] = useState<Record<string, 'bank_transfer' | 'esewa'>>({});
  const [payoutRefDrafts, setPayoutRefDrafts] = useState<Record<string, string>>({});
  const [payoutNoteDrafts, setPayoutNoteDrafts] = useState<Record<string, string>>({});
  const [settlingSellerId, setSettlingSellerId] = useState<string | null>(null);

  // Category modal
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatSlug, setNewCatSlug] = useState('');
  const [newCatImg, setNewCatImg] = useState('');

  // Banner modal
  const [showBannerModal, setShowBannerModal] = useState(false);
  const [newBannerTitle, setNewBannerTitle] = useState('');
  const [newBannerSubtitle, setNewBannerSubtitle] = useState('');
  const [newBannerBadge, setNewBannerBadge] = useState('FEATURED');
  const [newBannerImg, setNewBannerImg] = useState('');

  if (!isAuthReady) {
    return (
      <div className="container mx-auto px-4 py-16 text-center space-y-3">
        <div className="w-8 h-8 border-4 border-purple-800 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-medium text-stone-500">Checking your account session...</p>
      </div>
    );
  }

  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="container mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-stone-900">Restricted Admin Access</h2>
        <p className="text-xs text-stone-500">Only authorized platform administrators may view this console.</p>
        <button
          onClick={() => onNavigate('home')}
          className="bg-purple-900 text-white font-bold text-xs px-5 py-2.5 rounded-xl"
        >
          Return to Marketplace
        </button>
      </div>
    );
  }

  // Summary Metrics
  const totalSalesRevenue = orders.reduce((sum, o) => sum + o.totalAmount, 0);
  const totalCompletedOrders = orders.filter((o) => o.orderStatus === 'delivered').length;
  const pendingSellerApplications = sellers.filter((s) => s.status === 'pending');
  const unpaidPayoutGroups = groupUnpaidDeliveredSubOrdersBySeller(orders, sellers);
  const unpaidSellerBalances = groupUnpaidSubOrdersBySeller(orders, sellers);
  const platformCommissions = calculatePlatformCommissionSummary(orders);
  const settledSubOrders = orders.flatMap((o) =>
    getOrderSellerSubOrders(o)
      .filter((s) => s.payoutStatus === 'paid')
      .map((sub) => ({ orderNumber: o.orderNumber, sub }))
  );

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName) return;
    const slug = newCatSlug || newCatName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const iconName = resolveCategoryIconKey({ name: newCatName, slug });
    addCategory({
      name: newCatName,
      slug,
      iconName,
      imageUrl: newCatImg.trim() || undefined,
      displayOrder: categories.length + 1,
      featured: true
    });
    setNewCatName('');
    setNewCatSlug('');
    setNewCatImg('');
    setShowCategoryModal(false);
  };

  const handleCreateBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBannerTitle) return;
    addBanner({
      title: newBannerTitle,
      subtitle: newBannerSubtitle,
      badge: newBannerBadge,
      imageUrl: newBannerImg || 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=1200&q=80',
      targetLink: '/category/electronics',
      active: true,
      displayOrder: banners.length + 1
    });
    setNewBannerTitle('');
    setNewBannerSubtitle('');
    setNewBannerImg('');
    setShowBannerModal(false);
  };

  return (
    <div className="container mx-auto px-4 py-8 space-y-6">
      {/* Admin Title Header */}
      <div className="bg-gradient-to-r from-purple-950 to-indigo-950 rounded-2xl p-6 text-white flex flex-wrap items-center justify-between gap-4 shadow-lg">
        <div className="flex items-center gap-3">
          <UserAvatar
            src={currentUser.avatarUrl}
            name={currentUser.fullName}
            email={currentUser.email}
            sizeClass="w-12 h-12"
            textClass="text-base"
            bgClass="bg-purple-800 text-purple-100"
            ringClass="ring-2 ring-amber-400/60"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] bg-amber-400 text-stone-900 font-black px-2 py-0.5 rounded uppercase">
                SUPER ADMIN CONSOLE
              </span>
              <span className="text-xs text-purple-200">
                Logged in as: {currentUser.fullName} ({currentUser.email})
              </span>
            </div>
            <h1 className="text-2xl font-black font-serif mt-1">HaatBazaar Master Admin</h1>
          </div>
        </div>
      </div>

      {/* High-level Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <span className="text-[11px] text-stone-500 font-medium">Total Customers</span>
          <div className="text-xl font-black font-serif text-stone-900 mt-1">
            {users.filter((u) => u.role === 'customer').length}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <span className="text-[11px] text-stone-500 font-medium">Active Sellers</span>
          <div className="text-xl font-black font-serif text-emerald-800 mt-1">
            {sellers.length}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <span className="text-[11px] text-stone-500 font-medium">Total Products</span>
          <div className="text-xl font-black font-serif text-stone-900 mt-1">
            {products.length}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <span className="text-[11px] text-stone-500 font-medium">Total Orders</span>
          <div className="text-xl font-black font-serif text-stone-900 mt-1">
            {orders.length}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <span className="text-[11px] text-stone-500 font-medium">Total GMV Sales</span>
          <div className="text-base sm:text-lg font-black font-serif text-purple-900 mt-1 truncate">
            Rs. {totalSalesRevenue.toLocaleString('en-IN')}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <span className="text-[11px] text-stone-500 font-medium">Categories</span>
          <div className="text-xl font-black font-serif text-stone-900 mt-1">
            {categories.length}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-stone-200 overflow-x-auto text-xs font-bold text-stone-600 gap-2">
        {(
          [
            ['metrics', 'System Overview'],
            ['orders', `Orders (${orders.length})`],
            ['payouts', `Commissions & Payouts (${unpaidPayoutGroups.length})`],
            ['sellers', `Sellers (${sellers.length})`],
            ['products', `Products (${products.length})`],
            ['categories', `Categories (${categories.length})`],
            ['banners', `Banners (${banners.length})`],
            ['coupons', `Coupons (${coupons.length})`],
            ['users', `User Management (${users.length})`],
            ['settings', 'Payment & Platform Settings']
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`pb-3 px-3 transition-colors border-b-2 whitespace-nowrap ${
              activeTab === key ? 'border-purple-800 text-purple-950 font-black' : 'border-transparent hover:text-stone-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* COMMISSIONS & PAYOUTS VIEW (10% Platform Commission & Manual Seller Settlements) */}
      {activeTab === 'payouts' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-stone-900">
                Commissions &amp; Payouts (10% Platform Commission)
              </h3>
              <p className="text-[11px] text-stone-500">
                10% commission applies to item subtotals only (excluding delivery fees). Snapshots are locked at checkout so later rate edits never rewrite past orders.
              </p>
            </div>
          </div>

          {/* 4-Card Platform Commission Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
              <span className="text-[11px] text-stone-500 font-medium">Total Gross Sales (Items)</span>
              <div className="text-xl font-black font-serif text-stone-900 mt-1">
                Rs. {platformCommissions.totalGrossSales.toLocaleString('en-IN')}
              </div>
              <span className="text-[10px] text-stone-400">
                {platformCommissions.subOrderCount} active sub-order(s)
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-xs">
              <span className="text-[11px] text-purple-800 font-bold">Total Platform Revenue (10%)</span>
              <div className="text-xl font-black font-serif text-purple-900 mt-1">
                Rs. {platformCommissions.totalPlatformRevenue.toLocaleString('en-IN')}
              </div>
              <span className="text-[10px] text-stone-500">
                Locked from checkout snapshots
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
              <span className="text-[11px] text-stone-500 font-medium">Total Seller Earnings (90%)</span>
              <div className="text-xl font-black font-serif text-emerald-800 mt-1">
                Rs. {platformCommissions.totalSellerEarnings.toLocaleString('en-IN')}
              </div>
              <span className="text-[10px] text-emerald-700 font-semibold">
                Paid out: Rs. {platformCommissions.totalPaidOut.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-amber-200 shadow-xs">
              <span className="text-[11px] text-amber-900 font-bold">Unpaid Seller Balances</span>
              <div className="text-xl font-black font-serif text-stone-900 mt-1">
                Rs. {platformCommissions.totalUnpaidBalance.toLocaleString('en-IN')}
              </div>
              <span className="text-[10px] text-stone-500">
                Ready (delivered): Rs. {platformCommissions.totalDeliveredUnpaidBalance.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* All Unpaid Seller Balances Grouped by Seller */}
          {unpaidSellerBalances.length > 0 && (
            <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
              <div className="px-4 py-3 border-b border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-stone-900">
                  Unpaid Balances Grouped by Seller
                </h4>
                <span className="text-[10px] text-stone-500">
                  Includes delivered &amp; in-progress sub-orders (excludes cancelled)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50/70 text-stone-600 font-bold border-b border-stone-100">
                    <tr>
                      <th className="p-3">Seller Store</th>
                      <th className="p-3">Sub-Orders</th>
                      <th className="p-3 text-right">Gross Items</th>
                      <th className="p-3 text-right">10% Fee</th>
                      <th className="p-3 text-right">In Progress</th>
                      <th className="p-3 text-right">Ready (Delivered)</th>
                      <th className="p-3 text-right">Total Unpaid</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {unpaidSellerBalances.map((row) => (
                      <tr key={row.sellerId} className="hover:bg-stone-50">
                        <td className="p-3 font-bold text-stone-900">{row.sellerStoreName}</td>
                        <td className="p-3 text-stone-600">{row.unpaidSubOrderCount}</td>
                        <td className="p-3 text-right font-mono text-stone-800">
                          Rs. {row.grossSales.toLocaleString('en-IN')}
                        </td>
                        <td className="p-3 text-right font-mono text-purple-800">
                          Rs. {row.commissionTotal.toLocaleString('en-IN')}
                        </td>
                        <td className="p-3 text-right font-mono text-stone-600">
                          Rs. {row.inProgressUnpaid.toLocaleString('en-IN')}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-emerald-800">
                          Rs. {row.deliveredUnpaid.toLocaleString('en-IN')}
                        </td>
                        <td className="p-3 text-right font-mono font-black text-stone-900">
                          Rs. {row.totalUnpaid.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="pt-1">
            <h4 className="text-xs font-bold text-stone-900">
              Manual Settlement Queue (Delivered Unpaid Sub-Orders)
            </h4>
            <p className="text-[11px] text-stone-500">
              Record Nabil Bank Transfer or eSewa payout references and mark delivered balances paid.
            </p>
          </div>

          {unpaidPayoutGroups.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-xs text-stone-400">
              All delivered seller sub-orders are settled.
            </div>
          ) : (
            <div className="space-y-4">
              {unpaidPayoutGroups.map((group) => {
                const method = payoutMethodDrafts[group.sellerId] || 'bank_transfer';
                const reference = payoutRefDrafts[group.sellerId] || '';
                const note = payoutNoteDrafts[group.sellerId] || '';
                const isSettling = settlingSellerId === group.sellerId;

                return (
                  <div
                    key={group.sellerId}
                    className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-xs text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 pb-3">
                      <div className="space-y-1">
                        <div className="font-black text-sm text-stone-900">
                          {group.sellerStoreName}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {group.items.length} delivered sub-order(s):{' '}
                          {group.items.map((it) => `#${it.orderNumber}`).join(', ')}
                        </div>
                        {group.seller?.bankDetails?.accountNumber && (
                          <div className="text-[11px] text-stone-600 bg-stone-50 border border-stone-200 rounded-lg px-2.5 py-1.5 mt-1 inline-block">
                            <strong>{group.seller.bankDetails.bankName}</strong> &bull;{' '}
                            {group.seller.bankDetails.accountName} &bull;{' '}
                            <span className="font-mono font-bold">
                              {group.seller.bankDetails.accountNumber}
                            </span>{' '}
                            ({group.seller.bankDetails.branch})
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-right">
                        <div>
                          <span className="text-[10px] text-stone-500 block">Gross</span>
                          <span className="font-mono font-bold text-stone-900">
                            Rs. {group.grossSales.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-stone-500 block">10% Fee</span>
                          <span className="font-mono font-bold text-purple-800">
                            Rs. {group.commissionTotal.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-stone-500 block">Net Due</span>
                          <span className="font-mono font-black text-emerald-800 text-sm">
                            Rs. {group.netPayoutDue.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={method}
                        onChange={(e) =>
                          setPayoutMethodDrafts((prev) => ({
                            ...prev,
                            [group.sellerId]: e.target.value as 'bank_transfer' | 'esewa',
                          }))
                        }
                        className="bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-2 text-xs font-bold text-stone-800"
                      >
                        <option value="bank_transfer">Nabil Bank Transfer</option>
                        <option value="esewa">eSewa</option>
                      </select>

                      <input
                        type="text"
                        value={reference}
                        onChange={(e) =>
                          setPayoutRefDrafts((prev) => ({
                            ...prev,
                            [group.sellerId]: e.target.value,
                          }))
                        }
                        placeholder="Settlement reference / Txn ID *"
                        className="flex-1 min-w-[200px] bg-stone-50 border border-stone-300 rounded-lg px-3 py-2 text-xs font-mono outline-hidden"
                      />

                      <input
                        type="text"
                        value={note}
                        onChange={(e) =>
                          setPayoutNoteDrafts((prev) => ({
                            ...prev,
                            [group.sellerId]: e.target.value,
                          }))
                        }
                        placeholder="Optional note"
                        className="min-w-[160px] bg-stone-50 border border-stone-300 rounded-lg px-3 py-2 text-xs outline-hidden"
                      />

                      <button
                        type="button"
                        disabled={isSettling || !reference.trim()}
                        onClick={async () => {
                          setSettlingSellerId(group.sellerId);
                          const ok = await settleSellerPayout({
                            sellerId: group.sellerId,
                            targets: group.items.map((it) => ({
                              orderId: it.orderId,
                              subOrderId: it.subOrderId,
                            })),
                            method,
                            reference,
                            note,
                          });
                          setSettlingSellerId(null);
                          if (ok) {
                            setPayoutRefDrafts((prev) => ({ ...prev, [group.sellerId]: '' }));
                            setPayoutNoteDrafts((prev) => ({ ...prev, [group.sellerId]: '' }));
                          }
                        }}
                        className="bg-emerald-800 hover:bg-emerald-900 text-white font-bold px-4 py-2 rounded-lg text-xs disabled:opacity-50"
                      >
                        {isSettling ? 'Saving...' : 'Mark Settled & Paid'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {settledSubOrders.length > 0 && (
            <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3 shadow-xs text-xs">
              <h4 className="font-bold text-stone-900">Recent Completed Settlements</h4>
              <div className="divide-y divide-stone-100">
                {settledSubOrders.map(({ orderNumber, sub }) => (
                  <div
                    key={`${orderNumber}-${sub.id}`}
                    className="py-2 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-bold text-stone-900">{sub.sellerStoreName}</span>
                      <span className="text-stone-400 ml-2 font-mono">#{orderNumber}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-stone-600">
                        {sub.payoutMethod === 'esewa' ? 'eSewa' : 'Bank'} &bull;{' '}
                        {sub.payoutReference || 'Settled'}
                      </span>
                      <span className="font-mono font-bold text-emerald-800">
                        Rs. {sub.sellerPayoutAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ORDERS MANAGEMENT */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-stone-900">Marketplace Orders &amp; Payment Verification</h3>
            <span className="text-[11px] text-stone-500">
              Courier tracking ({COURIER_PARTNERS_HINT})
            </span>
          </div>

          {orders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-xs text-stone-400">
              No marketplace orders yet.
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((ord) => {
                const isPaid = isPaidStatus(ord.paymentStatus);
                const needsBankVerification = ord.paymentMethod === 'bank_transfer' && !isPaid;
                const currentStatus =
                  (ord.paymentDetails?.fulfillmentStatus as OrderStatus | undefined) ||
                  ord.orderStatus;
                const trackingValue =
                  trackingDrafts[ord.id] ?? ord.paymentDetails?.courierTrackingId ?? '';

                return (
                  <div
                    key={ord.id}
                    className="bg-white rounded-xl border border-stone-200 p-4 space-y-3 shadow-xs text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 pb-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-black text-stone-900">
                            #{ord.orderNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 font-bold uppercase text-[10px]">
                            {ord.paymentMethod.replace(/_/g, ' ')}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                              isPaid
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {formatPaymentStatusLabel(
                              ord.paymentDetails?.pendingStatusNote && ord.paymentStatus === 'pending'
                                ? ord.paymentDetails.pendingStatusNote
                                : ord.paymentStatus
                            )}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-900 font-bold uppercase text-[10px]">
                            {formatOrderStatusLabel(currentStatus)}
                          </span>
                        </div>
                        <div className="text-stone-500">
                          {ord.customerName} ({ord.customerPhone}) &bull;{' '}
                          <span className="font-mono font-bold text-stone-900">
                            Rs. {ord.totalAmount.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="text-stone-500">
                          {ord.shippingAddress.street}, {ord.shippingAddress.city},{' '}
                          {ord.shippingAddress.province}
                        </div>
                      </div>

                      {needsBankVerification && (
                        <button
                          type="button"
                          disabled={verifyingOrderId === ord.id}
                          onClick={async () => {
                            setVerifyingOrderId(ord.id);
                            await verifyBankTransferPayment(ord.id);
                            setVerifyingOrderId(null);
                          }}
                          className="bg-emerald-800 hover:bg-emerald-900 text-white font-bold px-3.5 py-2 rounded-lg text-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>
                            {verifyingOrderId === ord.id ? 'Verifying...' : 'Verify Payment'}
                          </span>
                        </button>
                      )}
                    </div>

                    {(ord.paymentDetails?.referenceCode ||
                      ord.paymentDetails?.pidx ||
                      ord.paymentDetails?.screenshotNote) && (
                      <div className="bg-stone-50 rounded-lg p-2.5 border border-stone-200 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-stone-700">
                        {ord.paymentDetails.referenceCode && (
                          <div>
                            <span className="font-bold">Ref / Deposit ID:</span>{' '}
                            <span className="font-mono">{ord.paymentDetails.referenceCode}</span>
                          </div>
                        )}
                        {ord.paymentDetails.pidx && (
                          <div>
                            <span className="font-bold">Khalti pidx:</span>{' '}
                            <span className="font-mono">{ord.paymentDetails.pidx}</span>
                          </div>
                        )}
                        {ord.paymentDetails.screenshotNote && (
                          <div>
                            <span className="font-bold">Transfer Note:</span>{' '}
                            <span>{ord.paymentDetails.screenshotNote}</span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="text-stone-500 font-semibold">Fulfillment Status:</label>
                      <select
                        value={
                          FULFILLMENT_STATUS_OPTIONS.some((o) => o.value === currentStatus)
                            ? currentStatus
                            : 'pending_confirmation'
                        }
                        onChange={(e) =>
                          updateOrderStatus(
                            ord.id,
                            e.target.value as OrderStatus,
                            `Admin marked as ${e.target.value}`,
                            trackingValue
                          )
                        }
                        className="bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-stone-800"
                      >
                        {FULFILLMENT_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        value={trackingValue}
                        onChange={(e) =>
                          setTrackingDrafts((prev) => ({ ...prev, [ord.id]: e.target.value }))
                        }
                        placeholder="Courier Tracking ID (optional)"
                        className="flex-1 min-w-[200px] bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs font-mono outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateOrderStatus(
                            ord.id,
                            currentStatus,
                            'Courier tracking updated by admin',
                            trackingValue
                          )
                        }
                        className="bg-purple-900 hover:bg-purple-950 text-white font-bold px-3 py-1.5 rounded-lg text-xs"
                      >
                        Save Tracking
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SELLERS MANAGEMENT */}
      {activeTab === 'sellers' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-stone-900">Registered Vendor Stores</h3>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 text-stone-700 font-bold border-b border-stone-200">
                <tr>
                  <th className="p-3">Store Name</th>
                  <th className="p-3">PAN / Tax ID</th>
                  <th className="p-3">Location</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Rating</th>
                  <th className="p-3 text-right">Moderation Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {sellers.map((s) => (
                  <tr key={s.id} className="hover:bg-stone-50">
                    <td className="p-3 font-bold text-stone-900">
                      <div>{s.storeName}</div>
                      <div className="text-[10px] text-stone-400 font-normal">{s.email}</div>
                    </td>
                    <td className="p-3 font-mono text-stone-700">{s.panNumber}</td>
                    <td className="p-3 text-stone-600">
                      {s.locationCity}, {s.locationProvince}
                    </td>
                    <td className="p-3">
                      <span
                        className={`font-bold px-2 py-0.5 rounded text-[10px] uppercase ${
                          s.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="p-3 font-bold text-amber-600">{s.rating} ★</td>
                    <td className="p-3 text-right space-x-2">
                      {s.status !== 'approved' ? (
                        <button
                          onClick={() => approveSeller(s.id, true)}
                          className="bg-emerald-800 text-white font-bold px-2.5 py-1 rounded text-[11px]"
                        >
                          Approve
                        </button>
                      ) : (
                        <button
                          onClick={() => approveSeller(s.id, false)}
                          className="bg-rose-100 text-rose-800 font-bold px-2.5 py-1 rounded text-[11px]"
                        >
                          Suspend
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PRODUCTS MODERATION */}
      {activeTab === 'products' && (
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-stone-900">Marketplace Product Catalog Moderation</h3>
          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 text-stone-700 font-bold border-b border-stone-200">
                <tr>
                  <th className="p-3">Product</th>
                  <th className="p-3">Vendor</th>
                  <th className="p-3">Price (NPR)</th>
                  <th className="p-3">Stock</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Approval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-stone-50">
                    <td className="p-3 flex items-center gap-2">
                      <div className="w-9 h-9 rounded overflow-hidden border border-stone-200 bg-stone-50 shrink-0">
                        <ProductImage
                          images={p.images}
                          alt={p.title}
                          categoryName={p.categoryName}
                          className="w-full h-full object-cover"
                          placeholderClassName="w-full h-full bg-stone-50 flex items-center justify-center"
                          iconContainerSize="sm"
                        />
                      </div>
                      <span className="font-bold text-stone-900 truncate max-w-xs">{p.title}</span>
                    </td>
                    <td className="p-3 text-stone-600">{p.sellerStoreName}</td>
                    <td className="p-3 font-mono font-bold text-stone-900">
                      Rs. {(p.discountPrice || p.price).toLocaleString('en-IN')}
                    </td>
                    <td className="p-3">{p.stock}</td>
                    <td className="p-3">
                      <span
                        className={`font-bold px-2 py-0.5 rounded text-[10px] uppercase ${
                          p.approvalStatus === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {p.approvalStatus}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      {p.approvalStatus === 'approved' ? (
                        <button
                          onClick={() => approveProduct(p.id, false)}
                          className="text-rose-600 hover:underline font-bold"
                        >
                          Reject
                        </button>
                      ) : (
                        <button
                          onClick={() => approveProduct(p.id, true)}
                          className="text-emerald-700 hover:underline font-bold"
                        >
                          Approve
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CATEGORIES MANAGEMENT */}
      {activeTab === 'categories' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-stone-900">Categories Architecture</h3>
            <button
              onClick={() => setShowCategoryModal(true)}
              className="bg-purple-900 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Category</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 items-stretch">
            {categories.map((c) => (
              <div
                key={c.id}
                className="group h-full bg-white p-3 rounded-xl border border-stone-200 flex items-center justify-between gap-2 text-xs shadow-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CategoryIconTile
                    name={c.name}
                    slug={c.slug}
                    iconName={c.iconName}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-stone-900 truncate">{c.name}</div>
                    <div className="text-[10px] text-stone-400 truncate">slug: {c.slug}</div>
                  </div>
                </div>
                <button
                  onClick={() => deleteCategory(c.id)}
                  className="text-stone-300 hover:text-rose-600 p-1 shrink-0"
                  title="Delete Category"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Add Category Modal */}
          {showCategoryModal && (
            <div className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
              <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3 shadow-xl text-xs">
                <h4 className="font-bold text-sm text-stone-900">Add New Marketplace Category</h4>
                <form onSubmit={handleCreateCategory} className="space-y-3">
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">Category Name</label>
                    <input
                      type="text"
                      required
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="e.g. Traditional Musical Instruments"
                      className="w-full p-2 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                    />
                  </div>
                  <div className="flex items-center gap-3 p-2.5 rounded-xl bg-stone-50 border border-stone-200">
                    <CategoryIconTile
                      name={newCatName}
                      slug={newCatSlug}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-stone-800 truncate">
                        {newCatName.trim() || 'Category Icon Preview'}
                      </div>
                      <div className="text-[10px] text-stone-500">
                        Matched icon updates automatically from category name.
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">
                      Optional Reference Image URL
                    </label>
                    <input
                      type="url"
                      value={newCatImg}
                      onChange={(e) => setNewCatImg(e.target.value)}
                      placeholder="Optional — leave blank to use unified icon"
                      className="w-full p-2 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowCategoryModal(false)}
                      className="px-3 py-1.5 bg-stone-100 rounded-lg font-bold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-purple-900 text-white rounded-lg font-bold"
                    >
                      Create
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* BANNERS MANAGEMENT */}
      {activeTab === 'banners' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-stone-900">Homepage Hero Banners</h3>
            <button
              onClick={() => setShowBannerModal(true)}
              className="bg-purple-900 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Banner</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {banners.map((b) => (
              <div key={b.id} className="bg-white rounded-xl border border-stone-200 overflow-hidden shadow-xs">
                <img src={b.imageUrl} alt="" className="w-full h-32 object-cover" />
                <div className="p-4 space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[9px] bg-amber-400 text-stone-900 font-extrabold px-1.5 py-0.5 rounded uppercase">
                        {b.badge}
                      </span>
                      <h4 className="font-bold text-sm text-stone-900 mt-1">{b.title}</h4>
                      <p className="text-xs text-stone-500">{b.subtitle}</p>
                    </div>
                    <button
                      onClick={() => deleteBanner(b.id)}
                      className="text-stone-400 hover:text-rose-600 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Add Banner Modal */}
          {showBannerModal && (
            <div className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
              <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3 shadow-xl text-xs">
                <h4 className="font-bold text-sm text-stone-900">Add Homepage Banner</h4>
                <form onSubmit={handleCreateBanner} className="space-y-3">
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">Banner Title</label>
                    <input
                      type="text"
                      required
                      value={newBannerTitle}
                      onChange={(e) => setNewBannerTitle(e.target.value)}
                      placeholder="e.g. New Year Mega Clearance"
                      className="w-full p-2 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">Subtitle</label>
                    <input
                      type="text"
                      value={newBannerSubtitle}
                      onChange={(e) => setNewBannerSubtitle(e.target.value)}
                      placeholder="Up to 40% OFF"
                      className="w-full p-2 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">Image URL</label>
                    <input
                      type="url"
                      value={newBannerImg}
                      onChange={(e) => setNewBannerImg(e.target.value)}
                      placeholder="https://..."
                      className="w-full p-2 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowBannerModal(false)}
                      className="px-3 py-1.5 bg-stone-100 rounded-lg font-bold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-purple-900 text-white rounded-lg font-bold"
                    >
                      Publish Banner
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PLATFORM SETTINGS & PAYMENTS CONFIG */}
      {activeTab === 'settings' && (
        <div className="space-y-6 max-w-2xl">
          <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs">
            <AvatarUploader
              label="Admin Profile Photo"
              accentColorClass="bg-purple-900 hover:bg-purple-950"
            />
          </div>
          <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4 shadow-xs">
            <h3 className="text-base font-bold text-stone-900">
              Payment Gateways &amp; Platform Settings
            </h3>
            <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-stone-700 mb-1">
                eSewa Merchant Code (Sandbox / Live)
              </label>
              <input
                type="text"
                value={settings.esewaMerchantCode}
                onChange={(e) => updateSettings({ esewaMerchantCode: e.target.value })}
                className="w-full p-2 bg-stone-50 border border-stone-200 rounded-lg outline-hidden font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1">
                Khalti Public Key (Sandbox / Live)
              </label>
              <input
                type="text"
                value={settings.khaltiPublicKey}
                onChange={(e) => updateSettings({ khaltiPublicKey: e.target.value })}
                className="w-full p-2 bg-stone-50 border border-stone-200 rounded-lg outline-hidden font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  Default Delivery Fee (NPR)
                </label>
                <input
                  type="number"
                  value={settings.defaultDeliveryFee}
                  onChange={(e) => updateSettings({ defaultDeliveryFee: Number(e.target.value) })}
                  className="w-full p-2 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  Free Delivery Threshold (NPR)
                </label>
                <input
                  type="number"
                  value={settings.freeDeliveryThreshold}
                  onChange={(e) => updateSettings({ freeDeliveryThreshold: Number(e.target.value) })}
                  className="w-full p-2 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1">
                Announcement Top Bar Text
              </label>
              <input
                type="text"
                value={settings.announcementText || ''}
                onChange={(e) => updateSettings({ announcementText: e.target.value })}
                className="w-full p-2 bg-stone-50 border border-stone-200 rounded-lg outline-hidden"
              />
            </div>
            </div>
          </div>
        </div>
      )}

      {/* USER MANAGEMENT */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-stone-900">User Account Controls</h3>
          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 text-stone-700 font-bold border-b border-stone-200">
                <tr>
                  <th className="p-3">User</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Account Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-stone-50">
                    <td className="p-3">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          src={u.avatarUrl}
                          name={u.fullName}
                          email={u.email}
                          sizeClass="w-8 h-8"
                          textClass="text-xs"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-stone-900 truncate">{u.fullName}</div>
                          <div className="text-[10px] text-stone-400 truncate">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3 uppercase font-bold text-[10px]">{u.role}</td>
                    <td className="p-3">
                      <span
                        className={`font-bold px-2 py-0.5 rounded text-[10px] uppercase ${
                          u.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      {u.role !== 'admin' && (
                        <button
                          onClick={() => suspendUser(u.id, u.status === 'active')}
                          className="font-bold text-rose-600 hover:underline"
                        >
                          {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* OVERVIEW METRICS */}
      {activeTab === 'metrics' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-stone-200 space-y-4 shadow-xs">
            <h4 className="font-bold text-sm text-stone-900">Recent Marketplace Orders</h4>
            <div className="space-y-2 text-xs">
              {orders.slice(0, 5).map((o) => (
                <div
                  key={o.id}
                  className="p-3 bg-stone-50 rounded-xl flex items-center justify-between"
                >
                  <div>
                    <span className="font-mono font-bold text-stone-900">#{o.orderNumber}</span>
                    <div className="text-[11px] text-stone-500">
                      {o.customerName} &bull; {o.paymentMethod.toUpperCase()}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="font-mono font-black text-stone-900">
                      Rs. {o.totalAmount.toLocaleString('en-IN')}
                    </span>
                    <div className="text-[10px] text-emerald-800 font-bold uppercase">
                      {o.orderStatus}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-stone-200 space-y-4 shadow-xs">
            <h4 className="font-bold text-sm text-stone-900">Nepali Platform Architecture</h4>
            <div className="space-y-2 text-xs text-stone-600">
              <div className="p-2.5 bg-emerald-50 text-emerald-950 rounded-lg">
                <strong>eSewa &amp; Khalti Ready:</strong> Instant verified payment callbacks configured with merchant sandbox parameters.
              </div>
              <div className="p-2.5 bg-stone-50 rounded-lg">
                <strong>7 Provinces Supported:</strong> Real-time regional address mapping for Bagmati, Gandaki, Koshi, Lumbini, Madhesh, Karnali &amp; Sudurpashchim.
              </div>
              <div className="p-2.5 bg-purple-50 text-purple-950 rounded-lg">
                <strong>Multi-Vendor RBAC:</strong> Strict boundary separation between Customers, Verified Sellers, and Master Administrators.
              </div>
              <div className="p-2.5 bg-amber-50 text-amber-950 rounded-lg flex items-center justify-between gap-2">
                <div>
                  <strong>10% Platform Commission:</strong>{' '}
                  Rs. {platformCommissions.totalPlatformRevenue.toLocaleString('en-IN')} revenue &bull;{' '}
                  Rs. {platformCommissions.totalUnpaidBalance.toLocaleString('en-IN')} unpaid seller balance
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('payouts')}
                  className="text-purple-900 font-bold hover:underline shrink-0"
                >
                  Open Payouts
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
