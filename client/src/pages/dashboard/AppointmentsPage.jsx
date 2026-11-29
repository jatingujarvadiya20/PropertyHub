import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarDays, RefreshCw, Search, Plus, Eye, CheckCircle2, XCircle, Clock,
  MapPin, Video, Phone, CalendarClock, RotateCw, Trash2, Filter, Info,
  Building2, User, NotebookPen,
} from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Input, Select, Textarea, Badge, Card, EmptyState,
  Pagination, Tabs, Alert, StatCard, Avatar, InfoRow,
} from '../../components/ui/Primitives';
import { Modal, Drawer } from '../../components/ui/Modal';
import { DataTable } from '../../components/ui/DataTable';
import { formatDate, formatDateTime, timeAgo, titleCase, toDateTimeInput } from '../../lib/utils';
import { isBlank, isFutureDate, isPositiveNumber } from '../../lib/validation';

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Requested' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'no_show', label: 'No show' },
];

const MODES = [
  { value: 'in_person', label: 'In person' },
  { value: 'video', label: 'Video call' },
  { value: 'phone', label: 'Phone call' },
];

const STATUS_ACTIONS = [
  { value: 'confirmed', label: 'Confirm' },
  { value: 'completed', label: 'Mark complete' },
  { value: 'cancelled', label: 'Cancel' },
  { value: 'no_show', label: 'Mark no-show' },
];

