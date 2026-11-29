import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft, ScrollText, RefreshCw, Home, User, CalendarDays, Wallet,
  Wrench, FileText, Download, CheckCircle2, XCircle, RotateCw, Undo2,
  AlertTriangle, Receipt, Pencil, MapPin, Banknote, Clock, ShieldCheck,
} from 'lucide-react';
import api, { downloadFile, getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Input, Select, Textarea, Badge, Card, CardHeader,
  EmptyState, Alert, StatCard, Tabs, Avatar, InfoRow,
} from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';
import { DataTable } from '../../components/ui/DataTable';
import { startPayment } from '../../lib/payment';
import {
  formatINR, formatDate, formatDateTime, timeAgo, titleCase, toDateInput, getCover,
} from '../../lib/utils';
import { isBlank, isPositiveNumber } from '../../lib/validation';

export default function RentalDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const isHost = ['owner', 'superadmin'].includes(user?.role);
  const isCustomer = user?.role === 'customer';
  const [data, setData] = useState(null);
  const [schedule, setSchedule] = useState([]);
  const [scheduleSummary, setScheduleSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState('overview');
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [quote, setQuote] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [detailRes, scheduleRes, quoteRes] = await Promise.all([
        api.get(`/rentals/${id}`),
        api.get(`/rentals/${id}/schedule`),
        user?.role === 'customer'
          ? api.get(`/rentals/${id}/cancellation-quote`).catch(() => ({ data: null }))
          : Promise.resolve(null),
      ]);
      setData(detailRes.data.data);
      setSchedule(scheduleRes.data.data || []);
      setScheduleSummary(scheduleRes.data.summary || {});
      setQuote(quoteRes?.data?.data || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id, user?.role]);

  useEffect(() => { load(); }, [load]);

  const rental = data?.rental;

  const action = async (key, fn, message) => {
    setBusy(key);
    try {
      const res = await fn();
      toast.success(res?.data?.message || message);
      setModal(null);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const payRent = async (item) => {
    setBusy(`pay-${item._id}`);
    try {
      const res = await startPayment({
        type: 'rent',
        rentalId: id,
        scheduleItemId: item._id,
        amount: Number(item.amount) + Number(item.lateFee || 0) - Number(item.paidAmount || 0),
        description: `Rent for ${item.period}`,
      });
      toast.success(res?.message || 'Payment recorded');
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const openRenew = () => setModal({
    kind: 'renew',
    form: {
      endDate: toDateInput(new Date(new Date(rental.endDate).setMonth(new Date(rental.endDate).getMonth() + 11))),
      rentAmount: rental.rentAmount,
    },
  });
  const openTerms = () => setModal({
    kind: 'terms',
    form: { dueDay: rental.dueDay || 5, maintenanceCharge: rental.maintenanceCharge || 0, notes: rental.notes || '' },
  });
  const openRefund = () => setModal({
    kind: 'refund',
    form: { amount: Math.max(0, (rental.deposit?.heldAmount || 0) - (rental.deposit?.refundedAmount || 0)), notes: '', deductions: '' },
  });
  const openCancel = () => setModal({ kind: 'cancel', form: { reason: '' } });

  const validateModal = () => {
    const form = modal?.form || {};
    if (modal?.kind === 'renew') {
      if (isBlank(form.endDate)) return 'Choose a new end date';
      if (new Date(form.endDate) <= new Date(rental.endDate)) return 'New end date must be after the current end date';
      if (!isPositiveNumber(form.rentAmount)) return 'Enter a monthly rent greater than 0';
    }
    if (modal?.kind === 'terms') {
      const dueDay = Number(form.dueDay);
      if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 28) return 'Rent due day must be between 1 and 28';
      if (Number(form.maintenanceCharge) < 0) return 'Maintenance charge cannot be negative';
    }
    if (modal?.kind === 'refund') {
      const available = Number(rental.deposit?.heldAmount || 0) - Number(rental.deposit?.refundedAmount || 0);
      if (!isPositiveNumber(form.amount)) return 'Enter a refund amount greater than 0';
      if (Number(form.amount) > available) return `Refund cannot exceed ${formatINR(available)}`;
    }
    if (['terminate', 'cancel'].includes(modal?.kind) && String(form.reason || '').trim().length < 10) {
      return 'Enter a reason of at least 10 characters';
    }
    return '';
  };

  const runAction = (key, fn, message) => {
    const problem = validateModal();
    if (problem) return toast.warning(problem);
    return action(key, fn, message);
  };

  const releaseDeposit = async () => {
    setBusy('release');
    try {
      const res = await api.post(`/rentals/${id}/release-deposit`);
      toast.success(res.data.message || 'Security deposit refunded');
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  if (loading) return <PageHeader title="Loading lease…" />;
  if (error || !rental) {
    return (
      <div>
        <PageHeader title="Lease details" breadcrumb={<Button to="/dashboard/rentals" variant="ghost" size="xs" icon={ArrowLeft}>Back to leases</Button>} />
        <Alert tone="error" title="Could not load this lease">{error || 'Lease not found.'}</Alert>
      </div>
    );
  }

  const scheduleColumns = [
    { key: 'period', header: 'Period', render: (i) => <span className="font-mono text-[11px] font-bold text-navy-900">{i.period}</span> },
    { key: 'due', header: 'Due date', render: (i) => <span className="text-xs text-navy-600">{formatDate(i.dueDate)}</span> },
    { key: 'amount', header: 'Amount', align: 'right', render: (i) => <span className="text-xs font-bold text-navy-900">{formatINR(i.amount)}</span> },
    { key: 'late', header: 'Late fee', align: 'right', render: (i) => <span className="text-xs text-rose-600">{i.lateFee ? formatINR(i.lateFee) : '—'}</span> },
    { key: 'paid', header: 'Paid', align: 'right', render: (i) => <span className="text-xs text-emerald-700">{i.paidAmount ? formatINR(i.paidAmount) : '—'}</span> },
    { key: 'status', header: 'Status', render: (i) => <Badge status={i.status} dot /> },
    {
      key: 'action',
      header: '',
      align: 'right',
      render: (i) => isCustomer && ['pending', 'overdue', 'partial'].includes(i.status) ? (
        <Button size="xs" icon={Wallet} onClick={() => payRent(i)} loading={busy === `pay-${i._id}`}>Pay {formatINR(i.amount + (i.lateFee || 0) - (i.paidAmount || 0))}</Button>
      ) : (
        <span className="text-[10px] text-navy-400">{i.paidAt ? formatDate(i.paidAt) : ''}</span>
      ),
    },
  ];

  const paymentColumns = [
    { key: 'receipt', header: 'Receipt', render: (p) => <span className="font-mono text-[11px] font-semibold text-navy-800">{p.receiptNumber}</span> },
    { key: 'type', header: 'Type', render: (p) => <Badge tone="slate" size="sm">{titleCase(p.type)}</Badge> },
    { key: 'period', header: 'Period', render: (p) => p.schedulePeriod || '—' },
    { key: 'amount', header: 'Amount', align: 'right', render: (p) => <span className="text-xs font-bold text-navy-900">{formatINR(p.amount)}</span> },
    { key: 'status', header: 'Status', render: (p) => <Badge status={p.status} dot /> },
    { key: 'date', header: 'Date', render: (p) => formatDate(p.paidAt || p.createdAt) },
    {
      key: 'pdf',
      header: '',
      align: 'right',
      render: (p) => ['paid', 'refunded', 'partially_refunded'].includes(p.status) ? (
        <Button variant="ghost" size="xs" icon={Download} onClick={() => downloadFile(`/payments/${p._id}/receipt`, `${p.receiptNumber}.pdf`).catch((e) => toast.error(e.message))}>Receipt</Button>
      ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        breadcrumb={<Button to="/dashboard/rentals" variant="ghost" size="xs" icon={ArrowLeft}>All leases</Button>}
        title={rental.rentalCode}
        description={`${rental.property?.title || 'Property'} · ${formatDate(rental.startDate)} → ${formatDate(rental.endDate)}`}
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>
            {rental.agreement?._id && <Button variant="outline" size="sm" icon={FileText} onClick={() => downloadFile(`/agreements/${rental.agreement._id}/pdf`, `${rental.agreement.agreementNumber || 'agreement'}.pdf`).catch((e) => toast.error(e.message))}>Agreement PDF</Button>}
            {isHost && ['active', 'ending', 'overdue'].includes(rental.status) && (
              <>
                <Button size="sm" variant="outline" icon={RotateCw} onClick={openRenew}>Renew</Button>
                <Button size="sm" variant="danger-soft" icon={XCircle} onClick={() => setModal({ kind: 'terminate', form: { reason: '' } })}>Terminate</Button>
              </>
            )}
            {isCustomer && ['active', 'ending'].includes(rental.status) && (
              <Button size="sm" variant="danger-soft" icon={XCircle} onClick={openCancel}>Cancel rental</Button>
            )}
            {isCustomer && rental.cancellation?.depositPending && (
              <Button size="sm" variant="outline" icon={Undo2} onClick={releaseDeposit} loading={busy === 'release'}>Release deposit</Button>
            )}
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <StatCard label="Monthly rent" value={formatINR(rental.rentAmount)} icon={Wallet} tone="emerald" />
        <StatCard label="Outstanding" value={formatINR(rental.outstanding)} icon={AlertTriangle} tone={Number(rental.outstanding) > 0 ? 'rose' : 'emerald'} />
        <StatCard label="Security deposit" value={formatINR(rental.deposit?.heldAmount || 0)} icon={Banknote} tone="violet" hint={titleCase(rental.deposit?.status || 'pending')} />
        <StatCard label="Rent due day" value={`${rental.dueDay || 5}${['1st', '2nd', '3rd'].includes(String(rental.dueDay)) ? '' : 'th'}`} icon={CalendarDays} tone="amber" />
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-navy-100 p-4">
          <Tabs
            tabs={[
              { value: 'overview', label: 'Overview', icon: Home },
              { value: 'schedule', label: `Rent schedule (${schedule.length})`, icon: CalendarDays },
              { value: 'payments', label: `Payments (${data.payments?.length || 0})`, icon: Receipt },
              { value: 'maintenance', label: `Maintenance (${data.maintenance?.length || 0})`, icon: Wrench },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>

        {tab === 'overview' && (
          <div className="grid gap-5 p-5 xl:grid-cols-[1.4fr_1fr]">
            <div className="space-y-5">
              <div className="overflow-hidden rounded-2xl border border-navy-100">
                <div className="h-44 bg-navy-100">
                  {getCover(rental.property) && <img src={getCover(rental.property)} alt="" className="h-full w-full object-cover" />}
                </div>
                <div className="p-4">
                  <p className="font-display text-lg font-extrabold text-navy-900">{rental.property?.title}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-navy-500"><MapPin className="h-3.5 w-3.5" />{[rental.property?.address?.line1, rental.property?.address?.city, rental.property?.address?.state].filter(Boolean).join(', ')}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge status={rental.status} dot />
                    <Badge tone="slate" size="sm">{rental.property?.type}</Badge>
                    <Badge tone="slate" size="sm">{rental.property?.bedrooms || 0} BHK</Badge>
                    <Badge tone="slate" size="sm">{Number(rental.property?.area || 0).toLocaleString('en-IN')} sqft</Badge>
                  </div>
                </div>
              </div>

              <Card>
                <CardHeader title="Rent schedule" subtitle={`${schedule.filter((i) => i.status === 'paid').length} of ${schedule.length} instalments paid`} icon={CalendarDays} action={<Button size="xs" variant="ghost" onClick={() => setTab('schedule')}>View all</Button>} />
                <div className="divide-y divide-navy-100">
                  {schedule.slice(0, 5).map((i) => (
                    <div key={i._id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div>
                        <p className="font-mono text-[11px] font-bold text-navy-900">{i.period}</p>
                        <p className="text-[10px] text-navy-400">Due {formatDate(i.dueDate)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-navy-800">{formatINR(i.amount)}</span>
                        <Badge status={i.status} size="sm" />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            <div className="space-y-5">
              <Card>
                <CardHeader title="Parties" subtitle="People responsible for this lease" icon={User} />
                <div className="divide-y divide-navy-50 px-4">
                  <div className="flex items-center gap-3 py-3">
                    <Avatar user={rental.tenant} />
                    <div className="min-w-0 flex-1"><p className="text-xs font-bold text-navy-900">{rental.tenant?.name}</p><p className="text-[10px] text-navy-500">{rental.tenant?.email}</p></div>
                    <Badge tone="blue" size="sm">customer</Badge>
                  </div>
                  <div className="flex items-center gap-3 py-3">
                    <Avatar user={rental.owner} />
                    <div className="min-w-0 flex-1"><p className="text-xs font-bold text-navy-900">{rental.owner?.name}</p><p className="text-[10px] text-navy-500">{rental.owner?.email}</p></div>
                    <Badge tone="violet" size="sm">owner</Badge>
                  </div>
                  {rental.agent && (
                    <div className="flex items-center gap-3 py-3">
                      <Avatar user={rental.agent} />
                      <div className="min-w-0 flex-1"><p className="text-xs font-bold text-navy-900">{rental.agent?.name}</p><p className="text-[10px] text-navy-500">{rental.agent?.email}</p></div>
                      <Badge tone="slate" size="sm">agent</Badge>
                    </div>
                  )}
                </div>
              </Card>

              <Card>
                <CardHeader title="Lease terms" icon={ShieldCheck} action={isHost && <Button size="xs" variant="ghost" icon={Pencil} onClick={openTerms}>Edit</Button>} />
                <div className="px-4 py-2">
                  <InfoRow label="Start date" value={formatDate(rental.startDate)} icon={CalendarDays} />
                  <InfoRow label="End date" value={formatDate(rental.endDate)} icon={CalendarDays} />
                  <InfoRow label="Monthly rent" value={formatINR(rental.rentAmount)} icon={Wallet} />
                  <InfoRow label="Deposit held" value={formatINR(rental.deposit?.heldAmount || 0)} icon={Banknote} />
                  <InfoRow label="Maintenance charge" value={formatINR(rental.maintenanceCharge || 0)} icon={Wrench} />
                  <InfoRow label="Rent due day" value={`${rental.dueDay || 5} of each month`} icon={Clock} />
                  <InfoRow label="Late fee" value={formatINR(rental.lateFeeConfig?.amount || 0)} icon={AlertTriangle} />
                  {rental.notes && <InfoRow label="Notes" value={rental.notes} icon={FileText} />}
                </div>
              </Card>

              {isHost && rental.deposit?.status === 'held' && (
                <Card className="p-4">
                  <p className="text-sm font-bold text-navy-900">Security deposit</p>
                  <p className="mt-1 text-xs text-navy-500">₹{Number(rental.deposit.heldAmount || 0).toLocaleString('en-IN')} held · ₹{Number(rental.deposit.refundedAmount || 0).toLocaleString('en-IN')} refunded</p>
                  <Button size="sm" variant="outline" icon={Undo2} className="mt-3" onClick={openRefund}>Record refund</Button>
                </Card>
              )}
            </div>
          </div>
        )}

        {tab === 'schedule' && (
          <div>
            {Number(scheduleSummary.outstanding) > 0 && (
              <Alert tone="warning" className="m-4" icon={AlertTriangle} title="Outstanding rent">
                {formatINR(scheduleSummary.outstanding)} is pending across your rent schedule. Pay the oldest due instalment first to avoid late fees.
              </Alert>
            )}
            <DataTable
              rows={schedule}
              columns={scheduleColumns}
              empty={<EmptyState icon={CalendarDays} title="No rent schedule" description="The schedule is generated automatically when the agreement becomes active." />}
            />
          </div>
        )}

        {tab === 'payments' && (
          <DataTable
            rows={data.payments || []}
            columns={paymentColumns}
            empty={<EmptyState icon={Receipt} title="No payments yet" description="Rent and deposit payments will appear here with downloadable receipts." action={isCustomer ? <Button size="sm" onClick={() => setTab('schedule')}>View schedule</Button> : null} />}
          />
        )}

        {tab === 'maintenance' && (
          <div>
            <DataTable
              rows={data.maintenance || []}
              columns={[
                { key: 'title', header: 'Request', render: (m) => <div><p className="text-xs font-bold text-navy-900">{m.title}</p><p className="text-[10px] text-navy-400">{m.requestNumber || ''} · {timeAgo(m.createdAt)}</p></div> },
                { key: 'category', header: 'Category', render: (m) => <Badge tone="slate" size="sm">{titleCase(m.category)}</Badge> },
                { key: 'priority', header: 'Priority', render: (m) => <Badge status={m.priority} size="sm" /> },
                { key: 'status', header: 'Status', render: (m) => <Badge status={m.status} dot /> },
                { key: 'date', header: 'Created', render: (m) => formatDate(m.createdAt) },
              ]}
              empty={<EmptyState icon={Wrench} title="No maintenance requests" description="Requests linked to this rental will appear here." />}
            />
            <div className="p-4"><Button to="/dashboard/maintenance" size="sm" variant="outline" iconRight={ArrowLeft}>Go to maintenance</Button></div>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(modal)}
        onClose={() => setModal(null)}
        title={modal?.kind === 'renew' ? 'Renew this lease' : modal?.kind === 'terms' ? 'Edit lease terms' : modal?.kind === 'refund' ? 'Record deposit refund' : modal?.kind === 'cancel' ? 'Cancel this rental' : 'Terminate this lease'}
        description={rental.rentalCode}
        footer={
          modal?.kind === 'renew' ? (
            <><Button variant="outline" onClick={() => setModal(null)}>Cancel</Button><Button icon={RotateCw} loading={busy === 'renew'} onClick={() => runAction('renew', () => api.post(`/rentals/${id}/renew`, { endDate: modal.form.endDate, rentAmount: Number(modal.form.rentAmount) }), 'Lease renewed')}>Renew lease</Button></>
          ) : modal?.kind === 'terms' ? (
            <><Button variant="outline" onClick={() => setModal(null)}>Cancel</Button><Button icon={CheckCircle2} loading={busy === 'terms'} onClick={() => runAction('terms', () => api.patch(`/rentals/${id}`, { dueDay: Number(modal.form.dueDay), maintenanceCharge: Number(modal.form.maintenanceCharge), notes: modal.form.notes }), 'Lease terms updated')}>Save terms</Button></>
          ) : modal?.kind === 'refund' ? (
            <><Button variant="outline" onClick={() => setModal(null)}>Cancel</Button><Button icon={Undo2} loading={busy === 'refund'} onClick={() => runAction('refund', () => api.post(`/rentals/${id}/refund-deposit`, { amount: Number(modal.form.amount), notes: modal.form.notes, deductions: modal.form.deductions ? modal.form.deductions.split(',').map((s) => s.trim()) : [] }), 'Deposit refund recorded')}>Record refund</Button></>
          ) : modal?.kind === 'cancel' ? (
            <><Button variant="outline" onClick={() => setModal(null)}>Keep lease</Button><Button variant="danger" icon={XCircle} loading={busy === 'cancel'} disabled={quote && !quote.eligible} onClick={() => runAction('cancel', () => api.post(`/rentals/${id}/cancel`, { reason: modal.form.reason }), 'Lease cancelled')}>Cancel rental</Button></>
          ) : (
            <><Button variant="outline" onClick={() => setModal(null)}>Cancel</Button><Button variant="danger" icon={XCircle} loading={busy === 'terminate'} onClick={() => runAction('terminate', () => api.post(`/rentals/${id}/terminate`, { reason: modal.form.reason }), 'Lease terminated')}>Terminate lease</Button></>
          )
        }
      >
        {modal?.kind === 'renew' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="New end date" type="date" required value={modal.form.endDate} onChange={(e) => setModal((m) => ({ ...m, form: { ...m.form, endDate: e.target.value } }))} />
            <Input label="New monthly rent (₹)" type="number" min="1" required value={modal.form.rentAmount} onChange={(e) => setModal((m) => ({ ...m, form: { ...m.form, rentAmount: e.target.value } }))} />
            <Alert tone="info" className="sm:col-span-2">A new rent schedule will be appended from the day after the current end date. The customer will be notified automatically.</Alert>
          </div>
        )}
        {modal?.kind === 'terms' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Rent due day" required options={Array.from({ length: 28 }, (_, i) => ({ value: i + 1, label: `${i + 1}` }))} value={modal.form.dueDay} onChange={(e) => setModal((m) => ({ ...m, form: { ...m.form, dueDay: Number(e.target.value) } }))} />
            <Input label="Monthly maintenance charge (₹)" type="number" min="0" value={modal.form.maintenanceCharge} onChange={(e) => setModal((m) => ({ ...m, form: { ...m.form, maintenanceCharge: e.target.value } }))} />
            <Textarea label="Internal notes" rows={3} value={modal.form.notes} onChange={(e) => setModal((m) => ({ ...m, form: { ...m.form, notes: e.target.value } }))} containerClassName="sm:col-span-2" />
          </div>
        )}
        {modal?.kind === 'refund' && (
          <div className="space-y-4">
            <Input label="Refund amount (₹)" type="number" min="1" max={Math.max(0, (rental.deposit?.heldAmount || 0) - (rental.deposit?.refundedAmount || 0))} required value={modal.form.amount} onChange={(e) => setModal((m) => ({ ...m, form: { ...m.form, amount: e.target.value } }))} />
            <Input label="Deductions (comma separated)" value={modal.form.deductions} onChange={(e) => setModal((m) => ({ ...m, form: { ...m.form, deductions: e.target.value } }))} placeholder="e.g. Repairs ₹2,000, Cleaning ₹1,500" />
            <Textarea label="Note to customer" rows={3} value={modal.form.notes} onChange={(e) => setModal((m) => ({ ...m, form: { ...m.form, notes: e.target.value } }))} />
          </div>
        )}
        {modal?.kind === 'terminate' && (
          <Textarea label="Reason (sent to the customer)" rows={3} required value={modal.form.reason} onChange={(e) => setModal((m) => ({ ...m, form: { ...m.form, reason: e.target.value } }))} placeholder="Explain why the lease is ending." />
        )}
        {modal?.kind === 'cancel' && (
          <div className="space-y-4">
            {quote && !quote.eligible && <Alert tone="warning" icon={AlertTriangle} title="Cancellation not available yet">{quote.reason}</Alert>}
            <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-3">
              <InfoRow label="Outstanding rent & fees" value={formatINR(quote?.outstanding ?? rental.outstanding)} icon={AlertTriangle} />
              <InfoRow label="Security deposit held" value={formatINR(quote?.availableDeposit ?? rental.deposit?.heldAmount)} icon={Banknote} />
              <InfoRow label="Deposit refunded now" value={formatINR(quote?.refundAmount ?? 0)} icon={Undo2} />
            </div>
            <Alert tone={quote?.outstanding > 0 ? 'warning' : 'info'}>
              {quote?.outstanding > 0
                ? `You still owe ${formatINR(quote.outstanding)}. The lease will close, but the deposit will not be refunded until you clear the dues. Use “Release deposit” after paying them.`
                : 'All dues are clear. The available security deposit will be refunded through Razorpay when you confirm.'}
            </Alert>
            <Textarea label="Reason for cancellation" rows={3} required value={modal.form.reason} onChange={(e) => setModal((m) => ({ ...m, form: { ...m.form, reason: e.target.value } }))} placeholder="Tell the owner why you are ending the lease." />
          </div>
        )}
      </Modal>

    </div>
  );
}
