import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Wallet, RefreshCw, Search, Download, Undo2, Plus, Receipt, CheckCircle2,
  AlertTriangle, Clock, Banknote, CreditCard, Info, ShieldCheck, Landmark,
  BadgeCheck, Filter, FileText, MessageSquareWarning, ShoppingBag, HandCoins,
  MoreHorizontal, Link2, Send, ExternalLink,
} from 'lucide-react';
import api, { downloadFile, getErrorMessage } from '../../lib/api';
import { connectSocket, getSocket } from '../../lib/socket';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Input, Select, Textarea, Badge, Card, CardHeader, EmptyState,
  Pagination, Tabs, Alert, StatCard, InfoRow,
} from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';
import { DataTable } from '../../components/ui/DataTable';
import { startPayment } from '../../lib/payment';
import { formatINR, formatDate, formatDateTime, timeAgo, titleCase, toDateTimeInput } from '../../lib/utils';
import { firstError, isBlank, isPositiveNumber, validateFields } from '../../lib/validation';
import { PAYMENT_TYPE_LABELS } from '../../lib/constants';

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'paid', label: 'Paid' },
  { value: 'created', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'partially_refunded', label: 'Partial refund' },
];

const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'upi', label: 'UPI' },
  { value: 'cheque', label: 'Cheque' },
];

const RENTAL_TYPES = ['rent', 'security_deposit', 'late_fee', 'service_charge'];

const LINK_TYPES = [
  { value: 'rent', label: 'Monthly rent' },
  { value: 'security_deposit', label: 'Security deposit' },
  { value: 'late_fee', label: 'Late fee' },
  { value: 'service_charge', label: 'Service charge' },
  { value: 'booking', label: 'Booking / property charge' },
  { value: 'purchase_installment', label: 'Purchase installment' },
  { value: 'maintenance', label: 'Maintenance payment' },
  { value: 'other', label: 'Other manual amount' },
];

const LINK_EXPIRY_OPTIONS = [1, 3, 7, 15, 30].map((days) => ({
  value: String(days),
  label: `${days} day${days === 1 ? '' : 's'}`,
}));

const idOf = (value) => String(value?._id || value || '');

function defaultLinkType(role) {
  if (role === 'customer') return 'rent';
  if (role === 'owner') return 'maintenance';
  return 'other';
}

function canTargetPayType(role, type) {
  if (role === 'superadmin' || type === 'other') return true;
  if (['owner', 'customer'].includes(role) && type === 'maintenance') return true;
  return role === 'customer' && ['rent', 'security_deposit', 'late_fee', 'service_charge', 'booking', 'purchase_installment'].includes(type);
}

const PURCHASE_SOURCE_TYPES = [
  { value: 'rent', label: 'Rent proceeds' },
  { value: 'sale', label: 'Sale proceeds' },
  { value: 'maintenance', label: 'Approved maintenance' },
  { value: 'brokerage', label: 'Agreed brokerage' },
  { value: 'refund_adjustment', label: 'Refund adjustment' },
];