export default function AppointmentsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const canCreate = user?.role === 'customer';
  const isAdmin = user?.role === 'superadmin';

  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [upcoming, setUpcoming] = useState(false);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const [detail, setDetail] = useState(null);
  const [properties, setProperties] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ property: '', scheduledAt: '', durationMinutes: 30, mode: 'in_person', notes: '' });
  const [rescheduling, setRescheduling] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({ scheduledAt: '', reason: '' });
  const [cancelling, setCancelling] = useState(null);
  const [cancelReason, setCancelReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 20 };
      if (status) params.status = status;
      if (upcoming) params.upcoming = 'true';
      const res = await api.get('/appointments', { params });
      setRows(res.data.data || []);
      setMeta(res.data.meta || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, status, upcoming]);

  useEffect(() => { load(); }, [load]);

  const needle = q.trim().toLowerCase();
  const visibleRows = needle
    ? rows.filter((a) => [a.property?.title, a.user?.name, a.owner?.name, a.agent?.name, a.notes]
      .some((v) => String(v || '').toLowerCase().includes(needle)))
    : rows;

  useEffect(() => {
    const fromQuery = searchParams.get('status');
    if (fromQuery !== null && fromQuery !== status) setStatus(fromQuery);
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const openDetail = (row) => setDetail(row);

  const openCreate = async () => {
    setCreateOpen(true);
    setForm({ property: '', scheduledAt: '', durationMinutes: 30, mode: 'in_person', notes: '' });
    try {
      const res = await api.get('/properties', { params: { status: 'approved', limit: 50 } });
      setProperties(res.data.data || []);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const createAppointment = async () => {
    if (!form.property) { toast.warning('Select a property'); return; }
    if (isBlank(form.scheduledAt)) { toast.warning('Choose a date and time'); return; }
    if (!isFutureDate(form.scheduledAt)) { toast.warning('Choose a future date and time'); return; }
    if (!isPositiveNumber(form.durationMinutes) || Number(form.durationMinutes) < 15 || Number(form.durationMinutes) > 240) {
      toast.warning('Visit duration must be between 15 and 240 minutes');
      return;
    }
    if (isBlank(form.mode)) { toast.warning('Choose a visit mode'); return; }
    if (form.notes.trim().length > 1000) { toast.warning('Keep your notes under 1000 characters'); return; }
    setBusy('create');
    try {
      const payload = {
        property: form.property,
        scheduledAt: new Date(form.scheduledAt).toISOString(),
        durationMinutes: Number(form.durationMinutes),
        mode: form.mode,
        notes: form.notes.trim() || undefined,
      };
      const res = await api.post('/appointments', payload);
      toast.success(res.data.message || 'Visit requested');
      setCreateOpen(false);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const changeStatus = async (next, reason) => {
    setBusy('status');
    try {
      const res = await api.patch(`/appointments/${detail._id}/status`, { status: next, reason: reason || undefined });
      toast.success(res.data.message || `Visit ${next}`);
      setDetail(res.data.data || { ...detail, status: next });
      setCancelling(null);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const confirmReschedule = async () => {
    if (isBlank(rescheduleForm.scheduledAt)) { toast.warning('Choose a new date and time'); return; }
    if (!isFutureDate(rescheduleForm.scheduledAt)) { toast.warning('Choose a future date'); return; }
    setBusy('reschedule');
    try {
      const res = await api.patch(`/appointments/${rescheduling._id}/reschedule`, {
        scheduledAt: new Date(rescheduleForm.scheduledAt).toISOString(),
        reason: rescheduleForm.reason.trim() || undefined,
      });
      toast.success(res.data.message || 'Visit rescheduled');
      setRescheduling(null);
      setDetail(null);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const cancelVisit = async () => {
    if (cancelReason.trim().length < 3) { toast.warning('Add a short cancellation reason'); return; }
    setBusy('status');
    try {
      const res = await api.patch(`/appointments/${cancelling._id}/status`, { status: 'cancelled', reason: cancelReason.trim() });
      toast.success(res.data.message || 'Visit cancelled');
      setCancelling(null);
      setDetail(null);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const removeAppointment = async () => {
    setBusy('delete');
    try {
      await api.delete(`/appointments/${detail._id}`);
      toast.success('Visit deleted');
      setDetail(null);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const isHostRow = (a) => Boolean(a) && (String(a.owner?._id || a.owner) === String(user?._id)
    || String(a.agent?._id || a.agent) === String(user?._id));

  const clear = () => { setStatus(''); setUpcoming(false); setQ(''); setPage(1); setSearchParams({}); };

  const columns = [
    {
      key: 'property', header: 'Property',
      render: (a) => (
        <div className="min-w-0 max-w-[240px]">
          <p className="truncate text-[13px] font-bold text-navy-900">{a.property?.title || 'Removed listing'}</p>
          <p className="flex items-center gap-1 text-[10px] text-navy-500"><MapPin className="h-3 w-3" />{a.property?.address?.city || '—'}</p>
        </div>
      ),
    },
    {
      key: 'when', header: 'Schedule',
      render: (a) => (
        <div className="text-xs">
          <p className="font-semibold text-navy-900">{formatDate(a.scheduledAt)}</p>
          <p className="flex items-center gap-1 text-navy-500"><Clock className="h-3 w-3" />{new Date(a.scheduledAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · {a.durationMinutes || 30} min</p>
        </div>
      ),
    },
    {
      key: 'with', header: canCreate ? 'Host' : 'Visitor',
      render: (a) => {
        const p = canCreate ? (a.agent || a.owner) : a.user;
        return (
          <div className="flex items-center gap-2">
            <Avatar user={p} size="sm" />
            <div className="min-w-0"><p className="truncate text-xs font-semibold text-navy-800">{p?.name || '—'}</p><p className="text-[10px] text-navy-400">{titleCase(a.mode)}</p></div>
          </div>
        );
      },
    },
    { key: 'mode', header: 'Mode', render: (a) => {
      const Icon = a.mode === 'video' ? Video : a.mode === 'phone' ? Phone : MapPin;
      return <Badge tone="slate" size="sm"><Icon className="mr-1 h-3 w-3" />{titleCase(a.mode)}</Badge>;
    } },
    { key: 'status', header: 'Status', render: (a) => <Badge status={a.status} dot /> },
    {
      key: 'actions', header: '', align: 'right',
      render: (a) => (
        <div className="flex justify-end gap-1">
          <Button size="xs" variant="outline" icon={Eye} onClick={() => openDetail(a)}>View</Button>
          {isHostRow(a) && a.status === 'pending' && <Button size="xs" icon={CheckCircle2} onClick={() => { setDetail(a); changeStatusFor(a, 'confirmed'); }}>Confirm</Button>}
        </div>
      ),
    },
  ];

  const changeStatusFor = async (row, next) => {
    setBusy('quick-confirm');
    try {
      const res = await api.patch(`/appointments/${row._id}/status`, { status: next });
      toast.success(res.data.message || 'Visit confirmed');
      setRows((current) => current.map((r) => (r._id === row._id ? { ...r, status: next } : r)));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  return (
    <div>
      <PageHeader
        title="Property visits"
        description={canCreate ? 'Request viewings, track confirmations and prepare for your next visit.' : 'Manage viewing requests, confirm slots and keep your calendar in sync.'}
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>
            {canCreate && <Button size="sm" icon={Plus} onClick={openCreate}>Request a visit</Button>}
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <StatCard label="Total visits" value={meta.total} icon={CalendarDays} />
        <StatCard label="Requested" value={rows.filter((a) => a.status === 'pending').length} icon={CalendarClock} tone="amber" hint="On this page" />
        <StatCard label="Confirmed" value={rows.filter((a) => a.status === 'confirmed').length} icon={CheckCircle2} tone="emerald" hint="On this page" />
        <StatCard label="Completed" value={rows.filter((a) => a.status === 'completed').length} icon={User} tone="violet" hint="On this page" />
      </div>

      {error && <Alert tone="error" className="mb-4" title="Could not load appointments">{error}</Alert>}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs tabs={STATUS_TABS} value={status} onChange={(v) => { setStatus(v); setPage(1); setSearchParams(v ? { status: v } : {}); }} className="border-0 p-0" />
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter this page" className="h-9 w-full rounded-lg border border-navy-200 pl-8 pr-3 text-xs focus:border-brand-400 focus:outline-none sm:w-44" />
            </div>
            <Button size="sm" variant={upcoming ? 'soft' : 'outline'} icon={Clock} onClick={() => { setUpcoming((v) => !v); setPage(1); }}>Upcoming</Button>
            <Button size="sm" variant="ghost" icon={Filter} onClick={clear}>Clear</Button>
          </div>
        </div>
        <DataTable
          rows={visibleRows}
          columns={columns}
          loading={loading}
          empty={<EmptyState icon={CalendarDays} title={needle ? 'No matching visits' : 'No visits scheduled'} description={needle ? 'Try a different property or person.' : canCreate ? 'Find a property you like and request a viewing from its detail page.' : 'Viewing requests from prospective customers and buyers will appear here.'} action={needle ? <Button size="sm" variant="outline" onClick={() => setQ('')}>Clear search</Button> : canCreate ? <Button size="sm" icon={Plus} onClick={openCreate}>Request a visit</Button> : null} />}
        />
        {rows.length > 0 && <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />}
      </Card>

      {/* Detail */}
      <Drawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.property?.title || 'Visit details'}
        description={formatDateTime(detail?.scheduledAt)}
        width="max-w-lg"
        footer={
          <div className="space-y-3">
            {isHostRow(detail) && detail?.status === 'pending' && (
              <div className="flex flex-wrap gap-2">
                <Button icon={CheckCircle2} onClick={() => changeStatus('confirmed')} loading={busy === 'status'}>Confirm visit</Button>
                <Button variant="outline" icon={XCircle} onClick={() => { setCancelling(detail); setCancelReason(''); }}>Decline</Button>
              </div>
            )}
            {isHostRow(detail) && ['confirmed', 'pending'].includes(detail?.status) && (
              <Button variant="soft" icon={RotateCw} onClick={() => { setRescheduling(detail); setRescheduleForm({ scheduledAt: toDateTimeInput(new Date(new Date(detail.scheduledAt).getTime() + 86400000)), reason: '' }); setDetail(null); }} fullWidth>Reschedule visit</Button>
            )}
            {detail?.status === 'confirmed' && (
              <Button variant="secondary" icon={CheckCircle2} onClick={() => changeStatus('completed')} loading={busy === 'status'} fullWidth>Mark as completed</Button>
            )}
            {canCreate && ['pending', 'confirmed'].includes(detail?.status) && (
              <Button variant="danger-soft" icon={XCircle} onClick={() => { setCancelling(detail); setCancelReason(''); }} fullWidth>Cancel my visit</Button>
            )}
            {isAdmin && <Button variant="ghost" icon={Trash2} className="text-rose-600" onClick={removeAppointment} loading={busy === 'delete'} fullWidth>Delete record</Button>}
          </div>
        }
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2"><Badge status={detail.status} dot /><Badge tone="slate" size="sm">{titleCase(detail.mode)}</Badge><Badge tone="slate" size="sm">{detail.durationMinutes || 30} minutes</Badge></div>
            <Card className="p-4">
              <InfoRow label="When" value={formatDateTime(detail.scheduledAt)} icon={Clock} />
              <InfoRow label="Requested" value={formatDateTime(detail.createdAt)} icon={CalendarClock} />
              <InfoRow label="Visitor" value={detail.user?.name || '—'} icon={User} />
              <InfoRow label="Host" value={detail.agent?.name || detail.owner?.name || '—'} icon={Building2} />
              <InfoRow label="Meeting link" value={detail.meetingLink || '—'} icon={Video} />
              {detail.cancelReason && <InfoRow label="Cancel reason" value={detail.cancelReason} icon={XCircle} />}
              {detail.rescheduleReason && <InfoRow label="Reschedule reason" value={detail.rescheduleReason} icon={RotateCw} />}
              {detail.previousScheduledAt && <InfoRow label="Originally" value={formatDateTime(detail.previousScheduledAt)} icon={Clock} />}
            </Card>
            {detail.notes && <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-4"><p className="text-[11px] font-bold uppercase tracking-wide text-navy-400">Notes</p><p className="mt-2 whitespace-pre-line text-sm text-navy-700">{detail.notes}</p></div>}
            <Alert tone="info" icon={Info} title="Visit reminder">
              Both parties receive an in-app notification when a visit is confirmed, rescheduled or cancelled.
            </Alert>
          </div>
        )}
      </Drawer>

      {/* Create */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Request a property visit"
        description="The owner or agent will confirm your preferred slot."
        footer={<><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button icon={CalendarPlusIcon} onClick={createAppointment} loading={busy === 'create'}>Request visit</Button></>}
      >
        <div className="space-y-4">
          <Select label="Property" required placeholder="Select a property" options={properties.map((p) => ({ value: p._id, label: `${p.title} · ${p.address?.city || ''}` }))} value={form.property} onChange={(e) => setForm((f) => ({ ...f, property: e.target.value }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Preferred date & time" type="datetime-local" required value={form.scheduledAt} onChange={(e) => setForm((f) => ({ ...f, scheduledAt: e.target.value }))} containerClassName="sm:col-span-2" />
            <Select label="Duration" required options={[{ value: 15, label: '15 minutes' }, { value: 30, label: '30 minutes' }, { value: 60, label: '1 hour' }, { value: 120, label: '2 hours' }]} value={form.durationMinutes} onChange={(e) => setForm((f) => ({ ...f, durationMinutes: Number(e.target.value) }))} />
            <Select label="Mode" required options={MODES} value={form.mode} onChange={(e) => setForm((f) => ({ ...f, mode: e.target.value }))} />
          </div>
          <Textarea label="Notes for the host" rows={3} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Anything the host should know before the visit?" />
        </div>
      </Modal>

      {/* Reschedule */}
      <Modal
        open={Boolean(rescheduling)}
        onClose={() => setRescheduling(null)}
        title="Reschedule this visit"
        description={rescheduling?.property?.title}
        footer={<><Button variant="outline" onClick={() => setRescheduling(null)}>Cancel</Button><Button icon={RotateCw} onClick={confirmReschedule} loading={busy === 'reschedule'}>Reschedule</Button></>}
      >
        <div className="space-y-4">
          <Alert tone="warning" title="The visitor will be notified">Rescheduling resets the status to requested until you confirm the new slot.</Alert>
          <Input label="New date & time" type="datetime-local" required value={rescheduleForm.scheduledAt} onChange={(e) => setRescheduleForm((f) => ({ ...f, scheduledAt: e.target.value }))} />
          <Input label="Reason" value={rescheduleForm.reason} onChange={(e) => setRescheduleForm((f) => ({ ...f, reason: e.target.value }))} placeholder="Optional note to the visitor" />
        </div>
      </Modal>

      {/* Cancel */}
      <Modal
        open={Boolean(cancelling)}
        onClose={() => setCancelling(null)}
        title="Cancel this visit?"
        description="The other party will be notified immediately. This action cannot be undone."
        footer={<><Button variant="outline" onClick={() => setCancelling(null)}>Keep visit</Button><Button variant="danger" icon={XCircle} onClick={cancelVisit} loading={busy === 'status'}>Cancel visit</Button></>}
      >
        <Textarea label="Reason" rows={3} required value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="e.g. Schedule conflict — please request another slot" />
      </Modal>
    </div>
  );
}

function CalendarPlusIcon({ className }) {
  return <CalendarDays className={className} />;
}
