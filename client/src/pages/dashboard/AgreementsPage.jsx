import { useCallback, useEffect, useState } from 'react';
import {
  FileSignature, RefreshCw, Plus, Eye, Download, CheckCircle2, XCircle,
  PenLine, Ban, AlertTriangle, FileText, CalendarDays, Wallet, User, Building2,
  Clock, ShieldCheck, ArrowRight,
} from 'lucide-react';
import api, { downloadFile, getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Input, Select, Textarea, Badge, Card, CardHeader, EmptyState,
  Pagination, Tabs, Alert, StatCard, Avatar, InfoRow,
} from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';
import { DataTable } from '../../components/ui/DataTable';
import { formatINR, formatDate, formatDateTime, timeAgo, titleCase, toDateInput, STATUS_LABELS } from '../../lib/utils';
import { isBlank, isEmail, isNonNegativeNumber, isPositiveNumber } from '../../lib/validation';

const TABS = [
  { value: '', label: 'All' },
  { value: 'pending_owner', label: 'Needs my signature' },
  { value: 'pending_tenant', label: 'Awaiting customer' },
  { value: 'active', label: 'Active' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'terminated', label: 'Terminated' },
];

const addMonths = (date, n) => {
  const d = new Date(date);
  d.setMonth(d.getMonth() + n);
  return d;
};

