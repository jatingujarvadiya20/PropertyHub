import api from './api';

let scriptPromise = null;

export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(window.Razorpay);
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error('Could not load the payment gateway. Check your connection and try again.'));
      };
      document.body.appendChild(script);
    });
  }
  return scriptPromise;
}

/**
 * Real Razorpay Checkout only. The server creates the order and verifies the
 * payment signature and gateway status. No simulated success path exists.
 */
export async function startPayment(details) {
  const {
    type,
    rentalId,
    scheduleItemId,
    propertyId,
    purchaseId,
    installmentId,
    recipientId,
    amount,
    description,
    idempotencyKey,
  } = details || {};

  const payload = {
    type,
    rentalId,
    scheduleItemId,
    propertyId,
    purchaseId,
    installmentId,
    recipientId,
    amount,
    description,
    idempotencyKey,
  };
  Object.keys(payload).forEach((key) => {
    if (payload[key] === undefined || payload[key] === null || payload[key] === '') delete payload[key];
  });

  const orderRes = await api.post('/payments/order', payload);
  const data = orderRes.data?.data || {};
  if (data.mode !== 'razorpay' || !data.keyId || !data.order?.id) {
    const error = new Error(data.notice || 'Real payments are unavailable right now. No money was charged.');
    error.code = 'PAYMENT_GATEWAY_UNAVAILABLE';
    throw error;
  }

  await loadRazorpay();
  return new Promise((resolve, reject) => {
    let settled = false;
    let checkout;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };

    try {
      checkout = new window.Razorpay({
        key: data.keyId,
        amount: data.order.amount,
        currency: data.order.currency,
        name: 'PropertyHub',
        description: description || 'Property payment',
        order_id: data.order.id,
        prefill: data.prefill,
        theme: { color: '#2563eb' },
        notes: { paymentId: String(data.payment?._id || '') },
        handler: async (response) => {
          try {
            const verify = await api.post('/payments/verify', {
              paymentId: data.payment._id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              idempotencyKey,
            });
            finish(resolve, verify.data);
          } catch (err) {
            finish(reject, err);
          }
        },
        modal: {
          ondismiss: () => finish(reject, new Error('Payment cancelled. Nothing was charged.')),
        },
      });
      checkout.on('payment.failed', (response) => {
        finish(reject, new Error(response?.error?.description || 'Payment failed. No money was charged for this attempt.'));
      });
      checkout.open();
    } catch (err) {
      finish(reject, err);
    }
  });
}

export async function fetchPaymentConfig() {
  const res = await api.get('/payments/config');
  return res.data?.data || {};
}

export default startPayment;
