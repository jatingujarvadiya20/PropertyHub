import { useCallback, useEffect, useState } from 'react';
import {
  Users, UserPlus, Search, RefreshCw, ShieldCheck, ShieldAlert, Ban, CheckCircle2,
  Pencil, Trash2, Mail, Phone, BadgeCheck, Filter, MoreHorizontal, KeyRound, Copy,
} from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Input, Select, Badge, Card, EmptyState, Pagination, Avatar,
  Alert, StatCard, IconButton, Textarea,
} from '../../components/ui/Primitives';
import { Modal, ConfirmDialog } from '../../components/ui/Modal';
import { DataTable } from '../../components/ui/DataTable';
import { formatDate, timeAgo, titleCase } from '../../lib/utils';
import { ROLE_LABELS } from '../../lib/constants';

const ROLES = [
  { value: 'superadmin', label: 'Super Admin' },
  { value: 'owner', label: 'Owner' },
  { value: 'agent', label: 'Agent' },
  { value: 'customer', label: 'Customer' },
  { value: 'staff', label: 'Staff' },
];

const APPROVALS = [
  { value: 'approved', label: 'Approved' },
  { value: 'pending', label: 'Pending' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'not_required', label: 'Not required' },
];

const emptyStaff = { name: '', email: '', phone: '', password: '', staffSkills: '' };

