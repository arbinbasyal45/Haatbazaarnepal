import React, { useState } from 'react';
import { XCircle, RotateCcw, ShoppingCart } from 'lucide-react';
import {
  buildEsewaPaymentPayload,
  createEsewaTransactionUuid,
  getEsewaConfig,
  getPendingEsewaSession,
  savePendingEsewaSession,
  submitEsewaForm,
} from '../lib/esewa';

interface PaymentFailurePageProps {
  onNavigate: (view: string, data?: any) => void;
}

export const PaymentFailurePage: React.FC<PaymentFailurePageProps> = ({ onNavigate }) => {
  const pending = getPendingEsewaSession();
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  const handleRetryPayment = async () => {
    if (!pending) {
      onNavigate('checkout');
      return;
    }

    setIsRetrying(true);
    setRetryError(null);
    try {
      const config = getEsewaConfig();
      const transactionUuid = createEsewaTransactionUuid(pending.orderId, true);
      const origin = window.location.origin;

      const payload = await buildEsewaPaymentPayload({
        amount: pending.amount,
        deliveryFee: pending.deliveryFee,
        transactionUuid,
        successUrl: `${origin}/payment-success`,
        failureUrl: `${origin}/payment-failed`,
        config,
      });

      savePendingEsewaSession({
        ...pending,
        transactionUuid,
      });

      submitEsewaForm(config.formUrl, payload);
    } catch (err: any) {
      setIsRetrying(false);
      setRetryError(err?.message || 'Unable to restart eSewa payment right now.');
    }
  };

  return (
    <div className="container mx-auto px-4 py-14 max-w-lg">
      <div className="bg-white rounded-3xl border border-stone-200 p-8 text-center space-y-5 shadow-md">
        <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center mx-auto ring-8 ring-rose-50">
          <XCircle className="w-8 h-8" />
        </div>

        <div>
          <span className="text-[11px] font-black uppercase tracking-wider text-rose-700 bg-rose-50 px-3 py-1 rounded-full">
            PAYMENT CANCELLED OR FAILED
          </span>
          <h1 className="text-2xl font-black font-serif text-stone-900 mt-3">
            Your eSewa payment was not completed
          </h1>
          <p className="text-xs text-stone-500 mt-2 leading-relaxed">
            No amount was charged. Your items are still saved in your cart so you can retry payment whenever you are ready.
          </p>
        </div>

        {pending && (
          <div className="bg-stone-50 rounded-xl p-4 border border-stone-200 text-xs text-left space-y-1.5">
            <div className="flex justify-between">
              <span className="text-stone-500">Order Reference</span>
              <span className="font-mono font-bold text-stone-900">{pending.orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">Amount Due</span>
              <span className="font-mono font-bold text-stone-900">
                Rs. {pending.totalAmount.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        )}

        {retryError && (
          <p className="text-xs font-medium text-rose-600" role="alert">
            {retryError}
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              void handleRetryPayment();
            }}
            disabled={isRetrying}
            className="flex-1 bg-emerald-800 hover:bg-emerald-900 text-white font-bold py-3 rounded-xl text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{isRetrying ? 'Redirecting...' : 'Retry Payment'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cart')}
            className="flex-1 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold py-3 rounded-xl text-xs transition-colors flex items-center justify-center gap-2"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Return to Cart</span>
          </button>
        </div>
      </div>
    </div>
  );
};
