import { useCallback, useEffect, useState } from 'react';
import {
  MessageSquare, RefreshCw, Search, Plus, Eye, Send, UserCheck, Filter,
  Mail, Phone, Home, Clock, TrendingUp, CheckCircle2, XCircle, Wallet,
  Building2, Tag, Inbox,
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
import { formatINR, formatDate, formatDateTime, timeAgo, titleCase } from '../../lib/utils';
import { isBlank, isEmail, isNonNegativeNumber } from '../../lib/validation';

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'converted', label: 'Converted' },
  { value: 'closed', label: 'Closed' },
];

const TYPES = [
  { value: 'info', label: 'General enquiry' },
  { value: 'visit', label: 'Visit request' },
  { value: 'callback', label: 'Callback request' },
  { value: 'offer', label: 'Offer' },
  { value: 'contact', label: 'Contact' },
];

const STATUSES = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'converted', label: 'Converted' },
  { value: 'closed', label: 'Closed' },
  { value: 'spam', label: 'Spam' },
];

export default function InquiriesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isStaffRole = ['owner', 'agent', 'superadmin'].includes(user?.role);
  const isOwner = ['owner', 'superadmin'].includes(user?.role);

  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const [detail, setDetail] = useState(null);
  const [response, setResponse] = useState('');
  const [agents, setAgents] = useState([]);
  const [assignId, setAssignId] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [properties, setProperties] = useState([]);
  const [form, setForm] = useState({ property: '', name: '', email: '', phone: '', type: 'info', subject: '', message: '', budgetMin: '', budgetMax: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 15 };
      if (status) params.status = status;
      if (type) params.type = type;
      if (query) params.q = query;
      const res = await api.get('/inquiries', { params });
      setRows(res.data.data || []);
      setMeta(res.data.meta || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, status, type, query]);

  useEffect(() => { load(); }, [load]);

  const openDetail = async (row) => {
    setDetail(row);
    setResponse('');
    setAssignId(row.assignedTo?._id || '');
    try {
      const res = await api.get(`/inquiries/${row._id}`);
      setDetail(res.data.data);
      if (isStaffRole && !agents.length) {
        const agentRes = await api.get('/inquiries/agents/list').catch(() => ({ data: { data: [] } }));
        setAgents(agentRes.data.data || []);
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  const changeStatus = async (next) => {
    setBusy('status');
    try {
      const res = await api.patch(`/inquiries/${detail._id}/status`, { status: next });
      toast.success(res.data.message || 'Lead updated');
      setDetail((d) => ({ ...d, status: next }));
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const sendResponse = async () => {
    if (response.trim().length < 5) { toast.warning('Write a short response first'); return; }
    setBusy('respond');
    try {
      const res = await api.post(`/inquiries/${detail._id}/respond`, { message: response.trim() });
      toast.success(res.data.message || 'Response sent');
      setDetail(res.data.data);
      setResponse('');
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const assign = async () => {
    if (!assignId) { toast.warning('Select an agent'); return; }
    setBusy('assign');
    try {
      const res = await api.patch(`/inquiries/${detail._id}/assign`, { agentId: assignId });
      toast.success(res.data.message || 'Lead assigned');
      setDetail(res.data.data);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const openCreate = async () => {
    setCreateOpen(true);
    setForm({ property: '', name: user?.name || '', email: user?.email || '', phone: user?.phone || '', type: 'info', subject: '', message: '', budgetMin: '', budgetMax: '' });
    try {
      const res = await api.get('/properties', { params: { limit: 50 } });
      setProperties(res.data.data || []);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const createInquiry = async () => {
    if (form.type !== 'contact' && !form.property) { toast.warning('Select a property'); return; }
    if (isBlank(form.name) || form.name.trim().length < 2) { toast.warning('Enter your name'); return; }
    if (!isEmail(form.email)) { toast.warning('Enter a valid email address'); return; }
    if (!isBlank(form.phone) && String(form.phone).trim().length < 10) { toast.warning('Enter a valid phone number or leave it blank'); return; }
    if (isBlank(form.type)) { toast.warning('Choose an inquiry type'); return; }
    if (form.message.trim().length < 10) { toast.warning('Please add a little more detail'); return; }
    if (form.subject.trim().length > 160) { toast.warning('Keep the subject under 160 characters'); return; }
    if (!isBlank(form.budgetMin) && !isNonNegativeNumber(form.budgetMin)) { toast.warning('Minimum budget cannot be negative'); return; }
    if (!isBlank(form.budgetMax) && !isNonNegativeNumber(form.budgetMax)) { toast.warning('Maximum budget cannot be negative'); return; }
    if (!isBlank(form.budgetMin) && !isBlank(form.budgetMax) && Number(form.budgetMax) < Number(form.budgetMin)) {
      toast.warning('Maximum budget must be greater than the minimum');
      return;
    }
    setBusy('create');
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        type: form.type,
        subject: form.subject.trim() || undefined,
        message: form.message.trim(),
      };
      if (form.type !== 'contact') payload.property = form.property;
      if (form.budgetMin || form.budgetMax) {
        payload.budget = {
          min: form.budgetMin ? Number(form.budgetMin) : undefined,
          max: form.budgetMax ? Number(form.budgetMax) : undefined,
        };
      }
      const res = await api.post('/inquiries', payload);
      toast.success(res.data.message || 'Your message has been sent');
      setCreateOpen(false);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const clear = () => { setStatus(''); setType(''); setQ(''); setQuery(''); setPage(1); };

  const columns = [
    {
      key: 'lead', header: 'Lead',
      render: (i) => (
        <div className="min-w-0 max-w-[280px]">
          <div className="flex items-center gap-2">
            <Avatar user={{ name: i.name }} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-navy-900">{i.name}</p>
              <p className="truncate text-[10px] text-navy-400">{i.email}{i.phone ? ` · ${i.phone}` : ''}</p>
            </div>
          </div>
          <p className="mt-1 truncate text-[11px] text-navy-600">{i.subject || i.message}</p>
        </div>
      ),
    },
    {
      key: 'property', header: 'Property',
      render: (i) => <div className="min-w-0 max-w-[190px]"><p className="truncate text-xs font-semibold text-navy-800">{i.property?.title || 'General enquiry'}</p><p className="text-[10px] text-navy-400">{i.property?.address?.city || titleCase(i.type)}</p></div>,
    },
    {
      key: 'budget', header: 'Budget',
      render: (i) => i.budget?.min || i.budget?.max
        ? <span className="text-xs font-semibold text-navy-700">{formatINR(i.budget.min)} – {formatINR(i.budget.max)}</span>
        : <span className="text-xs text-navy-400">—</span>,
    },
    {
      key: 'assigned', header: isStaffRole ? 'Assigned to' : 'Type',
      render: (i) => isStaffRole ? (
        i.assignedTo ? <div className="flex items-center gap-2"><Avatar user={i.assignedTo} size="xs" /><span className="text-xs font-semibold text-navy-800">{i.assignedTo.name}</span></div> : <Badge tone="slate" size="sm">Unassigned</Badge>
      ) : <Badge tone="slate" size="sm">{titleCase(i.type)}</Badge>,
    },
    { key: 'status', header: 'Status', render: (i) => <div className="space-y-1"><Badge status={i.status} dot />{i.responses?.length > 0 && <p className="text-[10px] text-navy-400">{i.responses.length} repl{i.responses.length === 1 ? 'y' : 'ies'}</p>}</div> },
    { key: 'created', header: 'Received', render: (i) => <span className="text-xs text-navy-500" title={formatDateTime(i.createdAt)}>{timeAgo(i.createdAt)}</span> },
    {
      key: 'actions', header: '', align: 'right',
      render: (i) => <div className="flex justify-end gap-1"><Button size="xs" variant="outline" icon={Eye} onClick={() => openDetail(i)}>Open</Button></div>,
    },
  ];

  return (
    <div>
      <PageHeader
        title={isStaffRole ? 'Leads & inquiries' : 'My inquiries'}
        description={isStaffRole ? 'Capture enquiries, assign agents, reply and track conversions across your listings.' : 'Track the messages you have sent and replies from the listing team.'}
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>
            <Button size="sm" icon={Plus} onClick={openCreate}>New inquiry</Button>
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <StatCard label="Total inquiries" value={meta.total} icon={MessageSquare} />
        <StatCard label="New leads" value={rows.filter((i) => i.status === 'new').length} icon={Inbox} tone="blue" hint="On this page" />
        <StatCard label="Qualified" value={rows.filter((i) => i.status === 'qualified').length} icon={TrendingUp} tone="violet" hint="On this page" />
        <StatCard label="Converted" value={rows.filter((i) => i.status === 'converted').length} icon={CheckCircle2} tone="emerald" hint="On this page" />
      </div>

      {error && <Alert tone="error" className="mb-4" title="Could not load inquiries">{error}</Alert>}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs tabs={STATUS_TABS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} className="border-0 p-0" />
          <div className="flex flex-wrap gap-2">
            <form onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); setPage(1); }} className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email or keyword" className="h-9 w-full rounded-lg border border-navy-200 pl-8 pr-3 text-xs focus:border-brand-400 focus:outline-none sm:w-48" />
            </form>
            <Select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} placeholder="All types" containerClassName="w-full sm:w-40" className="h-9 text-xs" options={TYPES} />
            <Button size="sm" variant="ghost" icon={Filter} onClick={clear}>Clear</Button>
          </div>
        </div>
        <DataTable
          rows={rows}
          columns={columns}
          loading={loading}
          empty={<EmptyState icon={MessageSquare} title="No inquiries yet" description="New enquiries from your listings and contact form will appear here." action={<Button size="sm" icon={Plus} onClick={openCreate}>Send an inquiry</Button>} />}
        />
        {rows.length > 0 && <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />}
      </Card>

      {/* Detail */}
      <Drawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.name || 'Inquiry'}
        description={detail?.subject || detail?.type}
        width="max-w-xl"
        footer={
          isStaffRole ? (
            <div className="space-y-3">
              <div>
                <p className="label-base">Reply to this lead</p>
                <Textarea rows={3} value={response} onChange={(e) => setResponse(e.target.value)} placeholder="Write your response…" />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button icon={Send} onClick={sendResponse} loading={busy === 'respond'}>Send reply</Button>
                <Select value={''} placeholder="Change status" containerClassName="w-full sm:w-40" className="h-10 text-xs" options={STATUSES} onChange={(e) => { if (e.target.value) changeStatus(e.target.value); }} disabled={busy === 'status'} />
                {isOwner && (
                  <>
                    <Select value={assignId} placeholder="Assign agent" containerClassName="w-full sm:w-40" className="h-10 text-xs" options={agents.map((a) => ({ value: a._id, label: a.name }))} onChange={(e) => setAssignId(e.target.value)} />
                    <Button variant="secondary" icon={UserCheck} onClick={assign} loading={busy === 'assign'}>Assign</Button>
                  </>
                )}
              </div>
            </div>
          ) : null
        }
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge status={detail.status} dot />
              <Badge tone="slate" size="sm">{titleCase(detail.type)}</Badge>
              {detail.isRead && <Badge tone="emerald" size="sm">read</Badge>}
            </div>

            <Card className="p-4">
              <InfoRow label="Received" value={formatDateTime(detail.createdAt)} icon={Clock} />
              <InfoRow label="Email" value={detail.email} icon={Mail} />
              <InfoRow label="Phone" value={detail.phone || '—'} icon={Phone} />
              <InfoRow label="Property" value={detail.property?.title || 'General enquiry'} icon={Home} />
              <InfoRow label="Owner" value={detail.owner?.name || '—'} icon={Building2} />
              <InfoRow label="Assigned to" value={detail.assignedTo?.name || '—'} icon={UserCheck} />
              <InfoRow label="Budget" value={detail.budget?.min || detail.budget?.max ? `${formatINR(detail.budget.min)} – ${formatINR(detail.budget.max)}` : '—'} icon={Wallet} />
            </Card>

            <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-navy-400">Message</p>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-navy-700">{detail.message}</p>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-navy-400">Conversation</p>
              {detail.responses?.length ? (
                <div className="space-y-2">
                  {detail.responses.map((r, i) => (
                    <div key={i} className="rounded-xl border border-brand-100 bg-brand-50/50 p-3">
                      <p className="whitespace-pre-line text-xs leading-relaxed text-navy-700">{r.message}</p>
                      <p className="mt-1 text-[10px] text-navy-400">{r.by?.name || 'Team'} · {formatDateTime(r.at)}</p>
                    </div>
                  ))}
                </div>
              ) : <p className="rounded-xl border border-dashed border-navy-200 px-4 py-6 text-center text-xs text-navy-400">No replies yet.</p>}
            </div>
          </div>
        )}
      </Drawer>

      {/* Create */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Send an inquiry"
        description="The listing team will receive your message and reply from their dashboard."
        size="lg"
        footer={<><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button icon={Send} onClick={createInquiry} loading={busy === 'create'}>Send inquiry</Button></>}
      >
        <div className="space-y-4">
          <Select label="Property" required placeholder="Select a property" options={properties.map((p) => ({ value: p._id, label: `${p.title} · ${p.address?.city || ''}` }))} value={form.property} onChange={(e) => setForm((f) => ({ ...f, property: e.target.value }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Your name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            <Input label="Email" type="email" required value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            <Input label="Phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
            <Select label="Inquiry type" required options={TYPES} value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))} />
            <Input label="Budget min (₹)" type="number" min="0" value={form.budgetMin} onChange={(e) => setForm((f) => ({ ...f, budgetMin: e.target.value }))} />
            <Input label="Budget max (₹)" type="number" min="0" value={form.budgetMax} onChange={(e) => setForm((f) => ({ ...f, budgetMax: e.target.value }))} />
            <Input label="Subject" value={form.subject} onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))} containerClassName="sm:col-span-2" placeholder="e.g. Interested in a long-term lease" />
          </div>
          <Textarea label="Message" required rows={4} value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} placeholder="Tell the team what you are looking for…" />
        </div>
      </Modal>
    </div>
  );
}