const newKey = (prefix) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export default function PaymentsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const role = user?.role;
  const isAdmin = role === 'superadmin';
  const isHost = role === 'owner' || isAdmin;
  const isCustomer = role === 'customer';
  const canPay = isCustomer || isHost;
  const canManagePurchases = ['owner', 'agent', 'superadmin'].includes(role);
  const canRequestPayout = ['owner', 'agent', 'staff'].includes(role);

  const [config, setConfig] = useState(null);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const [detail, setDetail] = useState(null);
  const [refunding, setRefunding] = useState(null);
  const [refundForm, setRefundForm] = useState({ amount: '', reason: '' });
  const [disputing, setDisputing] = useState(null);
  const [disputeReason, setDisputeReason] = useState('');

  const [manualOpen, setManualOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [rentals, setRentals] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [properties, setProperties] = useState([]);
  const [staff, setStaff] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [installmentFor, setInstallmentFor] = useState(null);
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [approving, setApproving] = useState(null);

  const [paymentOptionsOpen, setPaymentOptionsOpen] = useState(false);
  const paymentOptionsRef = useRef(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkPhone, setLinkPhone] = useState('');
  const [linkMatches, setLinkMatches] = useState([]);
  const [linkSearched, setLinkSearched] = useState(false);
  const [sentLink, setSentLink] = useState(null);

  const [payForm, setPayForm] = useState({ type: 'rent', rentalId: '', scheduleItemId: '', propertyId: '', purchaseId: '', installmentId: '', recipientId: '', amount: '', description: '', idempotencyKey: '' });
  const [manualForm, setManualForm] = useState({ rentalId: '', scheduleItemId: '', type: 'rent', amount: '', method: 'bank_transfer', paidAt: toDateTimeInput(new Date()), notes: '' });
  const [purchaseForm, setPurchaseForm] = useState({ buyer: '', propertyId: '', totalAmount: '', bookingAmount: '', brokerageRate: '', notes: '' });
  const [installmentForm, setInstallmentForm] = useState({ label: 'Installment', amount: '', dueDate: '' });
  const [payoutForm, setPayoutForm] = useState({ sourceType: 'rent', amount: '', description: '', fundAccountId: '' });
  const [approveForm, setApproveForm] = useState({ fundAccountId: '' });
  const [linkForm, setLinkForm] = useState({
    userId: '', type: 'rent', rentalId: '', scheduleItemId: '', propertyId: '',
    purchaseId: '', installmentId: '', recipientId: '', amount: '',
    description: '', expiresInDays: '7',
  });

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const params = { page, limit: 15 };
      if (status) params.status = status;
      if (type) params.type = type;
      if (query) params.q = query;
      if (from) params.from = from;
      if (to) params.to = to;
      const res = await api.get('/payments', { params });
      setRows(res.data.data || []);
      setMeta(res.data.meta || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, status, type, query, from, to]);

  const loadAux = useCallback(async () => {
    const jobs = [
      api.get('/payments/config').then((res) => setConfig(res.data.data || null)).catch(() => setConfig(null)),
      api.get('/payments/purchases').then((res) => setPurchases(res.data.data || [])).catch(() => setPurchases([])),
      api.get('/payments/payouts').then((res) => setPayouts(res.data.data || [])).catch(() => setPayouts([])),
    ];
    if (isCustomer) {
      jobs.push(api.get('/rentals/my').then((res) => {
        const rental = res.data.data?.rental;
        setRentals(rental ? [rental] : []);
      }).catch(() => setRentals([])));
    }
    if (isCustomer || canManagePurchases) {
      const endpoint = canManagePurchases ? '/properties/mine' : '/properties';
      jobs.push(api.get(endpoint, { params: { limit: 100 } }).then((res) => setProperties(res.data.data || [])).catch(() => setProperties([])));
    }
    if (isHost) {
      jobs.push(api.get('/rentals', { params: { limit: 100 } }).then((res) => setRentals(res.data.data || [])).catch(() => setRentals([])));
    }
    if (canManagePurchases) {
      jobs.push(api.get('/users/directory/customers').then((res) => setCustomers(res.data.data || [])).catch(() => setCustomers([])));
    }
    if (canPay) {
      jobs.push(api.get('/maintenance/staff/list').then((res) => setStaff(res.data.data || [])).catch(() => setStaff([])));
    }
    await Promise.allSettled(jobs);
  }, [canManagePurchases, canPay, isCustomer, isHost]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadAux(); }, [loadAux]);

  // Razorpay webhook settlement emits payment:updated; refresh the ledger silently.
  useEffect(() => {
    const socket = getSocket() || connectSocket();
    if (!socket) return undefined;
    const onPaymentUpdated = () => {
      load({ silent: true });
      loadAux();
    };
    socket.on('payment:updated', onPaymentUpdated);
    return () => socket.off('payment:updated', onPaymentUpdated);
  }, [load, loadAux]);

  useEffect(() => {
    if (!paymentOptionsOpen) return undefined;
    const onPointerDown = (event) => {
      if (!paymentOptionsRef.current?.contains(event.target)) setPaymentOptionsOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setPaymentOptionsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [paymentOptionsOpen]);

  const selectPayRental = async (id, nextType = payForm.type) => {
    setPayForm((f) => ({ ...f, rentalId: id, scheduleItemId: '' }));
    if (!id || nextType !== 'rent') return;
    try {
      const res = await api.get(`/rentals/${id}/schedule`);
      setSchedule((res.data.data || []).filter((i) => ['pending', 'overdue', 'partial'].includes(i.status)));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const openPay = async (prefill = {}) => {
    const defaultType = isCustomer ? (rentals.length ? 'rent' : 'booking') : 'maintenance';
    setPayForm({
      type: prefill.type || defaultType,
      rentalId: prefill.rentalId || rentals[0]?._id || '',
      scheduleItemId: '',
      propertyId: prefill.propertyId || '',
      purchaseId: prefill.purchaseId || '',
      installmentId: prefill.installmentId || '',
      recipientId: '',
      amount: '',
      description: '',
      idempotencyKey: newKey('payment'),
    });
    setSchedule([]);
    setPayOpen(true);
    if (prefill.rentalId || (isCustomer && rentals[0]?._id)) {
      await selectPayRental(prefill.rentalId || rentals[0]._id, prefill.type || defaultType);
    }
  };

  const payNow = async () => {
    if (config && config.mode !== 'razorpay') {
      toast.error(config.notice || 'Real payments are unavailable. No simulated payments are supported.');
      return;
    }
    const payload = { type: payForm.type, description: payForm.description.trim() || undefined, idempotencyKey: payForm.idempotencyKey };
    if (RENTAL_TYPES.includes(payForm.type)) {
      if (!payForm.rentalId) return toast.warning('Select a lease');
      payload.rentalId = payForm.rentalId;
    }
    if (payForm.type === 'rent') {
      if (!payForm.scheduleItemId) return toast.warning('Select the rent period');
      payload.scheduleItemId = payForm.scheduleItemId;
      const item = schedule.find((i) => i._id === payForm.scheduleItemId);
      payload.amount = Number(item?.amount || 0) + Number(item?.lateFee || 0) - Number(item?.paidAmount || 0);
    }
    if (payForm.type === 'booking') {
      if (payForm.purchaseId) payload.purchaseId = payForm.purchaseId;
      else if (payForm.propertyId) payload.propertyId = payForm.propertyId;
      else return toast.warning('Select a purchase or property');
    }
    if (payForm.type === 'purchase_installment') {
      if (!payForm.purchaseId || !payForm.installmentId) return toast.warning('Select a purchase and installment');
      payload.purchaseId = payForm.purchaseId;
      payload.installmentId = payForm.installmentId;
    }
    if (payForm.type === 'maintenance') {
      if (!payForm.recipientId) return toast.warning('Select who should receive this payment');
      if (!isPositiveNumber(payForm.amount)) return toast.warning('Enter an amount greater than 0');
      payload.recipientId = payForm.recipientId;
      payload.amount = Number(payForm.amount);
    }
    setBusy('pay');
    try {
      const res = await startPayment(payload);
      toast.success(res?.message || 'Payment verified and recorded in full');
      setPayOpen(false);
      await Promise.all([load(), loadAux()]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const openManual = async () => {
    setManualOpen(true);
    setManualForm({ rentalId: '', scheduleItemId: '', type: 'rent', amount: '', method: 'bank_transfer', paidAt: toDateTimeInput(new Date()), notes: '' });
    setSchedule([]);
    try {
      const res = await api.get('/rentals', { params: { limit: 100 } });
      setRentals(res.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const selectManualRental = async (id) => {
    setManualForm((f) => ({ ...f, rentalId: id, scheduleItemId: '' }));
    if (!id) return;
    try {
      const res = await api.get(`/rentals/${id}/schedule`);
      const rental = rentals.find((r) => r._id === id);
      setSchedule(res.data.data || []);
      setManualForm((f) => ({ ...f, amount: rental?.rentAmount || '' }));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const recordManual = async () => {
    if (!manualForm.rentalId) return toast.warning('Select a lease');
    if (!isPositiveNumber(manualForm.amount)) return toast.warning('Enter an amount greater than 0');
    if (isBlank(manualForm.method)) return toast.warning('Select a payment method');
    if (manualForm.paidAt && Number.isNaN(new Date(manualForm.paidAt).getTime())) return toast.warning('Enter a valid payment date');
    if (manualForm.type === 'rent' && !manualForm.scheduleItemId) return toast.warning('Select the rent period');
    setBusy('manual');
    try {
      const res = await api.post('/payments/manual', {
        rentalId: manualForm.rentalId,
        scheduleItemId: manualForm.scheduleItemId || undefined,
        type: manualForm.type,
        amount: Number(manualForm.amount),
        method: manualForm.method,
        paidAt: manualForm.paidAt || undefined,
        notes: manualForm.notes.trim() || undefined,
      });
      toast.success(res.data.message || 'Offline payment recorded');
      setManualOpen(false);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const openPaymentLink = () => {
    setPaymentOptionsOpen(false);
    setLinkOpen(true);
    setLinkPhone('');
    setLinkMatches([]);
    setLinkSearched(false);
    setSentLink(null);
    setSchedule([]);
    setLinkForm({
      userId: '', type: 'rent', rentalId: '', scheduleItemId: '', propertyId: '',
      purchaseId: '', installmentId: '', recipientId: '', amount: '',
      description: '', expiresInDays: '7',
    });
  };

  const searchLinkUser = async () => {
    if (String(linkPhone || '').replace(/\D/g, '').length < 4) {
      return toast.warning('Enter at least 4 digits of the mobile number');
    }
    setBusy('lookup');
    try {
      const res = await api.get('/users/directory/search', { params: { phone: linkPhone.trim() } });
      const matches = res.data.data || [];
      setLinkMatches(matches);
      setLinkSearched(true);
      setSentLink(null);
      setLinkForm((f) => ({
        ...f,
        userId: matches.length === 1 ? matches[0]._id : '',
        type: matches.length === 1 ? defaultLinkType(matches[0].role) : f.type,
        rentalId: '', scheduleItemId: '', propertyId: '', purchaseId: '', installmentId: '', recipientId: '',
      }));
      if (!matches.length) toast.warning('No active PropertyHub member found with that mobile number');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
    return undefined;
  };

  const selectLinkUser = (id) => {
    const target = linkMatches.find((u) => u._id === id);
    setSentLink(null);
    setLinkForm((f) => ({
      ...f,
      userId: id,
      type: target ? defaultLinkType(target.role) : f.type,
      rentalId: '', scheduleItemId: '', propertyId: '', purchaseId: '', installmentId: '', recipientId: '',
    }));
  };

  const selectLinkRental = async (id) => {
    setLinkForm((f) => ({ ...f, rentalId: id, scheduleItemId: '' }));
    if (!id) return;
    try {
      const res = await api.get(`/rentals/${id}/schedule`);
      setSchedule((res.data.data || []).filter((i) => ['pending', 'overdue', 'partial'].includes(i.status)));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const sendPaymentLink = async () => {
    if (String(linkPhone || '').replace(/\D/g, '').length < 10) return toast.warning('Enter the full mobile number before sending');
    const target = linkMatches.find((u) => u._id === linkForm.userId);
    if (!target) return toast.warning('Select the PropertyHub member for this mobile number');
    if (!canTargetPayType(target.role, linkForm.type)) return toast.warning(`${titleCase(target.role)} accounts cannot pay this payment type`);

    const payload = {
      phone: linkPhone.trim(),
      userId: target._id,
      type: linkForm.type,
      description: linkForm.description.trim() || undefined,
      expiresInDays: Number(linkForm.expiresInDays),
    };

    if (RENTAL_TYPES.includes(linkForm.type)) {
      if (!linkForm.rentalId) return toast.warning('Select the lease');
      payload.rentalId = linkForm.rentalId;
    }
    if (linkForm.type === 'rent') {
      if (!linkForm.scheduleItemId) return toast.warning('Select the rent period');
      payload.scheduleItemId = linkForm.scheduleItemId;
    }
    if (linkForm.type === 'booking') {
      if (linkForm.purchaseId) payload.purchaseId = linkForm.purchaseId;
      else if (linkForm.propertyId) {
        if (!isPositiveNumber(linkForm.amount)) return toast.warning('Enter the booking amount');
        payload.propertyId = linkForm.propertyId;
        payload.amount = Number(linkForm.amount);
      } else return toast.warning('Select a purchase plan or property');
    }
    if (linkForm.type === 'purchase_installment') {
      if (!linkForm.purchaseId || !linkForm.installmentId) return toast.warning('Select a purchase and installment');
      payload.purchaseId = linkForm.purchaseId;
      payload.installmentId = linkForm.installmentId;
    }
    if (linkForm.type === 'maintenance') {
      if (!linkForm.recipientId) return toast.warning('Select who should receive this payment');
      if (!isPositiveNumber(linkForm.amount)) return toast.warning('Enter an amount greater than 0');
      payload.recipientId = linkForm.recipientId;
      payload.amount = Number(linkForm.amount);
    }
    if (linkForm.type === 'other') {
      if (!isPositiveNumber(linkForm.amount)) return toast.warning('Enter an amount greater than 0');
      if (linkForm.propertyId) payload.propertyId = linkForm.propertyId;
      payload.amount = Number(linkForm.amount);
    }

    setBusy('link');
    try {
      const res = await api.post('/payments/payment-link', payload);
      setSentLink(res.data.data);
      toast.success(res.data.message || 'Payment link sent');
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
    return undefined;
  };

  const refund = async () => {
    if (!isPositiveNumber(refundForm.amount)) return toast.warning('Enter a refund amount greater than 0');
    const alreadyRefunded = Number(refunding?.refund?.amount || 0);
    const remaining = Number(refunding?.amount || 0) - alreadyRefunded;
    if (Number(refundForm.amount) > remaining) return toast.warning(`Refund cannot exceed ₹${remaining.toLocaleString('en-IN')}`);
    if (String(refundForm.reason || '').trim().length < 5) return toast.warning('Enter a refund reason (at least 5 characters)');
    setBusy('refund');
    try {
      const res = await api.post(`/payments/${refunding._id}/refund`, {
        amount: Number(refundForm.amount),
        reason: refundForm.reason.trim() || undefined,
      });
      toast.success(res.data.message || 'Refund processed');
      setRefunding(null);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const raiseDispute = async () => {
    if (String(disputeReason || '').trim().length < 10) return toast.warning('Describe the dispute in at least 10 characters');
    setBusy('dispute');
    try {
      const res = await api.post(`/payments/${disputing._id}/dispute`, { reason: disputeReason.trim() });
      toast.success(res.data.message || 'Dispute submitted');
      setDisputing(null);
      setDisputeReason('');
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const createPurchase = async () => {
    const errors = validateFields(purchaseForm, {
      buyer: { required: 'Select a buyer' },
      propertyId: { required: 'Select a property' },
      totalAmount: (value) => isPositiveNumber(value) || 'Enter a total amount greater than 0',
      bookingAmount: (value) => {
        if (isBlank(value)) return true;
        if (!Number.isFinite(Number(value)) || Number(value) < 0) return 'Booking amount cannot be negative';
        if (Number(value) > Number(purchaseForm.totalAmount)) return 'Booking amount cannot exceed the total amount';
        return true;
      },
      brokerageRate: (value) => {
        if (isBlank(value)) return true;
        if (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 100) return 'Brokerage rate must be between 0 and 100';
        return true;
      },
    });
    if (Object.keys(errors).length) return toast.warning(firstError(errors));
    setBusy('purchase');
    try {
      const res = await api.post('/payments/purchases', {
        buyer: purchaseForm.buyer,
        propertyId: purchaseForm.propertyId,
        totalAmount: Number(purchaseForm.totalAmount),
        bookingAmount: Number(purchaseForm.bookingAmount || 0),
        brokerageRate: Number(purchaseForm.brokerageRate || 0),
        notes: purchaseForm.notes.trim() || undefined,
      });
      toast.success(res.data.message || 'Purchase plan created');
      setPurchaseOpen(false);
      await loadAux();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const addInstallment = async () => {
    if (isBlank(installmentForm.label)) return toast.warning('Enter an installment label');
    if (!isPositiveNumber(installmentForm.amount)) return toast.warning('Enter an installment amount greater than 0');
    if (isBlank(installmentForm.dueDate)) return toast.warning('Choose a due date');
    if (Number.isNaN(new Date(installmentForm.dueDate).getTime())) return toast.warning('Enter a valid due date');
    setBusy('installment');
    try {
      const res = await api.post(`/payments/purchases/${installmentFor._id}/installments`, {
        label: installmentForm.label || 'Installment',
        amount: Number(installmentForm.amount),
        dueDate: installmentForm.dueDate || undefined,
      });
      toast.success(res.data.message || 'Installment added');
      setInstallmentFor(null);
      setInstallmentForm({ label: 'Installment', amount: '', dueDate: '' });
      await loadAux();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const requestPayout = async () => {
    if (!isPositiveNumber(payoutForm.amount)) return toast.warning('Enter a payout amount greater than 0');
    if (String(payoutForm.description || '').trim().length < 5) return toast.warning('Enter a payout description (at least 5 characters)');
    if (!isBlank(payoutForm.fundAccountId) && !String(payoutForm.fundAccountId).trim().startsWith('fund_')) return toast.warning('Fund account IDs start with fund_');
    setBusy('payout');
    try {
      const res = await api.post('/payments/payouts', {
        recipient: user._id,
        recipientRole: role,
        amount: Number(payoutForm.amount),
        sourceType: payoutForm.sourceType,
        description: payoutForm.description.trim(),
        fundAccountId: payoutForm.fundAccountId.trim() || undefined,
      });
      toast.success(res.data.message || 'Payout requested');
      setPayoutOpen(false);
      await loadAux();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const approvePayout = async () => {
    if (!String(approveForm.fundAccountId || '').trim().startsWith('fund_')) return toast.warning('Enter a verified Razorpay fund account ID');
    setBusy('approve');
    try {
      const res = await api.post(`/payments/payouts/${approving._id}/approve`, { fundAccountId: approveForm.fundAccountId.trim() });
      toast.success(res.data.message || 'Payout initiated');
      setApproving(null);
      await loadAux();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const receipt = (row) => downloadFile(`/payments/${row._id}/receipt`, `${row.receiptNumber}.pdf`).catch((err) => toast.error(getErrorMessage(err)));
  const invoice = (row) => downloadFile(`/payments/${row._id}/invoice`, `INV-${row.receiptNumber}.pdf`).catch((err) => toast.error(getErrorMessage(err)));
  const clearFilters = () => { setStatus(''); setType(''); setQ(''); setQuery(''); setFrom(''); setTo(''); setPage(1); };

  const totalPaid = rows.filter((r) => r.status === 'paid').reduce((s, r) => s + Number(r.amount || 0), 0);
  const totalRefund = rows.filter((r) => ['refunded', 'partially_refunded'].includes(r.status)).reduce((s, r) => s + Number(r.amount || 0), 0);
  const gatewayReady = config?.mode === 'razorpay';

  const columns = [
    {
      key: 'receipt', header: 'Receipt',
      render: (p) => (
        <div>
          <p className="font-mono text-[11px] font-bold text-navy-900">{p.receiptNumber}</p>
          <p className="text-[10px] text-navy-400">{timeAgo(p.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'purpose', header: 'Payment',
      render: (p) => (
        <div className="min-w-0 max-w-[260px]">
          <p className="text-[13px] font-bold text-navy-900">{PAYMENT_TYPE_LABELS[p.type] || titleCase(p.type)}</p>
          <p className="truncate text-[10px] text-navy-500">{p.description || p.property?.title || p.rental?.rentalCode || '—'}</p>
        </div>
      ),
    },
    {
      key: 'parties', header: 'Payer / recipient',
      render: (p) => (
        <div className="text-[11px]">
          <p className="font-semibold text-navy-800">{p.payerName || p.payer?.name || p.user?.name || '—'}</p>
          <p className="text-[10px] text-navy-400">to {p.recipientName || p.recipient?.name || 'Service provider'}</p>
        </div>
      ),
    },
    {
      key: 'period', header: 'Period',
      render: (p) => <div className="text-[11px] text-navy-500"><p>{p.schedulePeriod || '—'}</p>{p.dueDate && <p className="text-[10px]">Due {formatDate(p.dueDate)}</p>}</div>,
    },
    {
      key: 'amount', header: 'Amount', align: 'right',
      render: (p) => (
        <div>
          <p className="text-xs font-extrabold text-navy-900">{formatINR(p.amount)}</p>
          <p className="text-[10px] text-emerald-600">No fees deducted</p>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (p) => <Badge status={p.status} dot /> },
    {
      key: 'actions', header: '', align: 'right',
      render: (p) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="xs" icon={Receipt} onClick={() => setDetail(p)} title="Details" />
          {['paid', 'refunded', 'partially_refunded'].includes(p.status) && (
            <Button variant="outline" size="xs" icon={Download} onClick={() => receipt(p)}>Receipt</Button>
          )}
          {isHost && ['paid', 'partially_refunded'].includes(p.status) && (
            <Button variant="ghost" size="xs" icon={Undo2} className="text-rose-600 hover:bg-rose-50" onClick={() => { setRefunding(p); setRefundForm({ amount: String(Math.max(0, Number(p.amount) - Number(p.refund?.amount || 0))), reason: '' }); }}>Refund</Button>
          )}
        </div>
      ),
    },
  ];

  const payTypeOptions = [
    ...(isCustomer ? [
      { value: 'rent', label: 'Monthly rent' },
      { value: 'security_deposit', label: 'Security deposit' },
      { value: 'late_fee', label: 'Late fee' },
      { value: 'service_charge', label: 'Service charge' },
      { value: 'booking', label: 'Property / purchase booking' },
      { value: 'purchase_installment', label: 'Purchase installment' },
      { value: 'maintenance', label: 'Maintenance payment' },
    ] : []),
    ...(isHost ? [{ value: 'maintenance', label: 'Pay maintenance staff' }] : []),
  ];

  const selectedPurchase = purchases.find((p) => p._id === payForm.purchaseId);

  const selectedLinkUser = linkMatches.find((u) => u._id === linkForm.userId);
  const linkTypeOptions = LINK_TYPES.filter((option) => !selectedLinkUser || canTargetPayType(selectedLinkUser.role, option.value));
  const linkRentals = selectedLinkUser?.role === 'customer'
    ? rentals.filter((r) => idOf(r.tenant) === selectedLinkUser._id)
    : rentals;
  const linkPurchases = selectedLinkUser?.role === 'customer'
    ? purchases.filter((p) => idOf(p.buyer) === selectedLinkUser._id)
    : purchases;
  const selectedLinkPurchase = linkPurchases.find((p) => p._id === linkForm.purchaseId);
  const linkRecipients = [
    ...staff.map((s) => ({ value: s._id, label: `${s.name} · Maintenance staff` })),
    ...rentals.reduce((acc, r) => {
      const ownerId = idOf(r.owner);
      if (ownerId && !acc.some((item) => item.value === ownerId)) {
        acc.push({ value: ownerId, label: `${r.owner?.name || 'Property owner'} · Owner` });
      }
      return acc;
    }, []),
  ];

  return (
    <div>
      <PageHeader
        title="Payments & receipts"
        description={isAdmin
          ? 'All payment history across PropertyHub. Real Razorpay checkout, automated rent billing, payouts, invoices and refunds — nothing is hidden from Super Admin.'
          : 'Only payments where you are the payer or recipient. Other users’ payment history is private. PropertyHub deducts nothing.'}
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={() => Promise.all([load(), loadAux()])} loading={loading}>Refresh</Button>
            {canPay && <Button size="sm" icon={Plus} onClick={() => openPay()}>Make a payment</Button>}
            {isHost && <Button size="sm" variant="secondary" icon={Banknote} onClick={openManual}>Record offline</Button>}
            {isAdmin && (
              <div className="relative" ref={paymentOptionsRef}>
                <Button
                  variant="outline"
                  size="sm"
                  icon={MoreHorizontal}
                  onClick={() => setPaymentOptionsOpen((open) => !open)}
                  aria-haspopup="menu"
                  aria-expanded={paymentOptionsOpen}
                >
                  Payment options
                </Button>
                {paymentOptionsOpen && (
                  <div role="menu" className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-xl border border-navy-100 bg-white p-1.5 shadow-lift animate-scale-in">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={openPaymentLink}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-navy-700 transition hover:bg-brand-50 hover:text-brand-700"
                    >
                      <Link2 className="h-4 w-4 text-brand-600" />
                      Send payment link
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        }
      />

      <Alert
        tone={gatewayReady ? 'success' : 'warning'}
        icon={gatewayReady ? ShieldCheck : Info}
        className="mb-5"
        title={gatewayReady ? 'Secure Razorpay checkout is active' : 'Payments are unavailable — no simulated success'}
      >
        {config?.notice || (config ? `Payment mode: ${config.mode}.` : 'Loading payment configuration…')}
        {config?.webhookConfigured === false && gatewayReady && ' Webhook secret is not configured; contact Super Admin before relying on automatic settlement.'}
      </Alert>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total transactions" value={meta.total} icon={Wallet} />
        <StatCard label="Collected (this page)" value={formatINR(totalPaid)} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Refunded (this page)" value={formatINR(totalRefund)} icon={Undo2} tone="rose" />
        <StatCard label="Payment mode" value={gatewayReady ? 'Razorpay' : 'Unavailable'} icon={CreditCard} tone="violet" />
      </div>

      {error && <Alert tone="error" className="mb-4" title="Could not load payments">{error}</Alert>}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs tabs={STATUS_TABS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} className="border-0 p-0" />
          <div className="flex flex-wrap gap-2">
            <form onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); setPage(1); }} className="relative w-full sm:w-auto">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Receipt number" className="h-9 w-full rounded-lg border border-navy-200 pl-8 pr-3 text-xs focus:border-brand-400 focus:outline-none sm:w-44" />
            </form>
            <Select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} placeholder="All types" containerClassName="w-full sm:w-40" className="h-9 text-xs" options={Object.entries(PAYMENT_TYPE_LABELS).map(([value, label]) => ({ value, label }))} />
            <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} containerClassName="w-full sm:w-36" className="h-9 text-xs" aria-label="From date" />
            <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} containerClassName="w-full sm:w-36" className="h-9 text-xs" aria-label="To date" />
            <Button size="sm" variant="ghost" icon={Filter} onClick={clearFilters}>Clear</Button>
          </div>
        </div>
        <DataTable
          rows={rows}
          columns={columns}
          loading={loading}
          empty={<EmptyState icon={Receipt} title="No transactions found" description={isAdmin ? 'All PropertyHub payments will appear here.' : 'Payments you made or received will appear here.'} action={<Button size="sm" variant="outline" onClick={clearFilters}>Clear filters</Button>} />}
        />
        {rows.length > 0 && <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />}
      </Card>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Purchase plans"
            subtitle="Booking and installments — full amount goes to the owner; brokerage is recorded separately."
            icon={ShoppingBag}
            action={canManagePurchases ? <Button size="xs" variant="outline" icon={Plus} onClick={() => setPurchaseOpen(true)}>New plan</Button> : null}
          />
          <div className="space-y-3 p-4">
            {purchases.length === 0 ? (
              <EmptyState icon={ShoppingBag} title="No purchase plans" description="Owners and agents can create a booking and installment plan for a buyer." />
            ) : purchases.map((p) => (
              <div key={p._id} className="rounded-xl border border-navy-100 bg-white p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] font-bold text-navy-900">{p.purchaseCode}</p>
                    <p className="text-xs font-semibold text-navy-800">{p.property?.title || 'Property'}</p>
                    <p className="text-[10px] text-navy-400">Buyer {p.buyer?.name || '—'} · Owner {p.owner?.name || '—'}</p>
                  </div>
                  <Badge status={p.status} size="sm">{titleCase(p.status)}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <p className="text-navy-500">Total {formatINR(p.totalAmount)} · Paid {formatINR(p.paidAmount)} · Due {formatINR(p.remainingAmount)}</p>
                  <div className="flex gap-1">
                    {p.status === 'booking' && isCustomer && <Button size="xs" icon={CreditCard} onClick={() => openPay({ type: 'booking', purchaseId: p._id })}>Pay booking</Button>}
                    {(p.installments || []).filter((i) => i.status !== 'paid').map((i) => (
                      isCustomer ? <Button key={String(i._id)} size="xs" variant="secondary" icon={CreditCard} onClick={() => openPay({ type: 'purchase_installment', purchaseId: p._id, installmentId: String(i._id) })}>{i.label} · {formatINR(i.amount - (i.paidAmount || 0))}</Button> : null
                    ))}
                    {isHost && p.status !== 'completed' && <Button size="xs" variant="outline" icon={Plus} onClick={() => { setInstallmentFor(p); setInstallmentForm({ label: 'Installment', amount: '', dueDate: '' }); }}>Add installment</Button>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Payouts"
            subtitle="Owners, agents and staff receive approved amounts only — never before gateway confirmation."
            icon={HandCoins}
            action={canRequestPayout ? <Button size="xs" variant="outline" icon={Plus} onClick={() => setPayoutOpen(true)}>Request payout</Button> : null}
          />
          <div className="space-y-3 p-4">
            {payouts.length === 0 ? (
              <EmptyState icon={HandCoins} title="No payouts yet" description="Approved rent, sale, maintenance and brokerage payouts will appear here." />
            ) : payouts.map((p) => (
              <div key={p._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-navy-100 bg-white p-3">
                <div>
                  <p className="font-mono text-[11px] font-bold text-navy-900">{p.payoutCode}</p>
                  <p className="text-xs font-semibold text-navy-800">{titleCase(p.sourceType)} · {formatINR(p.amount)}</p>
                  <p className="text-[10px] text-navy-400">{p.description || '—'} · {p.recipient?.name || '—'}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge status={p.status} size="sm">{titleCase(p.status)}</Badge>
                  {isAdmin && ['pending', 'approved'].includes(p.status) && <Button size="xs" icon={CheckCircle2} onClick={() => { setApproving(p); setApproveForm({ fundAccountId: p.fundAccountId || '' }); }}>Approve</Button>}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Alert tone="info" icon={Landmark} className="mt-5" title="No fees, no deductions">
        PropertyHub charges no platform fee, subscription, listing fee or commission. Owners receive rent and sale proceeds in full; agents receive only separately agreed brokerage; staff receive approved maintenance payments.
      </Alert>

      {/* Payment details */}
      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.receiptNumber || 'Payment details'} description={formatDateTime(detail?.createdAt)} footer={<>
        <Button variant="outline" onClick={() => setDetail(null)}>Close</Button>
        {['paid', 'refunded', 'partially_refunded'].includes(detail?.status) && <>
          <Button variant="outline" icon={FileText} onClick={() => invoice(detail)}>Invoice</Button>
          <Button icon={Download} onClick={() => receipt(detail)}>Receipt</Button>
        </>}
        {detail && !['created', 'failed'].includes(detail.status) && <Button variant="ghost" icon={MessageSquareWarning} onClick={() => { setDisputing(detail); setDisputeReason(''); }}>Dispute</Button>}
      </>}>
        {detail && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2"><Badge status={detail.status} dot /><Badge tone="slate" size="sm">{PAYMENT_TYPE_LABELS[detail.type] || titleCase(detail.type)}</Badge><Badge tone="slate" size="sm">{titleCase(detail.method)}</Badge><Badge tone="slate" size="sm">{titleCase(detail.gateway)}</Badge></div>
            <InfoRow label="Amount" value={formatINR(detail.amount)} icon={Wallet} />
            <InfoRow label="Platform fee / deduction" value="₹0 · PropertyHub deducts nothing" icon={CreditCard} />
            <InfoRow label="Payer" value={detail.payerName || detail.payer?.name || detail.user?.name || '—'} icon={BadgeCheck} />
            <InfoRow label="Recipient" value={`${detail.recipientName || detail.recipient?.name || 'Service provider'}${detail.recipientRole ? ` (${titleCase(detail.recipientRole)})` : ''}`} icon={Landmark} />
            <InfoRow label="Property" value={detail.property?.title || '—'} icon={Landmark} />
            <InfoRow label="Lease" value={detail.rental?.rentalCode || '—'} icon={Receipt} />
            <InfoRow label="Period" value={detail.schedulePeriod || '—'} icon={Clock} />
            <InfoRow label="Paid at" value={formatDateTime(detail.paidAt)} icon={CheckCircle2} />
            {detail.dispute?.status && detail.dispute.status !== 'none' && <Alert tone="warning" title={`Dispute ${detail.dispute.status}`}>{detail.dispute.reason || 'No reason provided'}</Alert>}
            {detail.description && <p className="rounded-xl bg-navy-50 p-3 text-xs text-navy-600">{detail.description}</p>}
            {detail.refund?.amount > 0 && <Alert tone="warning" title="Refund">₹{Number(detail.refund.amount).toLocaleString('en-IN')} refunded · {detail.refund.reason || 'No reason provided'}</Alert>}
          </div>
        )}
      </Modal>

      {/* Real Razorpay checkout */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Make a payment"
        description={gatewayReady ? 'Secure checkout powered by Razorpay' : 'Payments are unavailable until the gateway is configured'}
        footer={<><Button variant="outline" onClick={() => setPayOpen(false)}>Cancel</Button><Button icon={CreditCard} onClick={payNow} loading={busy === 'pay'} disabled={!gatewayReady}>Continue to pay</Button></>}
      >
        <div className="space-y-4">
          {!gatewayReady && <Alert tone="warning" title="Real payments only">{config?.notice || 'Razorpay is not configured. No sandbox or simulated success is available.'}</Alert>}
          <Select label="Payment type" value={payForm.type} onChange={(e) => {
            const next = e.target.value;
            setPayForm((f) => ({ ...f, type: next, scheduleItemId: '', purchaseId: '', installmentId: '' }));
            if (next === 'rent' && payForm.rentalId) selectPayRental(payForm.rentalId, next);
          }} options={payTypeOptions} />
          {RENTAL_TYPES.includes(payForm.type) && (
            <>
              <Select label="Lease" value={payForm.rentalId} onChange={(e) => selectPayRental(e.target.value)} placeholder="Select a lease" options={rentals.map((r) => ({ value: r._id, label: `${r.rentalCode} · ${r.property?.title || ''}` }))} />
              {isCustomer && rentals.length === 0 && <Alert tone="info" title="No active lease">You can only pay rent against an active lease. Browse properties to apply for a rental.</Alert>}
            </>
          )}
          {payForm.type === 'rent' && payForm.rentalId && (
            <Select label="Rent period" value={payForm.scheduleItemId} onChange={(e) => setPayForm((f) => ({ ...f, scheduleItemId: e.target.value }))} placeholder={schedule.length ? 'Select an unpaid period' : 'No unpaid periods'} options={schedule.map((i) => ({ value: i._id, label: `${i.period} · ${formatINR(Number(i.amount) + Number(i.lateFee || 0) - Number(i.paidAmount || 0))} due ${formatDate(i.dueDate)}` }))} />
          )}
          {payForm.type === 'booking' && (
            <>
              {isCustomer && purchases.filter((p) => p.status === 'booking').length > 0 && (
                <Select label="Existing purchase plan" value={payForm.purchaseId} onChange={(e) => setPayForm((f) => ({ ...f, purchaseId: e.target.value, propertyId: '' }))} placeholder="Pay an existing booking" options={purchases.filter((p) => p.status === 'booking').map((p) => ({ value: p._id, label: `${p.purchaseCode} · ${formatINR(p.bookingAmount || p.totalAmount)}` }))} />
              )}
              {!payForm.purchaseId && <Select label="Property" value={payForm.propertyId} onChange={(e) => setPayForm((f) => ({ ...f, propertyId: e.target.value }))} placeholder="Select a property" options={properties.map((p) => ({ value: p._id, label: `${p.title} · ${p.address?.city || ''}` }))} />}
            </>
          )}
          {payForm.type === 'purchase_installment' && (
            <>
              <Select label="Purchase" value={payForm.purchaseId} onChange={(e) => setPayForm((f) => ({ ...f, purchaseId: e.target.value, installmentId: '' }))} placeholder="Select a purchase" options={purchases.map((p) => ({ value: p._id, label: `${p.purchaseCode} · ${p.property?.title || ''}` }))} />
              <Select label="Installment" value={payForm.installmentId} onChange={(e) => setPayForm((f) => ({ ...f, installmentId: e.target.value }))} placeholder="Select an installment" options={(selectedPurchase?.installments || []).filter((i) => i.status !== 'paid').map((i) => ({ value: String(i._id), label: `${i.label} · ${formatINR(Number(i.amount) - Number(i.paidAmount || 0))} due ${formatDate(i.dueDate)}` }))} />
            </>
          )}
          {payForm.type === 'maintenance' && (
            <>
              <Select label="Recipient" required value={payForm.recipientId} onChange={(e) => setPayForm((f) => ({ ...f, recipientId: e.target.value }))} placeholder="Select staff or owner" options={[
                ...staff.map((s) => ({ value: s._id, label: `${s.name} · Maintenance staff` })),
                ...(isCustomer ? rentals.slice(0, 1).map((r) => ({ value: String(r.owner?._id || r.owner || ''), label: `${r.owner?.name || 'Property owner'} · Owner` })) : []),
              ]} />
              <Input label="Amount to pay (₹)" type="number" min="1" value={payForm.amount} onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))} />
            </>
          )}
          <Input label="Note (optional)" value={payForm.description} onChange={(e) => setPayForm((f) => ({ ...f, description: e.target.value }))} placeholder="e.g. Rent for August" />
        </div>
      </Modal>

      {/* Offline payment */}
      <Modal open={manualOpen} onClose={() => setManualOpen(false)} title="Record an offline payment" description="Cash, UPI, bank transfer or cheque — with receipt and schedule updates. No fee is added." footer={<><Button variant="outline" onClick={() => setManualOpen(false)}>Cancel</Button><Button icon={Banknote} onClick={recordManual} loading={busy === 'manual'}>Record payment</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Lease" required placeholder="Select a lease" options={rentals.map((r) => ({ value: r._id, label: `${r.rentalCode} · ${r.tenant?.name || ''}` }))} value={manualForm.rentalId} onChange={(e) => selectManualRental(e.target.value)} containerClassName="sm:col-span-2" />
          <Select label="Payment type" options={[{ value: 'rent', label: 'Rent' }, { value: 'security_deposit', label: 'Security deposit' }, { value: 'late_fee', label: 'Late fee' }, { value: 'service_charge', label: 'Service charge' }]} value={manualForm.type} onChange={(e) => setManualForm((f) => ({ ...f, type: e.target.value }))} />
          <Select label="Rent period" placeholder="Optional for other types" options={schedule.map((i) => ({ value: i._id, label: `${i.period} · ${formatINR(i.amount)}` }))} value={manualForm.scheduleItemId} onChange={(e) => setManualForm((f) => ({ ...f, scheduleItemId: e.target.value }))} />
          <Input label="Amount (₹)" type="number" min="1" required value={manualForm.amount} onChange={(e) => setManualForm((f) => ({ ...f, amount: e.target.value }))} />
          <Select label="Method" required options={METHODS} value={manualForm.method} onChange={(e) => setManualForm((f) => ({ ...f, method: e.target.value }))} />
          <Input label="Paid at" type="datetime-local" required value={manualForm.paidAt} onChange={(e) => setManualForm((f) => ({ ...f, paidAt: e.target.value }))} containerClassName="sm:col-span-2" />
          <Textarea label="Notes" rows={3} value={manualForm.notes} onChange={(e) => setManualForm((f) => ({ ...f, notes: e.target.value }))} containerClassName="sm:col-span-2" placeholder="e.g. Received in cash at site visit" />
        </div>
      </Modal>

      {/* Admin payment links */}
      <Modal
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        title="Send payment link"
        description="Razorpay emails/SMS a real payment link to a verified PropertyHub member."
        size="lg"
        footer={sentLink ? (
          <Button variant="outline" onClick={() => setLinkOpen(false)}>Done</Button>
        ) : (
          <>
            <Button variant="outline" onClick={() => setLinkOpen(false)}>Cancel</Button>
            <Button icon={Send} onClick={sendPaymentLink} loading={busy === 'link'} disabled={!gatewayReady}>Send payment link</Button>
          </>
        )}
      >
        <div className="space-y-4">
          {!gatewayReady && <Alert tone="warning" title="Real payments only">{config?.notice || 'Razorpay is not configured. No sandbox or simulated success is available.'}</Alert>}

          {sentLink && (
            <Alert tone="success" icon={CheckCircle2} title="Payment link sent">
              Razorpay sent the link to {sentLink.recipient?.name} ({sentLink.recipient?.phone}). The payment stays pending until the link is paid.
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                <a href={sentLink.link?.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-brand-700 underline underline-offset-2">
                  Open link <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <span className="break-all font-mono text-[10px] text-navy-400">{sentLink.link?.url}</span>
              </div>
            </Alert>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Input
              label="Mobile number"
              required
              value={linkPhone}
              onChange={(e) => { setLinkPhone(e.target.value); setSentLink(null); }}
              placeholder="Enter the user's mobile number"
              containerClassName="flex-1"
            />
            <Button variant="outline" icon={Search} onClick={searchLinkUser} loading={busy === 'lookup'} className="sm:mb-0">Find member</Button>
          </div>

          {linkSearched && linkMatches.length === 0 && (
            <Alert tone="info" title="No member found">Only active, unblocked PropertyHub users can receive a payment link.</Alert>
          )}

          {linkMatches.length > 0 && (
            <>
              <Select
                label="PropertyHub member"
                required
                placeholder="Select the matched member"
                value={linkForm.userId}
                onChange={(e) => selectLinkUser(e.target.value)}
                options={linkMatches.map((u) => ({ value: u._id, label: `${u.name} · ${titleCase(u.role)} · ${u.phone || '—'}` }))}
              />
              {selectedLinkUser && <InfoRow label="Sending to" value={`${selectedLinkUser.name} · ${titleCase(selectedLinkUser.role)} · ${selectedLinkUser.phone || '—'}`} icon={BadgeCheck} />}
            </>
          )}

          {selectedLinkUser && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Payment type"
                required
                value={linkForm.type}
                onChange={(e) => setLinkForm((f) => ({
                  ...f, type: e.target.value, scheduleItemId: '', purchaseId: '', installmentId: '', recipientId: '', propertyId: '', amount: '',
                }))}
                options={linkTypeOptions}
              />
              <Select
                label="Link expiry"
                value={linkForm.expiresInDays}
                onChange={(e) => setLinkForm((f) => ({ ...f, expiresInDays: e.target.value }))}
                options={LINK_EXPIRY_OPTIONS}
              />

              {RENTAL_TYPES.includes(linkForm.type) && (
                <>
                  <Select
                    label="Lease"
                    required
                    placeholder="Select a lease"
                    value={linkForm.rentalId}
                    onChange={(e) => selectLinkRental(e.target.value)}
                    options={linkRentals.map((r) => ({ value: r._id, label: `${r.rentalCode} · ${r.property?.title || ''}` }))}
                    containerClassName="sm:col-span-2"
                  />
                  {linkForm.type === 'rent' && linkForm.rentalId && (
                    <Select
                      label="Rent period"
                      required
                      placeholder={schedule.length ? 'Select an unpaid period' : 'No unpaid periods'}
                      value={linkForm.scheduleItemId}
                      onChange={(e) => setLinkForm((f) => ({ ...f, scheduleItemId: e.target.value }))}
                      options={schedule.map((i) => ({ value: i._id, label: `${i.period} · ${formatINR(Number(i.amount) + Number(i.lateFee || 0) - Number(i.paidAmount || 0))} due ${formatDate(i.dueDate)}` }))}
                      containerClassName="sm:col-span-2"
                    />
                  )}
                </>
              )}

              {linkForm.type === 'booking' && (
                <>
                  <Select
                    label="Purchase plan"
                    placeholder="Select an existing plan"
                    value={linkForm.purchaseId}
                    onChange={(e) => setLinkForm((f) => ({ ...f, purchaseId: e.target.value, propertyId: '', amount: '' }))}
                    options={linkPurchases.filter((p) => ['booking', 'installments'].includes(p.status)).map((p) => ({ value: p._id, label: `${p.purchaseCode} · ${p.property?.title || ''}` }))}
                    containerClassName="sm:col-span-2"
                  />
                  {!linkForm.purchaseId && (
                    <>
                      <Select
                        label="Property"
                        required
                        placeholder="Select a property"
                        value={linkForm.propertyId}
                        onChange={(e) => setLinkForm((f) => ({ ...f, propertyId: e.target.value }))}
                        options={properties.map((p) => ({ value: p._id, label: `${p.title} · ${p.address?.city || ''}` }))}
                      />
                      <Input label="Booking amount (₹)" type="number" min="1" required value={linkForm.amount} onChange={(e) => setLinkForm((f) => ({ ...f, amount: e.target.value }))} />
                    </>
                  )}
                </>
              )}

              {linkForm.type === 'purchase_installment' && (
                <>
                  <Select
                    label="Purchase"
                    required
                    placeholder="Select a purchase"
                    value={linkForm.purchaseId}
                    onChange={(e) => setLinkForm((f) => ({ ...f, purchaseId: e.target.value, installmentId: '' }))}
                    options={linkPurchases.map((p) => ({ value: p._id, label: `${p.purchaseCode} · ${p.property?.title || ''}` }))}
                    containerClassName="sm:col-span-2"
                  />
                  <Select
                    label="Installment"
                    required
                    placeholder="Select an unpaid installment"
                    value={linkForm.installmentId}
                    onChange={(e) => setLinkForm((f) => ({ ...f, installmentId: e.target.value }))}
                    options={(selectedLinkPurchase?.installments || []).filter((i) => i.status !== 'paid').map((i) => ({ value: String(i._id), label: `${i.label} · ${formatINR(Number(i.amount) - Number(i.paidAmount || 0))} due ${formatDate(i.dueDate)}` }))}
                    containerClassName="sm:col-span-2"
                  />
                </>
              )}

              {linkForm.type === 'maintenance' && (
                <>
                  <Select
                    label="Recipient"
                    required
                    placeholder="Select staff or owner"
                    value={linkForm.recipientId}
                    onChange={(e) => setLinkForm((f) => ({ ...f, recipientId: e.target.value }))}
                    options={linkRecipients}
                  />
                  <Input label="Amount (₹)" type="number" min="1" required value={linkForm.amount} onChange={(e) => setLinkForm((f) => ({ ...f, amount: e.target.value }))} />
                </>
              )}

              {linkForm.type === 'other' && (
                <>
                  <Input label="Amount (₹)" type="number" min="1" required value={linkForm.amount} onChange={(e) => setLinkForm((f) => ({ ...f, amount: e.target.value }))} />
                  <Select
                    label="Property (optional)"
                    placeholder="No property"
                    value={linkForm.propertyId}
                    onChange={(e) => setLinkForm((f) => ({ ...f, propertyId: e.target.value }))}
                    options={properties.map((p) => ({ value: p._id, label: `${p.title} · ${p.address?.city || ''}` }))}
                  />
                </>
              )}

              <Input
                label="Description"
                value={linkForm.description}
                onChange={(e) => setLinkForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="e.g. August rent"
                containerClassName="sm:col-span-2"
              />
            </div>
          )}
        </div>
      </Modal>

      {/* Purchase plan */}
      <Modal open={purchaseOpen} onClose={() => setPurchaseOpen(false)} title="Create a purchase plan" description="Booking first, then installments. Brokerage is separate and agreed with the agent." footer={<><Button variant="outline" onClick={() => setPurchaseOpen(false)}>Cancel</Button><Button icon={ShoppingBag} onClick={createPurchase} loading={busy === 'purchase'}>Create plan</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Buyer" required containerClassName="sm:col-span-2" placeholder="Select a customer" options={customers.map((c) => ({ value: c._id, label: `${c.name} · ${c.email}` }))} value={purchaseForm.buyer} onChange={(e) => setPurchaseForm((f) => ({ ...f, buyer: e.target.value }))} />
          <Select label="Property" required containerClassName="sm:col-span-2" placeholder="Select a property" options={properties.map((p) => ({ value: p._id, label: `${p.title} · ${formatINR(p.price || p.rent || 0)}` }))} value={purchaseForm.propertyId} onChange={(e) => setPurchaseForm((f) => ({ ...f, propertyId: e.target.value }))} />
          <Input label="Total amount (₹)" type="number" min="1" required value={purchaseForm.totalAmount} onChange={(e) => setPurchaseForm((f) => ({ ...f, totalAmount: e.target.value }))} />
          <Input label="Booking amount (₹)" type="number" min="0" value={purchaseForm.bookingAmount} onChange={(e) => setPurchaseForm((f) => ({ ...f, bookingAmount: e.target.value }))} />
          <Input label="Agreed brokerage (%)" type="number" min="0" max="25" step="0.1" value={purchaseForm.brokerageRate} onChange={(e) => setPurchaseForm((f) => ({ ...f, brokerageRate: e.target.value }))} hint="Optional; paid to the agent only after completion." />
          <Textarea label="Notes" rows={3} value={purchaseForm.notes} onChange={(e) => setPurchaseForm((f) => ({ ...f, notes: e.target.value }))} containerClassName="sm:col-span-2" />
        </div>
      </Modal>

      <Modal open={Boolean(installmentFor)} onClose={() => setInstallmentFor(null)} title={`Add installment · ${installmentFor?.purchaseCode || ''}`} description="The buyer will be notified and can pay through Razorpay." footer={<><Button variant="outline" onClick={() => setInstallmentFor(null)}>Cancel</Button><Button icon={Plus} onClick={addInstallment} loading={busy === 'installment'}>Add installment</Button></>}>
        <div className="space-y-4">
          <Input label="Label" required value={installmentForm.label} onChange={(e) => setInstallmentForm((f) => ({ ...f, label: e.target.value }))} />
          <Input label="Amount (₹)" type="number" min="1" required value={installmentForm.amount} onChange={(e) => setInstallmentForm((f) => ({ ...f, amount: e.target.value }))} />
          <Input label="Due date" type="date" required value={installmentForm.dueDate} onChange={(e) => setInstallmentForm((f) => ({ ...f, dueDate: e.target.value }))} />
        </div>
      </Modal>

      {/* Payouts */}
      <Modal open={payoutOpen} onClose={() => setPayoutOpen(false)} title="Request a payout" description="A Super Admin must approve it and Razorpay must confirm the transfer before it is marked paid." footer={<><Button variant="outline" onClick={() => setPayoutOpen(false)}>Cancel</Button><Button icon={HandCoins} onClick={requestPayout} loading={busy === 'payout'}>Submit request</Button></>}>
        <div className="space-y-4">
          <Select label="Source" options={PURCHASE_SOURCE_TYPES} value={payoutForm.sourceType} onChange={(e) => setPayoutForm((f) => ({ ...f, sourceType: e.target.value }))} />
          <Input label="Amount (₹)" type="number" min="1" required value={payoutForm.amount} onChange={(e) => setPayoutForm((f) => ({ ...f, amount: e.target.value }))} />
          <Input label="Verified Razorpay fund account ID" value={payoutForm.fundAccountId} onChange={(e) => setPayoutForm((f) => ({ ...f, fundAccountId: e.target.value }))} placeholder="fund_…" hint="Optional when requesting; required before approval." />
          <Textarea label="Description" rows={3} required value={payoutForm.description} onChange={(e) => setPayoutForm((f) => ({ ...f, description: e.target.value }))} placeholder="e.g. October rent proceeds" />
        </div>
      </Modal>

      <Modal open={Boolean(approving)} onClose={() => setApproving(null)} title={`Approve payout · ${approving?.payoutCode || ''}`} description="This initiates a real Razorpay payout. It will show as Processing until the webhook confirms it." footer={<><Button variant="outline" onClick={() => setApproving(null)}>Cancel</Button><Button icon={CheckCircle2} onClick={approvePayout} loading={busy === 'approve'}>Initiate payout</Button></>}>
        <InfoRow label="Amount" value={formatINR(approving?.amount)} icon={HandCoins} />
        <div className="mt-4"><Input label="Verified Razorpay fund account ID" required value={approveForm.fundAccountId} onChange={(e) => setApproveForm({ fundAccountId: e.target.value })} placeholder="fund_…" /></div>
      </Modal>

      {/* Refund */}
      <Modal open={Boolean(refunding)} onClose={() => setRefunding(null)} title="Process a refund" description={refunding?.receiptNumber} footer={<><Button variant="outline" onClick={() => setRefunding(null)}>Cancel</Button><Button variant="danger" icon={Undo2} onClick={refund} loading={busy === 'refund'}>Process refund</Button></>}>
        <Alert tone="warning" icon={AlertTriangle} className="mb-4" title={refunding?.gateway === 'razorpay' ? 'A real Razorpay refund will be initiated' : 'Offline refund record'}>
          {refunding?.gateway === 'razorpay' ? 'The amount will be returned to the original payment method. Refunds may take a few business days to reflect.' : 'This was an offline payment. The refund is recorded in the ledger and both parties are notified.'}
        </Alert>
        <div className="space-y-4">
          <InfoRow label="Original amount" value={formatINR(refunding?.amount)} icon={Wallet} />
          <Input label="Refund amount (₹)" type="number" min="1" max={refunding?.amount - (refunding?.refund?.amount || 0)} required value={refundForm.amount} onChange={(e) => setRefundForm((f) => ({ ...f, amount: e.target.value }))} />
          <Input label="Reason" required value={refundForm.reason} onChange={(e) => setRefundForm((f) => ({ ...f, reason: e.target.value }))} placeholder="e.g. Customer vacated early" />
        </div>
      </Modal>

      <Modal open={Boolean(disputing)} onClose={() => setDisputing(null)} title="Raise a payment dispute" description={disputing?.receiptNumber || ''} footer={<><Button variant="outline" onClick={() => setDisputing(null)}>Cancel</Button><Button icon={MessageSquareWarning} onClick={raiseDispute} loading={busy === 'dispute'}>Submit dispute</Button></>}>
        <Textarea label="Reason" rows={4} required value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} placeholder="Describe what went wrong with this payment" />
      </Modal>
    </div>
  );
}
