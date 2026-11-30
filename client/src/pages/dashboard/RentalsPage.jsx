import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ScrollText, RefreshCw, Search, Plus, Eye, CalendarClock, Wallet, Wrench,
  Home, ArrowRight, AlertTriangle, CheckCircle2, XCircle, FileText,
} from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Input, Select, Badge, Card, EmptyState, Pagination, Tabs,
  Alert, StatCard, Avatar, Textarea,
} from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';
import { DataTable } from '../../components/ui/DataTable';
import { formatINR, formatDate, formatDateTime, timeAgo, titleCase, toDateInput } from '../../lib/utils';
import { isBlank, isPositiveNumber } from '../../lib/validation';

const TABS = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'ending', label: 'Ending soon' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'ended', label: 'Ended' },
  { value: 'terminated', label: 'Terminated' },
];

export default function RentalsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const isHost = ['owner', 'agent', 'superadmin'].includes(user?.role);
  const canCreate = ['owner', 'superadmin'].includes(user?.role);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [mine, setMine] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(params.get('status') || '');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [termReason, setTermReason] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [options, setOptions] = useState({ properties: [], tenants: [] });
  const [form, setForm] = useState({ property: '', tenant: '', startDate: toDateInput(new Date()), endDate: '', rentAmount: '', depositAmount: '', dueDay: 5 });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const query = { page, limit: 15 };
      if (status) query.status = status;
      const [listRes, myRes] = await Promise.all([
        api.get('/rentals', { params: query }),
        user?.role === 'customer' ? api.get('/rentals/my').catch(() => null) : Promise.resolve(null),
      ]);
      setRows(listRes.data.data || []);
      setMeta(listRes.data.meta || { page: 1, pages: 1, total: 0 });
      setMine(myRes?.data?.data || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, status, user?.role]);

  useEffect(() => { load(); }, [load]);

  const openCreate = async () => {
    setCreateOpen(true);
    setForm({ property: '', tenant: '', startDate: toDateInput(new Date()), endDate: '', rentAmount: '', depositAmount: '', dueDay: 5 });
    try {
      const [props, customers] = await Promise.all([
        api.get('/properties/lease-options'),
        api.get('/users/directory/customers'),
      ]);
      const tenants = (customers.data.data || [])
        .filter((u) => u?._id)
        .map((u) => ({ _id: u._id, name: u.name, email: u.email, phone: u.phone }));
      setOptions({ properties: props.data.data || [], tenants });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const selectProperty = (id) => {
    const property = options.properties.find((p) => p._id === id);
    setForm((f) => ({
      ...f,
      property: id,
      rentAmount: property?.rent || '',
      depositAmount: property?.deposit || '',
    }));
  };

  const createLease = async () => {
    if (!form.property || !form.tenant || isBlank(form.startDate) || isBlank(form.endDate)) {
      toast.warning('Select a property, customer, start date and end date');
      return;
    }
    if (Number.isNaN(new Date(form.startDate).getTime()) || Number.isNaN(new Date(form.endDate).getTime())) {
      toast.warning('Enter valid lease dates');
      return;
    }
    if (new Date(form.endDate) <= new Date(form.startDate)) {
      toast.warning('End date must be after the start date');
      return;
    }
    if (!isPositiveNumber(form.rentAmount)) {
      toast.warning('Enter a monthly rent greater than 0');
      return;
    }
    if (!isBlank(form.depositAmount) && Number(form.depositAmount) < 0) {
      toast.warning('Security deposit cannot be negative');
      return;
    }
    if (!Number.isInteger(Number(form.dueDay)) || Number(form.dueDay) < 1 || Number(form.dueDay) > 28) {
      toast.warning('Rent due day must be between 1 and 28');
      return;
    }
    setBusy('create');
    try {
      const res = await api.post('/rentals', {
        property: form.property,
        tenant: form.tenant,
        startDate: form.startDate,
        endDate: form.endDate,
        rentAmount: Number(form.rentAmount) || 0,
        depositAmount: Number(form.depositAmount) || 0,
        dueDay: Number(form.dueDay) || 5,
      });
      toast.success(res.data.message || 'Lease created');
      setCreateOpen(false);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const terminate = async () => {
    if (termReason.trim().length < 5) {
      toast.warning('Add a short reason for the customer');
      return;
    }
    setBusy(`terminate-${confirm._id}`);
    try {
      const res = await api.post(`/rentals/${confirm._id}/terminate`, { reason: termReason.trim() });
      toast.success(res.data.message || 'Lease terminated');
      setConfirm(null);
      setTermReason('');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const columns = [
    {
      key: 'code',
      header: 'Lease',
      render: (r) => (
        <div>
          <p className="font-mono text-[11px] font-bold text-brand-700">{r.rentalCode}</p>
          <p className="text-[10px] text-navy-400">Created {timeAgo(r.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'property',
      header: 'Property',
      render: (r) => (
        <div className="min-w-0 max-w-[260px]">
          <p className="truncate text-[13px] font-bold text-navy-900">{r.property?.title || 'Removed listing'}</p>
          <p className="text-[10px] text-navy-500">{r.property?.address?.city || '—'} · {r.property?.bedrooms || 0} BHK</p>
        </div>
      ),
    },
    {
      key: 'person',
      header: isHost ? 'Customer' : 'Owner',
      render: (r) => {
        const person = isHost ? r.tenant : r.owner;
        return (
          <div className="flex items-center gap-2">
            <Avatar user={person} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-navy-800">{person?.name || '—'}</p>
              <p className="truncate text-[10px] text-navy-400">{person?.email}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'term',
      header: 'Term',
      render: (r) => (
        <div className="text-[11px] text-navy-500">
          <p>{formatDate(r.startDate)} → {formatDate(r.endDate)}</p>
          <p>Due day {r.dueDay || 5}</p>
        </div>
      ),
    },
    {
      key: 'rent',
      header: 'Monthly rent',
      align: 'right',
      render: (r) => (
        <div>
          <p className="text-xs font-bold text-navy-900">{formatINR(r.rentAmount)}</p>
          <p className="text-[10px] text-navy-500">Deposit {formatINR(r.depositAmount)}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <div className="space-y-1">
          <Badge status={r.status} dot>{r.status}</Badge>
          {Number(r.outstanding) > 0 && <Badge tone="rose" size="sm">₹{Number(r.outstanding).toLocaleString('en-IN')} due</Badge>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button to={`/dashboard/rentals/${r._id}`} variant="outline" size="xs" icon={Eye}>Details</Button>
          {canCreate && ['active', 'ending', 'overdue'].includes(r.status) && (
            <Button variant="ghost" size="xs" icon={XCircle} className="text-rose-600 hover:bg-rose-50" onClick={() => { setConfirm(r); setTermReason(''); }}>Terminate</Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={user?.role === 'customer' ? 'My rental' : 'Leases & customers'}
        description={user?.role === 'customer' ? 'Your lease, rent schedule, documents and property details in one place.' : 'Track every active lease, outstanding rent and renewal across your portfolio.'}
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>
            {canCreate && <Button size="sm" icon={Plus} onClick={openCreate}>Create lease</Button>}
          </>
        }
      />

      {mine && (
        <Card className="mb-5 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-100 bg-gradient-to-r from-brand-50 to-white p-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-brand-700">Your active home</p>
              <h2 className="mt-1 font-display text-xl font-extrabold text-navy-900">{mine.rental?.property?.title}</h2>
              <p className="text-xs text-navy-500">Lease {mine.rental?.rentalCode} · until {formatDate(mine.rental?.endDate)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button to={`/dashboard/rentals/${mine.rental._id}`} size="sm" icon={Eye}>Open lease</Button>
              <Button to="/dashboard/payments" size="sm" variant="outline" icon={Wallet}>Pay rent</Button>
            </div>
          </div>
          <div className="grid gap-4 p-5 sm:grid-cols-4">
            <div><p className="text-[11px] text-navy-400">Monthly rent</p><p className="text-lg font-extrabold text-navy-900">{formatINR(mine.rental?.rentAmount)}</p></div>
            <div><p className="text-[11px] text-navy-400">Outstanding</p><p className={`text-lg font-extrabold ${Number(mine.rental?.outstanding) > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{formatINR(mine.rental?.outstanding)}</p></div>
            <div><p className="text-[11px] text-navy-400">Next due</p><p className="text-sm font-bold text-navy-900">{mine.nextDue ? `${formatDate(mine.nextDue.dueDate)} · ${formatINR(mine.nextDue.amount)}` : 'Nothing due'}</p></div>
            <div><p className="text-[11px] text-navy-400">Deposit status</p><p className="text-sm font-bold capitalize text-navy-900">{mine.rental?.deposit?.status || 'pending'}</p></div>
          </div>
        </Card>
      )}

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <StatCard label="Leases" value={meta.total} icon={ScrollText} />
        <StatCard label="Active" value={rows.filter((r) => r.status === 'active').length} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Overdue" value={rows.filter((r) => ['overdue', 'ending'].includes(r.status)).length} icon={AlertTriangle} tone="rose" />
        <StatCard label="Outstanding" value={formatINR(rows.reduce((s, r) => s + Number(r.outstanding || 0), 0))} icon={Wallet} tone="amber" />
      </div>

      {error && <Alert tone="error" className="mb-4" title="Could not load leases">{error}</Alert>}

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
              icon={Home}
              title={status ? `No ${status} leases` : 'No leases yet'}
              description={canCreate ? 'Create a lease directly or approve an application and complete the agreement to activate one.' : 'When a lease is activated by e-signature, it will appear here.'}
              action={canCreate ? <Button size="sm" icon={Plus} onClick={openCreate}>Create lease</Button> : <Button to="/properties" size="sm" variant="outline">Browse homes</Button>}
            />
          }
        />
        {rows.length > 0 && <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />}
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create a lease"
        description="Directly activate a lease for a customer. Applications are the usual path; this is for manually verified rentals."
        size="lg"
        footer={<><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button icon={CheckCircle2} onClick={createLease} loading={busy === 'create'}>Create lease</Button></>}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Property" required placeholder="Select an available property" options={options.properties.map((p) => ({ value: p._id, label: `${p.title} · ${titleCase(p.type)} · ${p.city || ''}` }))} value={form.property} onChange={(e) => selectProperty(e.target.value)} />
          <Select label="Customer" required placeholder={options.tenants.length ? 'Select a PropertyHub customer' : 'No PropertyHub customers found'} options={options.tenants.map((t) => ({ value: t._id, label: `${t.name} · ${t.email}${t.phone ? ` · ${t.phone}` : ''}` }))} value={form.tenant} onChange={(e) => setForm((f) => ({ ...f, tenant: e.target.value }))} />
          <Input label="Start date" type="date" required value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
          <Input label="End date" type="date" required value={form.endDate} onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} />
          <Input label="Monthly rent (₹)" type="number" min="1" required value={form.rentAmount} onChange={(e) => setForm((f) => ({ ...f, rentAmount: e.target.value }))} />
          <Input label="Security deposit (₹)" type="number" min="0" value={form.depositAmount} onChange={(e) => setForm((f) => ({ ...f, depositAmount: e.target.value }))} />
          <Select label="Rent due day" required options={Array.from({ length: 28 }, (_, i) => ({ value: i + 1, label: `${i + 1}` }))} value={form.dueDay} onChange={(e) => setForm((f) => ({ ...f, dueDay: Number(e.target.value) }))} />
        </div>
        {options.tenants.length === 0 && <Alert tone="warning" className="mt-4" title="No PropertyHub customers available">Newly registered customers appear here automatically once their account is active.</Alert>}
      </Modal>

      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title="Terminate this lease?"
        description={confirm?.rentalCode}
        footer={<><Button variant="outline" onClick={() => setConfirm(null)}>Cancel</Button><Button variant="danger" icon={XCircle} onClick={terminate} loading={busy === `terminate-${confirm?._id}`}>Terminate lease</Button></>}
      >
        <Alert tone="warning" className="mb-4" title="This cannot be undone">All pending rent instalments will be waived, the property will become available and the agreement will close.</Alert>
        <Textarea label="Reason (sent to the customer)" rows={3} value={termReason} onChange={(e) => setTermReason(e.target.value)} placeholder="e.g. Mutual agreement to end the rental early." />
      </Modal>
    </div>
  );
}
