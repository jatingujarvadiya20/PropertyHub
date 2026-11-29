import { useCallback, useEffect, useState } from 'react';
import {
  Wrench, RefreshCw, Search, Plus, Eye, CheckCircle2, XCircle, UserCheck,
  Clock, AlertTriangle, Camera, UploadCloud, Star, Building2, ListChecks,
  MessageSquare, CalendarDays, Banknote, ShieldCheck, Filter, Send,
} from 'lucide-react';
import api, { uploadFiles, getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Input, Select, Textarea, Badge, Card, EmptyState, Pagination,
  Tabs, Alert, StatCard, Avatar, InfoRow,
} from '../../components/ui/Primitives';
import { Modal, Drawer } from '../../components/ui/Modal';
import { DataTable } from '../../components/ui/DataTable';
import { formatINR, formatDate, formatDateTime, timeAgo, titleCase } from '../../lib/utils';
import { MAINTENANCE_CATEGORIES, PRIORITIES } from '../../lib/constants';

const TABS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'New' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Closed' },
];

export default function MaintenancePage() {
  const { user } = useAuth();
  const toast = useToast();
  const isOwner = ['owner', 'superadmin'].includes(user?.role);
  const isStaff = user?.role === 'staff';
  const isCustomer = user?.role === 'customer';
  const canCreate = ['customer', 'owner', 'superadmin'].includes(user?.role);

  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const [detail, setDetail] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [properties, setProperties] = useState([]);
  const [form, setForm] = useState({ property: '', title: '', description: '', category: 'plumbing', priority: 'medium', deadline: '', images: [] });
  const [uploading, setUploading] = useState(false);
  const [assigning, setAssigning] = useState(null);
  const [staff, setStaff] = useState([]);
  const [assignForm, setAssignForm] = useState({ staffId: '', deadline: '' });
  const [statusForm, setStatusForm] = useState({ status: 'in_progress', note: '', resolutionNotes: '', cost: '' });
  const [approvalNote, setApprovalNote] = useState('');
  const [feedbackForm, setFeedbackForm] = useState({ rating: 5, feedback: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 15 };
      if (status) params.status = status;
      if (priority) params.priority = priority;
      if (query) params.q = query;
      const res = await api.get('/maintenance', { params });
      setRows(res.data.data || []);
      setMeta(res.data.meta || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, status, priority, query]);

  useEffect(() => { load(); }, [load]);

  const openDetail = async (row) => {
    setDetail(row);
    setFeedbackForm({ rating: row.rating || 5, feedback: row.feedback || '' });
    setApprovalNote(row.ownerApprovalNote || '');
    try {
      const res = await api.get(`/maintenance/${row._id}`);
      setDetail(res.data.data);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openCreate = async () => {
    setCreateOpen(true);
    setForm({ property: '', title: '', description: '', category: 'plumbing', priority: 'medium', deadline: '', images: [] });
    try {
      if (isCustomer) {
        const res = await api.get('/rentals/my');
        const rental = res.data.data?.rental;
        setProperties(rental ? [rental.property] : []);
        if (rental) setForm((f) => ({ ...f, property: rental.property?._id || '' }));
      } else if (isOwner) {
        const res = await api.get('/properties/mine', { params: { limit: 100 } });
        setProperties(res.data.data || []);
      } else {
        const res = await api.get('/properties', { params: { limit: 50 } });
        setProperties(res.data.data || []);
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  const uploadImages = async (files) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const uploaded = await uploadFiles(files, { folder: 'maintenance' });
      setForm((f) => ({ ...f, images: [...f.images, ...uploaded.map((u) => ({ url: u.url, publicId: u.publicId }))] }));
      toast.success(`${uploaded.length} photo(s) attached`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  const createRequest = async () => {
    if (!form.property) { toast.warning('Select a property'); return; }
    if (form.title.trim().length < 5) { toast.warning('Add a short title (at least 5 characters)'); return; }
    if (form.description.trim().length < 10) { toast.warning('Describe the issue in a little more detail'); return; }
    setBusy('create');
    try {
      const payload = {
        property: form.property,
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        priority: form.priority,
        images: form.images,
      };
      if (form.deadline) payload.deadline = form.deadline;
      const res = await api.post('/maintenance', payload);
      toast.success(res.data.message || 'Maintenance request submitted');
      setCreateOpen(false);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const openAssign = async (row) => {
    setAssigning(row);
    setAssignForm({ staffId: row.assignedTo?._id || '', deadline: row.deadline ? new Date(row.deadline).toISOString().slice(0, 10) : '' });
    try {
      const res = await api.get('/maintenance/staff/list');
      setStaff(res.data.data || []);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const assign = async () => {
    if (!assignForm.staffId) { toast.warning('Select a staff member'); return; }
    setBusy('assign');
    try {
      const res = await api.patch(`/maintenance/${assigning._id}/assign`, {
        staffId: assignForm.staffId,
        deadline: assignForm.deadline || undefined,
      });
      toast.success(res.data.message || 'Work assigned');
      setAssigning(null);
      setDetail(null);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const updateStatus = async () => {
    setBusy('status');
    try {
      const payload = { status: statusForm.status };
      if (statusForm.note.trim()) payload.note = statusForm.note.trim();
      if (statusForm.status === 'completed') {
        payload.resolutionNotes = statusForm.resolutionNotes.trim() || statusForm.note.trim();
        if (statusForm.cost !== '') payload.cost = Number(statusForm.cost);
      }
      const res = await api.patch(`/maintenance/${detail._id}/status`, payload);
      toast.success(res.data.message || 'Status updated');
      setDetail(null);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const approveWork = async (approved) => {
    if (!approved && approvalNote.trim().length < 5) { toast.warning('Explain what needs rework'); return; }
    setBusy('approve');
    try {
      const res = await api.patch(`/maintenance/${detail._id}/approve`, { approved, note: approvalNote.trim() || undefined });
      toast.success(res.data.message || 'Work approved');
      setDetail(null);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const sendFeedback = async () => {
    if (!feedbackForm.rating) { toast.warning('Choose a rating'); return; }
    setBusy('feedback');
    try {
      const res = await api.post(`/maintenance/${detail._id}/feedback`, feedbackForm);
      toast.success(res.data.message || 'Thank you for your feedback');
      setDetail(null);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const columns = [
    {
      key: 'ticket', header: 'Request',
      render: (m) => (
        <div className="min-w-0 max-w-[300px]">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[13px] font-bold text-navy-900">{m.title}</p>
            <Badge tone={m.priority === 'urgent' ? 'rose' : m.priority === 'high' ? 'orange' : 'slate'} size="sm">{m.priority}</Badge>
          </div>
          <p className="font-mono text-[10px] text-navy-400">{m.ticketId} · {timeAgo(m.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'property', header: 'Property',
      render: (m) => <div className="min-w-0 max-w-[200px]"><p className="truncate text-xs font-semibold text-navy-800">{m.property?.title || '—'}</p><p className="text-[10px] text-navy-400">{m.property?.address?.city || ''}</p></div>,
    },
    {
      key: 'category', header: 'Category',
      render: (m) => <Badge tone="slate" size="sm">{titleCase(m.category)}</Badge>,
    },
    {
      key: 'assignee', header: 'Assigned to',
      render: (m) => m.assignedTo ? (
        <div className="flex items-center gap-2"><Avatar user={m.assignedTo} size="sm" /><span className="text-xs font-semibold text-navy-800">{m.assignedTo.name}</span></div>
      ) : <span className="text-[11px] text-navy-400">Unassigned</span>,
    },
    { key: 'status', header: 'Status', render: (m) => <div className="space-y-1"><Badge status={m.status} dot />{m.ownerApproval === 'pending' && <Badge tone="amber" size="sm">approval pending</Badge>}</div> },
    { key: 'created', header: 'Raised', render: (m) => <span className="text-xs text-navy-500" title={formatDateTime(m.createdAt)}>{formatDate(m.createdAt)}</span> },
    {
      key: 'actions', header: '', align: 'right',
      render: (m) => (
        <div className="flex justify-end gap-1">
          <Button size="xs" variant="outline" icon={Eye} onClick={() => openDetail(m)}>View</Button>
          {isOwner && m.status === 'pending' && <Button size="xs" icon={UserCheck} onClick={() => openAssign(m)}>Assign</Button>}
          {isStaff && ['assigned', 'in_progress'].includes(m.status) && <Button size="xs" variant="soft" icon={Wrench} onClick={() => { setDetail(m); setStatusForm({ status: m.status === 'assigned' ? 'in_progress' : 'completed', note: '', resolutionNotes: '', cost: '' }); }}>Update</Button>}
        </div>
      ),
    },
  ];

  const clear = () => { setStatus(''); setPriority(''); setQ(''); setQuery(''); setPage(1); };

  return (
    <div>
      <PageHeader
        title={isStaff ? 'My work orders' : 'Maintenance'}
        description={isStaff ? 'Update assigned jobs, record resolution notes and mark work complete.' : 'Raise, assign and track repairs across your properties with a full audit trail.'}
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>
            {canCreate && <Button size="sm" icon={Plus} onClick={openCreate}>New request</Button>}
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <StatCard label="Total requests" value={meta.total} icon={Wrench} />
        <StatCard label="Open" value={rows.filter((m) => ['pending', 'assigned', 'in_progress'].includes(m.status)).length} icon={Clock} tone="amber" hint="On this page" />
        <StatCard label="Completed" value={rows.filter((m) => m.status === 'completed').length} icon={CheckCircle2} tone="emerald" hint="On this page" />
        <StatCard label="Urgent" value={rows.filter((m) => m.priority === 'urgent').length} icon={AlertTriangle} tone="rose" hint="On this page" />
      </div>

      {error && <Alert tone="error" className="mb-4" title="Could not load requests">{error}</Alert>}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs tabs={TABS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} className="border-0 p-0" />
          <div className="flex flex-wrap gap-2">
            <form onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); setPage(1); }} className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ticket or keyword" className="h-9 w-full rounded-lg border border-navy-200 pl-8 pr-3 text-xs focus:border-brand-400 focus:outline-none sm:w-44" />
            </form>
            <Select value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }} placeholder="All priorities" containerClassName="w-full sm:w-36" className="h-9 text-xs" options={PRIORITIES} />
            <Button size="sm" variant="ghost" icon={Filter} onClick={clear}>Clear</Button>
          </div>
        </div>
        <DataTable
          rows={rows}
          columns={columns}
          loading={loading}
          empty={<EmptyState icon={Wrench} title="No maintenance requests" description={isStaff ? 'New work orders assigned to you will appear here.' : 'Raise a request with photos and we will route it to the right person.'} action={canCreate ? <Button size="sm" icon={Plus} onClick={openCreate}>New request</Button> : null} />}
        />
        {rows.length > 0 && <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />}
      </Card>

      {/* Detail */}
      <Drawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.ticketId || 'Request details'}
        description={detail?.title}
        width="max-w-lg"
        footer={
          isOwner && detail?.status === 'completed' ? (
            <div className="space-y-3">
              <Textarea label="Approval note" rows={2} value={approvalNote} onChange={(e) => setApprovalNote(e.target.value)} placeholder="Optional note to the staff member" />
              <div className="flex flex-wrap gap-2">
                <Button variant="danger-soft" icon={XCircle} onClick={() => approveWork(false)} loading={busy === 'approve'}>Request rework</Button>
                <Button icon={CheckCircle2} onClick={() => approveWork(true)} loading={busy === 'approve'}>Approve work</Button>
              </div>
            </div>
          ) : isStaff && ['assigned', 'in_progress'].includes(detail?.status) ? (
            <div className="space-y-3">
              <Select label="New status" options={[{ value: 'in_progress', label: 'In progress' }, { value: 'completed', label: 'Completed' }, { value: 'cancelled', label: 'Cannot complete' }]} value={statusForm.status} onChange={(e) => setStatusForm((f) => ({ ...f, status: e.target.value }))} />
              {statusForm.status === 'completed' && (
                <>
                  <Textarea label="Resolution notes" rows={3} value={statusForm.resolutionNotes} onChange={(e) => setStatusForm((f) => ({ ...f, resolutionNotes: e.target.value }))} placeholder="What did you do to fix the issue?" />
                  <Input label="Cost (₹)" type="number" min="0" value={statusForm.cost} onChange={(e) => setStatusForm((f) => ({ ...f, cost: e.target.value }))} placeholder="Optional" />
                </>
              )}
              {statusForm.status !== 'completed' && <Input label="Note" value={statusForm.note} onChange={(e) => setStatusForm((f) => ({ ...f, note: e.target.value }))} placeholder="Add an update" />}
              <Button icon={Send} onClick={updateStatus} loading={busy === 'status'} fullWidth>Update status</Button>
            </div>
          ) : isCustomer && detail?.status === 'completed' ? (
            <div className="space-y-3">
              <p className="text-xs font-bold text-navy-900">How was the service?</p>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setFeedbackForm((f) => ({ ...f, rating: n }))} className="p-1" aria-label={`${n} stars`}>
                    <Star className={`h-6 w-6 ${n <= feedbackForm.rating ? 'fill-amber-400 text-amber-400' : 'text-navy-200'}`} />
                  </button>
                ))}
              </div>
              <Textarea label="Feedback" rows={2} value={feedbackForm.feedback} onChange={(e) => setFeedbackForm((f) => ({ ...f, feedback: e.target.value }))} placeholder="Tell us about the service" />
              <Button icon={Send} onClick={sendFeedback} loading={busy === 'feedback'} fullWidth>Submit feedback</Button>
            </div>
          ) : isOwner && detail?.status === 'pending' ? (
            <Button icon={UserCheck} onClick={() => openAssign(detail)} fullWidth>Assign a staff member</Button>
          ) : null
        }
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge status={detail.status} dot />
              <Badge tone="slate" size="sm">{titleCase(detail.category)}</Badge>
              <Badge tone={detail.priority === 'urgent' ? 'rose' : 'amber'} size="sm">{detail.priority} priority</Badge>
              {detail.ownerApproval !== 'none' && <Badge status={detail.ownerApproval} size="sm">{titleCase(detail.ownerApproval)}</Badge>}
            </div>

            <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-3">
              <p className="text-sm font-bold text-navy-900">{detail.title}</p>
              <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-navy-600">{detail.description}</p>
            </div>

            <Card className="p-3">
              <InfoRow label="Property" value={detail.property?.title || '—'} icon={Building2} />
              <InfoRow label="Raised by" value={detail.tenant?.name || '—'} icon={Avatar} />
              <InfoRow label="Owner" value={detail.owner?.name || '—'} icon={ShieldCheck} />
              <InfoRow label="Assigned to" value={detail.assignedTo?.name || 'Unassigned'} icon={UserCheck} />
              <InfoRow label="Deadline" value={formatDate(detail.deadline)} icon={CalendarDays} />
              <InfoRow label="Cost" value={detail.cost ? formatINR(detail.cost) : '—'} icon={Banknote} />
            </Card>

            {detail.images?.length > 0 && (
              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-navy-400">Photos</p>
                <div className="flex flex-wrap gap-2">
                  {detail.images.map((img, i) => <a key={i} href={img.url} target="_blank" rel="noreferrer"><img src={img.url} alt={`Issue ${i + 1}`} className="h-20 w-20 rounded-xl object-cover ring-1 ring-navy-100" /></a>)}
                </div>
              </div>
            )}

            {detail.resolutionNotes && (
              <Alert tone="success" icon={CheckCircle2} title="Resolution">{detail.resolutionNotes}</Alert>
            )}
            {detail.ownerApprovalNote && (
              <Alert tone={detail.ownerApproval === 'approved' ? 'success' : 'warning'} title="Owner note">{detail.ownerApprovalNote}</Alert>
            )}
            {detail.rating && (
              <Alert tone="info" icon={Star} title={`Customer rated ${detail.rating}/5`}>{detail.feedback || 'No written feedback provided.'}</Alert>
            )}

            <div>
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-navy-400"><ListChecks className="h-3.5 w-3.5" />Activity</p>
              <div className="space-y-2">
                {(detail.history || []).slice().reverse().map((h, i) => (
                  <div key={i} className="flex gap-3 rounded-xl border border-navy-100 p-2.5">
                    <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600"><Clock className="h-3.5 w-3.5" /></span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold capitalize text-navy-900">{titleCase(h.status)}</p>
                      {h.note && <p className="text-[11px] text-navy-600">{h.note}</p>}
                      <p className="text-[10px] text-navy-400">{formatDateTime(h.at || h.createdAt || detail.createdAt)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Create */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Raise a maintenance request"
        description="Photos and clear descriptions help us route the right person faster."
        size="lg"
        footer={<><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button icon={Plus} onClick={createRequest} loading={busy === 'create'}>Submit request</Button></>}
      >
        <div className="space-y-4">
          <Select label="Property" required placeholder="Select a property" options={properties.map((p) => ({ value: p._id, label: `${p.title} · ${p.address?.city || ''}` }))} value={form.property} onChange={(e) => setForm((f) => ({ ...f, property: e.target.value }))} hint={properties.length === 0 ? (isCustomer ? 'You need an active lease to raise a request.' : 'No properties available.') : undefined} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Short title" required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Leaking kitchen tap" containerClassName="sm:col-span-2" />
            <Select label="Category" options={MAINTENANCE_CATEGORIES.map((c) => ({ value: c, label: titleCase(c) }))} value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
            <Select label="Priority" options={PRIORITIES} value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))} />
            <Input label="Preferred deadline" type="date" value={form.deadline} onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))} containerClassName="sm:col-span-2" />
          </div>
          <Textarea label="Describe the issue" required rows={4} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="When did it start? Which room? Is anything leaking or not working?" />
          <div>
            <p className="label-base">Photos (optional)</p>
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-navy-200 px-4 py-6 text-center transition hover:border-brand-400 hover:bg-brand-50/40">
              <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => uploadImages(e.target.files)} disabled={uploading} />
              {uploading ? <UploadCloud className="h-7 w-7 animate-pulse text-brand-500" /> : <Camera className="h-7 w-7 text-brand-500" />}
              <span className="text-xs font-semibold text-navy-700">{uploading ? 'Uploading…' : 'Choose photos'}</span>
              <span className="text-[10px] text-navy-400">JPG, PNG or WebP · up to 10 MB each</span>
            </label>
            {form.images.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {form.images.map((img, i) => (
                  <div key={i} className="relative">
                    <img src={img.url} alt="" className="h-16 w-16 rounded-lg object-cover" />
                    <button type="button" onClick={() => setForm((f) => ({ ...f, images: f.images.filter((_, idx) => idx !== i) }))} className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-rose-600 text-white" aria-label="Remove photo"><XCircle className="h-3 w-3" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Assign */}
      <Modal
        open={Boolean(assigning)}
        onClose={() => setAssigning(null)}
        title="Assign a work order"
        description={assigning?.title}
        footer={<><Button variant="outline" onClick={() => setAssigning(null)}>Cancel</Button><Button icon={UserCheck} onClick={assign} loading={busy === 'assign'}>Assign work</Button></>}
      >
        <div className="space-y-4">
          <Select label="Maintenance staff" required placeholder="Select an available staff member" options={staff.map((s) => ({ value: s._id, label: `${s.name} · ${s.email}${s.staffSkills?.length ? ` · ${s.staffSkills.join(', ')}` : ''}` }))} value={assignForm.staffId} onChange={(e) => setAssignForm((f) => ({ ...f, staffId: e.target.value }))} hint={staff.length === 0 ? 'No active staff accounts yet. Ask a super admin to create one from Users.' : undefined} />
          <Input label="Deadline" type="date" value={assignForm.deadline} onChange={(e) => setAssignForm((f) => ({ ...f, deadline: e.target.value }))} />
          <Alert tone="info" icon={MessageSquare}>The staff member and customer are notified automatically when work is assigned.</Alert>
        </div>
      </Modal>
    </div>
  );
}