export default function UsersPage() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ role: '', approval: '', status: '', verified: '', q: '' });
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [confirm, setConfirm] = useState(null);
  const [staffOpen, setStaffOpen] = useState(false);
  const [staffForm, setStaffForm] = useState(emptyStaff);
  const [staffResult, setStaffResult] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 15 };
      Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v; });
      const res = await api.get('/users', { params });
      setRows(res.data.data || []);
      setMeta(res.data.meta || { page: 1, pages: 1, total: 0 });
      setCounts(res.data.meta?.counts || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, filters]);

  useEffect(() => { load(); }, [load]);

  const countFor = (role) => counts.find((c) => c._id === role)?.count || 0;

  const setFilter = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const submitSearch = (e) => {
    e.preventDefault();
    setFilter('q', q.trim());
  };

  const run = async (key, fn, message) => {
    setBusy(key);
    try {
      const res = await fn();
      toast.success(res?.data?.message || message);
      setConfirm(null);
      setEditing(null);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const openEdit = (u) => {
    setEditing(u);
    setEditForm({
      name: u.name || '', phone: u.phone || '', role: u.role || 'customer',
      approvalStatus: u.approvalStatus || 'not_required', commissionRate: u.commissionRate ?? '',
      company: u.company || '', licenseNumber: u.licenseNumber || '',
      staffSkills: (u.staffSkills || []).join(', '), bio: u.bio || '',
      isActive: u.isActive !== false,
    });
  };

  const saveEdit = () => {
    const payload = {
      name: editForm.name, phone: editForm.phone, role: editForm.role,
      approvalStatus: editForm.approvalStatus, company: editForm.company,
      licenseNumber: editForm.licenseNumber, bio: editForm.bio, isActive: editForm.isActive,
      staffSkills: editForm.staffSkills ? editForm.staffSkills.split(',').map((s) => s.trim()).filter(Boolean) : [],
    };
    if (editForm.commissionRate !== '') payload.commissionRate = Number(editForm.commissionRate);
    run(`edit-${editing._id}`, () => api.patch(`/users/${editing._id}`, payload), 'User updated');
  };

  const createStaff = async () => {
    if (!staffForm.name || !staffForm.email) {
      toast.warning('Name and email are required');
      return;
    }
    setBusy('staff');
    try {
      const res = await api.post('/users/staff', {
        ...staffForm,
        staffSkills: staffForm.staffSkills ? staffForm.staffSkills.split(',').map((s) => s.trim()).filter(Boolean) : [],
      });
      setStaffResult(res.data.data);
      toast.success(res.data.message);
      setStaffForm(emptyStaff);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'User',
      render: (u) => (
        <div className="flex items-center gap-3">
          <Avatar user={u} />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-navy-900">{u.name} {u._id === me?._id && <span className="text-[10px] font-medium text-brand-600">(you)</span>}</p>
            <p className="truncate text-[11px] text-navy-500">{u.email}</p>
            {u.phone && <p className="text-[10px] text-navy-400">{u.phone}</p>}
          </div>
        </div>
      ),
    },
    { key: 'role', header: 'Role', render: (u) => <Badge tone={u.role === 'superadmin' ? 'rose' : u.role === 'owner' ? 'blue' : u.role === 'agent' ? 'violet' : 'slate'} size="sm">{ROLE_LABELS[u.role] || u.role}</Badge> },
    {
      key: 'approvalStatus',
      header: 'Verification',
      render: (u) => (
        <div className="space-y-1">
          <Badge status={u.approvalStatus} size="sm">{u.approvalStatus?.replace('_', ' ')}</Badge>
          {u.isEmailVerified ? <p className="text-[10px] font-medium text-emerald-600">Email verified</p> : <p className="text-[10px] font-medium text-amber-600">Email unverified</p>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => (
        <Badge tone={u.isBlocked ? 'rose' : u.isActive === false ? 'slate' : 'emerald'} size="sm" dot>
          {u.isBlocked ? 'blocked' : u.isActive === false ? 'inactive' : 'active'}
        </Badge>
      ),
    },
    {
      key: 'meta',
      header: 'Details',
      render: (u) => (
        <div className="text-[11px] text-navy-500">
          {u.company && <p>{u.company}</p>}
          {u.commissionRate !== undefined && u.role === 'agent' && <p>{u.commissionRate}% agreed brokerage</p>}
          {u.staffSkills?.length > 0 && <p className="line-clamp-1">{u.staffSkills.join(', ')}</p>}
          <p className="text-[10px] text-navy-400">Joined {formatDate(u.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (u) => (
        <div className="flex items-center justify-end gap-1">
          {['owner', 'agent'].includes(u.role) && u.approvalStatus === 'pending' && (
            <>
              <IconButton icon={CheckCircle2} label="Approve" className="text-emerald-600 hover:bg-emerald-50" onClick={() => run(`approve-${u._id}`, () => api.patch(`/users/${u._id}/approve`), 'Account approved')} disabled={busy === `approve-${u._id}`} />
              <IconButton icon={ShieldAlert} label="Reject" className="text-rose-600 hover:bg-rose-50" onClick={() => run(`reject-${u._id}`, () => api.patch(`/users/${u._id}/reject`, { reason: 'Verification requirements not met' }), 'Account rejected')} />
            </>
          )}
          <IconButton icon={Pencil} label="Edit user" onClick={() => openEdit(u)} />
          {u.role !== 'superadmin' && u._id !== me?._id && (
            <>
              <IconButton
                icon={u.isBlocked ? ShieldCheck : Ban}
                label={u.isBlocked ? 'Unblock' : 'Block'}
                className={u.isBlocked ? 'text-emerald-600 hover:bg-emerald-50' : 'text-amber-600 hover:bg-amber-50'}
                onClick={() => run(`block-${u._id}`, () => api.patch(`/users/${u._id}/block`, { blocked: !u.isBlocked }), u.isBlocked ? 'User unblocked' : 'User blocked')}
              />
              <IconButton icon={Trash2} label="Delete" className="hover:bg-rose-50 hover:text-rose-600" onClick={() => setConfirm(u)} />
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Users & roles"
        description="Manage every account on the platform: verify professionals, adjust roles, block abuse, delete accounts and create maintenance staff."
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>
            <Button size="sm" icon={UserPlus} onClick={() => { setStaffOpen(true); setStaffResult(null); }}>Add staff</Button>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {['superadmin', 'owner', 'agent', 'customer', 'staff'].map((role) => (
          <button
            key={role}
            type="button"
            onClick={() => setFilter('role', filters.role === role ? '' : role)}
            className={`rounded-xl border p-3 text-left transition ${filters.role === role ? 'border-brand-300 bg-brand-50' : 'border-navy-100 bg-white hover:border-brand-200'}`}
          >
            <p className="text-[10px] font-bold uppercase tracking-wide text-navy-400">{ROLE_LABELS[role]}</p>
            <p className="mt-1 font-display text-xl font-extrabold text-navy-900">{countFor(role)}</p>
          </button>
        ))}
      </div>

      {error && <Alert tone="error" className="mb-4">{error}</Alert>}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center">
          <form onSubmit={submitSearch} className="flex flex-1 gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or phone" className="h-9 w-full rounded-lg border border-navy-200 pl-8 pr-3 text-xs focus:border-brand-400 focus:outline-none" />
            </div>
            <Button type="submit" size="sm" variant="outline">Search</Button>
          </form>
          <div className="flex flex-wrap gap-2">
            <select value={filters.role} onChange={(e) => setFilter('role', e.target.value)} className="h-9 rounded-lg border border-navy-200 bg-white px-2 text-xs font-medium text-navy-700 focus:border-brand-400 focus:outline-none">
              <option value="">All roles</option>
              {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
            <select value={filters.approval} onChange={(e) => setFilter('approval', e.target.value)} className="h-9 rounded-lg border border-navy-200 bg-white px-2 text-xs font-medium text-navy-700 focus:border-brand-400 focus:outline-none">
              <option value="">All verification</option>
              {APPROVALS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
            <select value={filters.status} onChange={(e) => setFilter('status', e.target.value)} className="h-9 rounded-lg border border-navy-200 bg-white px-2 text-xs font-medium text-navy-700 focus:border-brand-400 focus:outline-none">
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="blocked">Blocked</option>
            </select>
            <select value={filters.verified} onChange={(e) => setFilter('verified', e.target.value)} className="h-9 rounded-lg border border-navy-200 bg-white px-2 text-xs font-medium text-navy-700 focus:border-brand-400 focus:outline-none">
              <option value="">Email any</option>
              <option value="true">Verified</option>
            </select>
          </div>
        </div>

        <DataTable
          rows={rows}
          columns={columns}
          loading={loading}
          empty={<EmptyState icon={Users} title="No users match these filters" description="Try clearing the filters or search for a different name or email." action={<Button size="sm" variant="outline" onClick={() => { setFilters({ role: '', approval: '', status: '', verified: '', q: '' }); setQ(''); setPage(1); }}>Clear filters</Button>} />}
        />
        {rows.length > 0 && <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />}
      </Card>

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={() => run(`delete-${confirm._id}`, () => api.delete(`/users/${confirm._id}`), 'User deleted permanently')}
        loading={busy === `delete-${confirm?._id}`}
        title="Delete this account?"
        confirmLabel="Delete account"
        description={`${confirm?.name} will be permanently removed. Their listings, leases and payment history are preserved under “Deleted User”; chats, favourites, notifications and reviews are removed.`}
      />

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Edit ${editing?.name || 'user'}`}
        description={editing?.email}
        footer={<><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={saveEdit} loading={busy === `edit-${editing?._id}`}>Save changes</Button></>}
        size="lg"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Full name" value={editForm.name || ''} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} />
          <Input label="Phone" value={editForm.phone || ''} onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))} />
          <Select label="Role" options={ROLES} value={editForm.role || ''} onChange={(e) => setEditForm((f) => ({ ...f, role: e.target.value }))} />
          <Select label="Verification" options={APPROVALS} value={editForm.approvalStatus || ''} onChange={(e) => setEditForm((f) => ({ ...f, approvalStatus: e.target.value }))} />
          <Input label="Company" value={editForm.company || ''} onChange={(e) => setEditForm((f) => ({ ...f, company: e.target.value }))} />
          <Input label="License number" value={editForm.licenseNumber || ''} onChange={(e) => setEditForm((f) => ({ ...f, licenseNumber: e.target.value }))} />
          {editForm.role === 'agent' && (
            <Input label="Agreed brokerage rate (%)" type="number" min="0" max="25" step="0.1" value={editForm.commissionRate} onChange={(e) => setEditForm((f) => ({ ...f, commissionRate: e.target.value }))} />
          )}
          {editForm.role === 'staff' && (
            <Input label="Skills (comma separated)" placeholder="plumbing, electrical" value={editForm.staffSkills} onChange={(e) => setEditForm((f) => ({ ...f, staffSkills: e.target.value }))} />
          )}
          <Textarea label="Internal bio / notes" rows={3} value={editForm.bio || ''} onChange={(e) => setEditForm((f) => ({ ...f, bio: e.target.value }))} containerClassName="sm:col-span-2" />
          <label className="flex items-center gap-2 text-sm text-navy-700 sm:col-span-2">
            <input type="checkbox" checked={Boolean(editForm.isActive)} onChange={(e) => setEditForm((f) => ({ ...f, isActive: e.target.checked }))} className="h-4 w-4 rounded border-navy-300 accent-brand-600" />
            Account is active (can sign in)
          </label>
        </div>
      </Modal>

      <Modal
        open={staffOpen}
        onClose={() => { setStaffOpen(false); setStaffResult(null); }}
        title="Create maintenance staff"
        description="Staff accounts skip admin verification and can be assigned work orders immediately."
        footer={
          staffResult ? <Button onClick={() => { setStaffOpen(false); setStaffResult(null); }}>Done</Button> :
          <><Button variant="outline" onClick={() => setStaffOpen(false)}>Cancel</Button><Button onClick={createStaff} loading={busy === 'staff'} icon={UserPlus}>Create account</Button></>
        }
      >
        {staffResult ? (
          <div className="space-y-3">
            <Alert tone="success" title="Staff account created">Share these credentials securely with {staffResult.user?.name}.</Alert>
            <div className="rounded-xl border border-navy-100 bg-navy-50 p-3 text-xs">
              <p><span className="text-navy-500">Email:</span> <span className="font-semibold text-navy-900">{staffResult.user?.email}</span></p>
              <p className="mt-1"><span className="text-navy-500">Temporary password:</span> <span className="font-mono font-semibold text-navy-900">{staffResult.tempPassword || '(chosen by you)'}</span></p>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Full name" required value={staffForm.name} onChange={(e) => setStaffForm((f) => ({ ...f, name: e.target.value }))} />
            <Input label="Email" type="email" required value={staffForm.email} onChange={(e) => setStaffForm((f) => ({ ...f, email: e.target.value }))} />
            <Input label="Phone" value={staffForm.phone} onChange={(e) => setStaffForm((f) => ({ ...f, phone: e.target.value }))} />
            <Input label="Password (optional)" type="text" placeholder="Auto-generated if blank" value={staffForm.password} onChange={(e) => setStaffForm((f) => ({ ...f, password: e.target.value }))} />
            <Input label="Skills (comma separated)" placeholder="plumbing, hvac, electrical" value={staffForm.staffSkills} onChange={(e) => setStaffForm((f) => ({ ...f, staffSkills: e.target.value }))} containerClassName="sm:col-span-2" />
          </div>
        )}
      </Modal>
    </div>
  );
}
