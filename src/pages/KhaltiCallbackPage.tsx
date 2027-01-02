import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, ArrowRight, ShoppingBag } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import {
  clearPendingKhaltiSession,
  getPendingKhaltiSession,
  isKhaltiPaymentCompleted,
  lookupKhaltiPayment,
} from '../lib/khalti';

interface KhaltiCallbackPageProps {
  onNavigate: (view: string, data?: any) => void;
}

export const KhaltiCallbackPage: React.FC<KhaltiCallbackPageProps> = ({ onNavigate }) => {
  const { isAuthReady, confirmKhaltiPayment } = useMarketplace();
  const [status, setStatus] = useState<'verifying' | 'confirmed' | 'error'>('verifying');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [orderRef, setOrderRef] = useState<string>('');
  const [pidxRef, setPidxRef] = useState<string>('');
  const [transactionId, setTransactionId] = useState<string>('');
  const [totalAmount, setTotalAmount] = useState<string>('');
  const processedRef = useRef(false);

  useEffect(() => {
    if (!isAuthReady || processedRef.current) return;
    processedRef.current = true;

    const verify = async () => {
      const params = new URLSearchParams(window.location.search);
      const pidx = params.get('pidx')?.trim() || '';
      const queryStatus = params.get('status')?.trim() || '';
      const purchaseOrderId = params.get('purchase_order_id')?.trim() || '';
      const queryTxId = params.get('transaction_id')?.trim() || '';

      const pending = getPendingKhaltiSession();
      const resolvedPidx = pidx || pending?.pidx || '';
      setPidxRef(resolvedPidx);

      if (!resolvedPidx) {
        setStatus('error');
        setErrorMessage('Missing Khalti payment reference (pidx) in the callback URL.');
        return;
      }

      try {
        const lookup = await lookupKhaltiPayment(resolvedPidx);
        const finalTxId = lookup.transaction_id || queryTxId || '';
        setTransactionId(finalTxId);
        if (typeof lookup.total_amount === 'number' && Number.isFinite(lookup.total_amount)) {
          setTotalAmount((lookup.total_amount / 100).toFixed(2));
        }

        if (!isKhaltiPaymentCompleted(lookup.status)) {
          setStatus('error');
          setErrorMessage(
            `Khalti payment status is "${lookup.status || queryStatus || 'Unknown'}". Payment was not completed.`
          );
          return;
        }

        const orderId = purchaseOrderId || pending?.orderId || '';
        if (!orderId) {
          setStatus('error');
          setErrorMessage('Verified Khalti payment, but could not match it to a HaatBazaar order.');
          return;
        }

        const updated = await confirmKhaltiPayment({
          orderId,
          pidx: resolvedPidx,
          transactionId: finalTxId || null,
          totalAmountPaisa: lookup.total_amount,
        });
        clearPendingKhaltiSession();
        setOrderRef(updated?.orderNumber || pending?.orderNumber || orderId);
        setStatus('confirmed');
      } catch (err: any) {
        setStatus('error');
        setErrorMessage(err?.message || 'Unable to verify Khalti payment.');
      }
    };

    void verify();
  }, [isAuthReady, confirmKhaltiPayment]);

  if (status === 'verifying') {
    return (
      <div className="container mx-auto px-4 py-16 max-w-lg text-center space-y-4">
        <div className="w-12 h-12 border-4 border-purple-800 border-t-transparent rounded-full animate-spin mx-auto" />
        <h2 className="text-xl font-black font-serif text-stone-900">
          Verifying Your Khalti Payment...
        </h2>
        <p className="text-xs text-stone-500">
          Checking transaction status with Khalti ePayment v2 and confirming your order.
        </p>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="container mx-auto px-4 py-14 max-w-lg">
        <div className="bg-white rounded-3xl border border-rose-200 p-8 text-center space-y-5 shadow-md">
          <div className="w-14 h-14 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-2xl font-black font-serif text-stone-900">
              Khalti Payment Not Completed
            </h2>
            <p className="text-xs text-rose-700 mt-2 leading-relaxed">{errorMessage}</p>
          </div>
          {pidxRef && (
            <div className="bg-stone-50 rounded-xl p-3 border border-stone-200 text-xs">
              <span className="text-stone-500">Khalti pidx: </span>
              <span className="font-mono font-bold text-stone-900 break-all">{pidxRef}</span>
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('cart')}
              className="flex-1 bg-purple-800 hover:bg-purple-900 text-white font-bold py-3 rounded-xl text-xs transition-colors"
            >
              Return to Cart
            </button>
            <button
              type="button"
              onClick={() => onNavigate('customer-dashboard')}
              className="flex-1 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold py-3 rounded-xl text-xs transition-colors"
            >
              View My Orders
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-14 max-w-2xl">
      <div className="bg-white rounded-3xl border border-stone-200 p-8 text-center space-y-6 shadow-lg">
        <div className="w-16 h-16 rounded-full bg-purple-100 text-purple-800 flex items-center justify-center mx-auto ring-8 ring-purple-50">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <div>
          <span className="text-[11px] font-black uppercase tracking-wider text-purple-800 bg-purple-50 px-3 py-1 rounded-full">
            ORDER CONFIRMED &bull; PAID VIA KHALTI
          </span>
          <h1 className="text-2xl sm:text-3xl font-black font-serif text-stone-900 mt-3">
            Dhanyabad! Your payment is complete.
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            Your transaction has been verified with Khalti ePayment v2.
          </p>
        </div>

        <div className="bg-stone-50 rounded-2xl p-5 border border-stone-200 text-left text-xs space-y-3">
          <div className="flex justify-between items-center border-b border-stone-200 pb-2">
            <span className="text-stone-500 font-medium">Order ID</span>
            <span className="font-mono font-bold text-stone-900">{orderRef}</span>
          </div>
          <div className="flex justify-between items-center border-b border-stone-200 pb-2 gap-3">
            <span className="text-stone-500 font-medium shrink-0">Khalti pidx</span>
            <span className="font-mono font-bold text-purple-800 break-all text-right">
              {pidxRef}
            </span>
          </div>
          {transactionId && (
            <div className="flex justify-between items-center border-b border-stone-200 pb-2">
              <span className="text-stone-500 font-medium">Transaction ID</span>
              <span className="font-mono font-bold text-stone-900">{transactionId}</span>
            </div>
          )}
          {totalAmount && (
            <div className="flex justify-between items-center border-b border-stone-200 pb-2">
              <span className="text-stone-500 font-medium">Amount Paid</span>
              <span className="font-mono font-black text-stone-900">Rs. {totalAmount}</span>
            </div>
          )}
          <div className="flex justify-between items-center">
            <span className="text-stone-500 font-medium">Payment Status</span>
            <span className="bg-emerald-100 text-emerald-900 font-bold px-2.5 py-0.5 rounded text-[10px]">
              PAID
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('customer-dashboard')}
            className="flex-1 bg-purple-800 hover:bg-purple-900 text-white font-bold py-3 rounded-xl text-xs transition-colors flex items-center justify-center gap-2"
          >
            <span>Track Order</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex-1 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold py-3 rounded-xl text-xs transition-colors flex items-center justify-center gap-2"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Continue Shopping</span>
          </button>
        </div>
      </div>
    </div>
  );
};