export default function AgreementsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isHost = ['owner', 'superadmin'].includes(user?.role);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [signOpen, setSignOpen] = useState(null);
  const [signForm, setSignForm] = useState({ name: user?.name || '', accepted: false });
  const [rejecting, setRejecting] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [apps, setApps] = useState([]);
  const [properties, setProperties] = useState([]);
  const [form, setForm] = useState({
    application: '', property: '', tenantEmail: '', startDate: toDateInput(new Date()),
    endDate: toDateInput(addMonths(new Date(), 11)), monthlyRent: '', securityDeposit: '', dueDay: 5,
    noticePeriodDays: 30, terms: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 15 };
      if (status) params.status = status;
      const res = await api.get('/agreements', { params });
      setRows(res.data.data || []);
      setMeta(res.data.meta || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => { load(); }, [load]);

  const openDetail = async (row) => {
    setDetail(row);
    setDetailLoading(true);
    try {
      const res = await api.get(`/agreements/${row._id}`);
      setDetail(res.data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const openSign = (row) => {
    setSignOpen(row);
    setSignForm({ name: user?.name || '', accepted: false });
    setDetail(null);
  };

  const sign = async () => {
    if (signForm.name.trim().length < 2) {
      toast.warning('Type your full legal name to sign');
      return;
    }
    if (!signForm.accepted) {
      toast.warning('Please accept the agreement terms');
      return;
    }
    setBusy('sign');
    try {
      const res = await api.post(`/agreements/${signOpen._id}/sign`, { name: signForm.name.trim(), accepted: true });
      toast.success(res.data.message || 'Signature recorded');
      setSignOpen(null);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const reject = async () => {
    if (rejectReason.trim().length < 5) {
      toast.warning('Add a short reason so the other party understands');
      return;
    }
    setBusy('reject');
    try {
      const res = await api.post(`/agreements/${rejecting._id}/reject`, { reason: rejectReason.trim() });
      toast.success(res.data.message || 'Agreement rejected');
      setRejecting(null);
      setRejectReason('');
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const openCreate = async () => {
    setCreateOpen(true);
    if (isHost) {
      try {
        const [appRes, propRes] = await Promise.all([
          api.get('/applications', { params: { status: 'approved', limit: 100 } }).catch(() => ({ data: { data: [] } })),
          api.get('/properties/mine', { params: { limit: 100 } }).catch(() => ({ data: { data: [] } })),
        ]);
        setApps(appRes.data.data || []);
        setProperties(propRes.data.data || []);
      } catch (err) {
        toast.error(err.message);
      }
    }
  };

  const selectApplication = (id) => {
    const app = apps.find((a) => a._id === id);
    setForm((f) => ({
      ...f,
      application: id,
      property: app?.property?._id || f.property,
      startDate: toDateInput(app?.moveInDate || f.startDate),
      monthlyRent: app?.property?.rent || f.monthlyRent,
      securityDeposit: app?.property?.deposit || f.securityDeposit,
    }));
  };

  const createAgreement = async () => {
    if (isBlank(form.startDate) || isBlank(form.endDate)) {
      toast.warning('Choose the agreement start and end dates');
      return;
    }
    if (Number.isNaN(new Date(form.startDate).getTime()) || Number.isNaN(new Date(form.endDate).getTime())) {
      toast.warning('Enter valid agreement dates');
      return;
    }
    if (new Date(form.endDate) <= new Date(form.startDate)) {
      toast.warning('End date must be after the start date');
      return;
    }
    if (!form.application && (!form.property || !form.tenantEmail.trim())) {
      toast.warning('Select an approved application, or a property and customer email');
      return;
    }
    if (!form.application && !isEmail(form.tenantEmail)) {
      toast.warning('Enter a valid customer email address');
      return;
    }
    if (!isPositiveNumber(form.monthlyRent)) {
      toast.warning('Enter a monthly rent greater than 0');
      return;
    }
    if (!isBlank(form.securityDeposit) && !isNonNegativeNumber(form.securityDeposit)) {
      toast.warning('Security deposit cannot be negative');
      return;
    }
    if (!Number.isInteger(Number(form.dueDay)) || Number(form.dueDay) < 1 || Number(form.dueDay) > 28) {
      toast.warning('Rent due day must be between 1 and 28');
      return;
    }
    if (!Number.isInteger(Number(form.noticePeriodDays)) || Number(form.noticePeriodDays) < 0 || Number(form.noticePeriodDays) > 180) {
      toast.warning('Notice period must be between 0 and 180 days');
      return;
    }
    if (!isBlank(form.terms) && form.terms.trim().length < 20) {
      toast.warning('Custom terms must be at least 20 characters, or leave them blank');
      return;
    }
    setBusy('create');
    try {
      const payload = {
        startDate: form.startDate,
        endDate: form.endDate,
        monthlyRent: Number(form.monthlyRent) || 1,
        securityDeposit: Number(form.securityDeposit) || 0,
        dueDay: Number(form.dueDay),
        noticePeriodDays: Number(form.noticePeriodDays),
      };
      if (form.application) payload.application = form.application;
      else {
        payload.property = form.property;
        payload.tenantEmail = form.tenantEmail.trim();
      }
      if (form.terms.trim().length >= 20) payload.terms = form.terms.trim();
      const res = await api.post('/agreements', payload);
      toast.success(res.data.message || 'Agreement created');
      setCreateOpen(false);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const download = (row) => downloadFile(`/agreements/${row._id}/pdf`, `${row.agreementNumber || 'agreement'}.pdf`)
    .catch((err) => toast.error(err.message));

  const myRole = (a) => {
    if (!a) return 'viewer';
    if (String(a.owner?._id || a.owner) === String(user?._id)) return 'owner';
    if (String(a.tenant?._id || a.tenant) === String(user?._id)) return 'customer';
    return 'viewer';
  };

  const canSign = (a) => {
    if (!a) return false;
    const role = myRole(a);
    if (['active', 'terminated', 'expired', 'rejected'].includes(a.status)) return false;
    if (role === 'owner') return !a.signatures?.owner?.accepted;
    if (role === 'customer') return !a.signatures?.tenant?.accepted;
    return false;
  };

  const columns = [
    {
      key: 'number', header: 'Agreement',
      render: (a) => (
        <div>
          <p className="font-mono text-[11px] font-bold text-brand-700">{a.agreementNumber}</p>
          <p className="text-[10px] text-navy-400">v{a.version || 1} · {timeAgo(a.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'property', header: 'Property',
      render: (a) => (
        <div className="min-w-0 max-w-[230px]">
          <p className="truncate text-[13px] font-bold text-navy-900">{a.property?.title || 'Removed listing'}</p>
          <p className="text-[10px] text-navy-500">{a.property?.address?.city || '—'} · {formatINR(a.monthlyRent)}/mo</p>
        </div>
      ),
    },
    {
      key: 'party', header: isHost ? 'Customer' : 'Owner',
      render: (a) => {
        const p = isHost ? a.tenant : a.owner;
        return (
          <div className="flex items-center gap-2">
            <Avatar user={p} size="sm" />
            <div className="min-w-0"><p className="truncate text-xs font-semibold text-navy-800">{p?.name || '—'}</p><p className="truncate text-[10px] text-navy-400">{p?.email}</p></div>
          </div>
        );
      },
    },
    {
      key: 'term', header: 'Term',
      render: (a) => <div className="text-[11px] text-navy-500"><p>{formatDate(a.startDate)} → {formatDate(a.endDate)}</p><p>Due day {a.dueDay || 5}</p></div>,
    },
    {
      key: 'signatures', header: 'Signatures',
      render: (a) => (
        <div className="flex flex-wrap gap-1">
          <Badge tone={a.signatures?.owner?.accepted ? 'emerald' : 'amber'} size="sm">owner {a.signatures?.owner?.accepted ? '✓' : '·'}</Badge>
          <Badge tone={a.signatures?.tenant?.accepted ? 'emerald' : 'amber'} size="sm">customer {a.signatures?.tenant?.accepted ? '✓' : '·'}</Badge>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (a) => <Badge status={a.status} dot /> },
    {
      key: 'actions', header: '', align: 'right',
      render: (a) => (
        <div className="flex justify-end gap-1">
          <Button variant="outline" size="xs" icon={Eye} onClick={() => openDetail(a)}>View</Button>
          <Button variant="ghost" size="xs" icon={Download} onClick={() => download(a)} title="Download PDF" />
          {canSign(a) && <Button size="xs" icon={PenLine} onClick={() => openSign(a)}>Sign</Button>}
        </div>
      ),
    },
  ];

  const needsMySignature = rows.filter(canSign).length;
  const statusLabel = STATUS_LABELS[status] || TABS.find((t) => t.value === status)?.label || status.replace(/_/g, ' ');

  return (
    <div>
      <PageHeader
        title="Rental agreements"
        description="Review lease terms, e-sign securely and download the executed agreement. Both signatures activate the lease automatically."
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>
            {isHost && <Button size="sm" icon={Plus} onClick={openCreate}>New agreement</Button>}
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <StatCard label="Total agreements" value={meta.total} icon={FileSignature} />
        <StatCard label="Need my signature" value={needsMySignature} icon={PenLine} tone="amber" hint="On this page" />
        <StatCard label="Awaiting customer" value={rows.filter((a) => a.status === 'pending_tenant').length} icon={Clock} tone="violet" hint="On this page" />
        <StatCard label="Active leases" value={rows.filter((a) => a.status === 'active').length} icon={CheckCircle2} tone="emerald" hint="On this page" />
      </div>

      {error && <Alert tone="error" className="mb-4" title="Could not load agreements">{error}</Alert>}

      <Card className="overflow-hidden">
        <div className="border-b border-navy-100 p-4">
          <Tabs tabs={TABS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} className="border-0 p-0" />
        </div>
        <DataTable
          rows={rows}
          columns={columns}
          loading={loading}
          empty={
            <EmptyState
              icon={FileSignature}
              title={status ? `No agreements (${statusLabel})` : 'No agreements yet'}
              description={isHost ? 'Approve a rental application and an agreement will be generated for e-signature.' : 'When an owner creates an agreement for you, it will appear here for review.'}
              action={isHost ? <Button size="sm" icon={Plus} onClick={openCreate}>Create agreement</Button> : <Button to="/dashboard/applications" size="sm" variant="outline">My applications</Button>}
            />
          }
        />
        {rows.length > 0 && <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />}
      </Card>

      <Alert tone="info" icon={ShieldCheck} className="mt-5" title="Legally binding e-signature">
        Signing records your name, timestamp, IP address and user agent. Once both parties sign, PropertyHub activates the lease, generates the rent schedule and marks the listing occupied.
      </Alert>

      {/* Detail */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.agreementNumber || 'Agreement'}
        description={detail?.property?.title}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setDetail(null)}>Close</Button>
            <Button variant="outline" icon={Download} onClick={() => download(detail)} loading={busy === 'pdf'}>Download PDF</Button>
            {canSign(detail) && <Button icon={PenLine} onClick={() => openSign(detail)}>Sign now</Button>}
          </>
        }
      >
        {detailLoading ? (
          <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton h-12 rounded-lg" />)}</div>
        ) : detail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge status={detail.status} dot />
              <Badge tone="slate" size="sm">version {detail.version || 1}</Badge>
              {detail.bothSigned && <Badge tone="emerald" size="sm">both signed</Badge>}
              {detail.rental && <Badge tone="blue" size="sm">lease activated</Badge>}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Card className="p-4">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-navy-400"><User className="h-3.5 w-3.5" />Parties</p>
                <div className="mt-3 space-y-2">
                  <div className="flex items-center gap-2"><Avatar user={detail.owner} size="sm" /><div><p className="text-xs font-bold text-navy-900">{detail.owner?.name}</p><p className="text-[10px] text-navy-500">Owner</p></div></div>
                  <div className="flex items-center gap-2"><Avatar user={detail.tenant} size="sm" /><div><p className="text-xs font-bold text-navy-900">{detail.tenant?.name}</p><p className="text-[10px] text-navy-500">Customer</p></div></div>
                </div>
              </Card>
              <Card className="p-4">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-navy-400"><Wallet className="h-3.5 w-3.5" />Financials</p>
                <div className="mt-1">
                  <InfoRow label="Monthly rent" value={formatINR(detail.monthlyRent)} icon={Wallet} />
                  <InfoRow label="Security deposit" value={formatINR(detail.securityDeposit)} icon={Wallet} />
                  <InfoRow label="Rent due day" value={`${detail.dueDay || 5} of each month`} icon={CalendarDays} />
                  <InfoRow label="Escalation" value={`${detail.rentEscalationPercent || 0}%`} icon={ArrowRight} />
                </div>
              </Card>
            </div>

            <Card className="p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-navy-400"><CalendarDays className="h-3.5 w-3.5" />Tenure</p>
              <div className="mt-1 grid gap-1 sm:grid-cols-2">
                <InfoRow label="Start date" value={formatDate(detail.startDate)} />
                <InfoRow label="End date" value={formatDate(detail.endDate)} />
                <InfoRow label="Notice period" value={`${detail.noticePeriodDays || 30} days`} />
                <InfoRow label="Sent for signature" value={formatDateTime(detail.sentAt)} />
              </div>
            </Card>

            <div className="grid gap-3 sm:grid-cols-2">
              {[{ key: 'owner', label: 'Owner' }, { key: 'tenant', label: 'Customer' }].map(({ key, label }) => (
                <Card key={key} className={detail.signatures?.[key]?.accepted ? 'border-emerald-200 bg-emerald-50/40 p-4' : 'border-amber-200 bg-amber-50/40 p-4'}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold capitalize text-navy-900">{label} signature</p>
                    {detail.signatures?.[key]?.accepted ? <Badge tone="emerald" size="sm" dot>signed</Badge> : <Badge tone="amber" size="sm" dot>pending</Badge>}
                  </div>
                  {detail.signatures?.[key]?.accepted ? (
                    <div className="mt-2 text-[11px] text-navy-600">
                      <p><span className="font-semibold text-navy-900">{detail.signatures[key].name}</span> · {formatDateTime(detail.signatures[key].signedAt)}</p>
                      <p className="mt-0.5 text-navy-400">{detail.signatures[key].ip}</p>
                    </div>
                  ) : <p className="mt-2 text-[11px] text-navy-500">Waiting for this party to review and accept the terms.</p>}
                </Card>
              ))}
            </div>

            <Card className="p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-navy-400"><FileText className="h-3.5 w-3.5" />Agreement text</p>
              <p className="mt-2 max-h-52 overflow-y-auto whitespace-pre-line text-xs leading-relaxed text-navy-700">{detail.terms}</p>
              {detail.clauses?.length > 0 && (
                <div className="mt-3 space-y-2 border-t border-navy-100 pt-3">
                  {detail.clauses.map((c, i) => (
                    <div key={i}><p className="text-[11px] font-bold text-navy-800">{i + 1}. {c.title}</p><p className="text-[11px] text-navy-600">{c.body}</p></div>
                  ))}
                </div>
              )}
            </Card>

            {detail.rejectionReason && <Alert tone="error" title="Rejected">{detail.rejectionReason}</Alert>}

            {detail.status !== 'active' && detail.status !== 'terminated' && (
              <div className="flex justify-end border-t border-navy-100 pt-3">
                <Button variant="ghost" icon={Ban} className="text-rose-600" onClick={() => { setRejecting(detail); setRejectReason(''); setDetail(null); }}>Reject agreement</Button>
              </div>
            )}
          </div>
        ) : <Alert tone="error">Could not load this agreement.</Alert>}
      </Modal>

      {/* Sign */}
      <Modal
        open={Boolean(signOpen)}
        onClose={() => setSignOpen(null)}
        title="E-sign this agreement"
        description={signOpen?.agreementNumber}
        footer={<><Button variant="outline" onClick={() => setSignOpen(null)}>Cancel</Button><Button icon={PenLine} onClick={sign} loading={busy === 'sign'} disabled={!signForm.accepted}>Sign agreement</Button></>}
      >
        <Alert tone="warning" icon={AlertTriangle} className="mb-4" title="Read before you sign">
          Your electronic signature is legally binding. It will be stored with a timestamp, your IP address and browser details.
        </Alert>
        <div className="space-y-4">
          <InfoRow label="Property" value={signOpen?.property?.title} icon={Building2} />
          <InfoRow label="Monthly rent" value={formatINR(signOpen?.monthlyRent)} icon={Wallet} />
          <InfoRow label="Term" value={`${formatDate(signOpen?.startDate)} → ${formatDate(signOpen?.endDate)}`} icon={CalendarDays} />
          <Input label="Full legal name" required value={signForm.name} onChange={(e) => setSignForm((f) => ({ ...f, name: e.target.value }))} />
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-navy-100 p-3">
            <input type="checkbox" checked={signForm.accepted} onChange={(e) => setSignForm((f) => ({ ...f, accepted: e.target.checked }))} className="mt-0.5 h-4 w-4 accent-brand-600" />
            <span className="text-xs leading-relaxed text-navy-700">I have read and accept the agreement terms, clauses and rent schedule. I agree that my electronic signature binds me to this agreement.</span>
          </label>
          <Button variant="ghost" size="sm" icon={FileText} onClick={() => download(signOpen)}>Download and read the PDF first</Button>
        </div>
      </Modal>

      {/* Reject */}
      <Modal
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="Reject this agreement?"
        description={rejecting?.agreementNumber}
        footer={<><Button variant="outline" onClick={() => setRejecting(null)}>Cancel</Button><Button variant="danger" icon={XCircle} onClick={reject} loading={busy === 'reject'}>Reject agreement</Button></>}
      >
        <Alert tone="error" className="mb-4" title="This ends the agreement">The other party will be notified immediately and asked to resolve the issue.</Alert>
        <Textarea label="Reason" rows={3} required value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Explain what needs to change." />
      </Modal>

      {/* Create */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create a rental agreement"
        description="The agreement is sent to the owner and customer for e-signature."
        size="lg"
        footer={<><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button icon={Plus} onClick={createAgreement} loading={busy === 'create'}>Create agreement</Button></>}
      >
        <div className="space-y-4">
          {apps.length > 0 && (
            <Select
              label="Start from an approved application"
              placeholder="Choose an application (optional)"
              options={apps.map((a) => ({ value: a._id, label: `${a.applicant?.name || 'Applicant'} · ${a.property?.title || 'Property'}` }))}
              value={form.application}
              onChange={(e) => selectApplication(e.target.value)}
              hint="Selecting an application fills the property and tenancy details automatically."
            />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Start date" type="date" required value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
            <Input label="End date" type="date" required value={form.endDate} onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} />
            <Input label="Monthly rent (₹)" type="number" min="1" required value={form.monthlyRent} onChange={(e) => setForm((f) => ({ ...f, monthlyRent: e.target.value }))} />
            <Input label="Security deposit (₹)" type="number" min="0" value={form.securityDeposit} onChange={(e) => setForm((f) => ({ ...f, securityDeposit: e.target.value }))} />
            <Select label="Rent due day" required options={Array.from({ length: 28 }, (_, i) => ({ value: i + 1, label: `${i + 1}` }))} value={form.dueDay} onChange={(e) => setForm((f) => ({ ...f, dueDay: Number(e.target.value) }))} />
            <Input label="Notice period (days)" type="number" min="0" max="180" required value={form.noticePeriodDays} onChange={(e) => setForm((f) => ({ ...f, noticePeriodDays: e.target.value }))} />
            {!form.application && (
              <>
                <Input label="Customer email" required type="email" value={form.tenantEmail} onChange={(e) => setForm((f) => ({ ...f, tenantEmail: e.target.value }))} placeholder="customer@example.com" containerClassName="sm:col-span-2" />
                <Select
                  label="Property"
                  required
                  placeholder={properties.length ? 'Select your property' : 'No managed properties found'}
                  options={properties.map((p) => ({ value: p._id, label: `${p.title} · ${p.address?.city || ''}` }))}
                  value={form.property}
                  onChange={(e) => setForm((f) => ({ ...f, property: e.target.value }))}
                  containerClassName="sm:col-span-2"
                  hint="Use an approved application above, or enter a customer email and choose one of your managed properties."
                />
              </>
            )}
            <Textarea label="Custom terms (optional)" rows={4} value={form.terms} onChange={(e) => setForm((f) => ({ ...f, terms: e.target.value }))} containerClassName="sm:col-span-2" hint="Leave blank to use PropertyHub's standard rental terms. Minimum 20 characters if provided." />
          </div>
        </div>
      </Modal>
    </div>
  );
}
