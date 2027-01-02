import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, ArrowRight, ShoppingBag } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import {
  clearPendingEsewaSession,
  decodeAndVerifyEsewaResponse,
  extractOrderIdFromTransactionUuid,
  getPendingEsewaSession,
} from '../lib/esewa';

interface PaymentSuccessPageProps {
  onNavigate: (view: string, data?: any) => void;
}

export const PaymentSuccessPage: React.FC<PaymentSuccessPageProps> = ({ onNavigate }) => {
  const { isAuthReady, confirmEsewaPayment } = useMarketplace();
  const [status, setStatus] = useState<'verifying' | 'confirmed' | 'error'>('verifying');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [orderRef, setOrderRef] = useState<string>('');
  const [transactionCode, setTransactionCode] = useState<string>('');
  const [totalAmount, setTotalAmount] = useState<string>('');
  const processedRef = useRef(false);

  useEffect(() => {
    if (!isAuthReady || processedRef.current) return;
    processedRef.current = true;

    const verify = async () => {
      const params = new URLSearchParams(window.location.search);
      const dataParam = params.get('data');

      if (!dataParam) {
        setStatus('error');
        setErrorMessage('Missing eSewa confirmation data in the callback URL.');
        return;
      }

      const result = await decodeAndVerifyEsewaResponse(dataParam);
      if (!result.valid || !result.complete || !result.data) {
        setStatus('error');
        setErrorMessage(result.reason || 'Payment verification failed.');
        return;
      }

      const pending = getPendingEsewaSession();
      const txUuid = String(result.data.transaction_uuid || pending?.transactionUuid || '');
      const txCode = String(result.data.transaction_code || '');
      const amountDisplay = String(result.data.total_amount ?? pending?.totalAmount ?? '');
      const orderId = extractOrderIdFromTransactionUuid(txUuid) || pending?.orderId || '';

      setTransactionCode(txCode);
      setTotalAmount(amountDisplay);

      if (!orderId) {
        setStatus('error');
        setErrorMessage('Verified payment, but could not match it to a HaatBazaar order.');
        return;
      }

      try {
        const updated = await confirmEsewaPayment({
          orderId,
          transactionUuid: txUuid,
          transactionCode: txCode,
          totalAmount: amountDisplay,
        });
        clearPendingEsewaSession();
        setOrderRef(updated?.orderNumber || pending?.orderNumber || orderId);
        setStatus('confirmed');
      } catch (err: any) {
        setStatus('error');
        setErrorMessage(err?.message || 'Unable to update order payment status.');
      }
    };

    void verify();
  }, [isAuthReady, confirmEsewaPayment]);

  if (status === 'verifying') {
    return (
      <div className="container mx-auto px-4 py-16 max-w-lg text-center space-y-4">
        <div className="w-12 h-12 border-4 border-emerald-800 border-t-transparent rounded-full animate-spin mx-auto" />
        <h2 className="text-xl font-black font-serif text-stone-900">
          Verifying Your eSewa Payment...
        </h2>
        <p className="text-xs text-stone-500">
          Confirming the transaction signature and updating your order status.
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
              Payment Verification Issue
            </h2>
            <p className="text-xs text-rose-700 mt-2 leading-relaxed">{errorMessage}</p>
          </div>
          {transactionCode && (
            <div className="bg-stone-50 rounded-xl p-3 border border-stone-200 text-xs">
              <span className="text-stone-500">eSewa Reference: </span>
              <span className="font-mono font-bold text-stone-900">{transactionCode}</span>
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('cart')}
              className="flex-1 bg-emerald-800 hover:bg-emerald-900 text-white font-bold py-3 rounded-xl text-xs transition-colors"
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
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto ring-8 ring-emerald-50">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <div>
          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full">
            ORDER CONFIRMED &bull; PAID VIA ESEWA
          </span>
          <h1 className="text-2xl sm:text-3xl font-black font-serif text-stone-900 mt-3">
            Dhanyabad! Your payment is complete.
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            Your order has been verified and confirmed with eSewa ePay v2.
          </p>
        </div>

        <div className="bg-stone-50 rounded-2xl p-5 border border-stone-200 text-left text-xs space-y-3">
          <div className="flex justify-between items-center border-b border-stone-200 pb-2">
            <span className="text-stone-500 font-medium">Order ID</span>
            <span className="font-mono font-bold text-stone-900">{orderRef}</span>
          </div>
          <div className="flex justify-between items-center border-b border-stone-200 pb-2">
            <span className="text-stone-500 font-medium">Transaction Reference Code</span>
            <span className="font-mono font-bold text-emerald-800">
              {transactionCode || 'Confirmed'}
            </span>
          </div>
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
            className="flex-1 bg-emerald-800 hover:bg-emerald-900 text-white font-bold py-3 rounded-xl text-xs transition-colors flex items-center justify-center gap-2"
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
