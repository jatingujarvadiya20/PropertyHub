import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardCheck, Building2, UserCheck, CheckCircle2, XCircle, RefreshCw, MapPin,
  ShieldCheck, Mail, Phone, BadgeCheck, Clock, AlertTriangle, ExternalLink, Search,
} from 'lucide-react';
import api from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Badge, Card, CardHeader, EmptyState, Alert, Tabs, Avatar,
  StatCard, Textarea, IconButton, Pagination,
} from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';
import { formatINR, formatDate, timeAgo, getCover, titleCase } from '../../lib/utils';

export default function ApprovalsPage() {
  const toast = useToast();
  const [tab, setTab] = useState('properties');
  const [properties, setProperties] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [rejecting, setRejecting] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [propRes, userRes] = await Promise.all([
        api.get('/properties', { params: { scope: 'manage', status: 'pending', limit: 50 } }),
        api.get('/users', { params: { approval: 'pending', limit: 50 } }),
      ]);
      setProperties(propRes.data.data || []);
      setUsers((userRes.data.data || []).filter((u) => ['owner', 'agent'].includes(u.role)));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const run = async (key, fn, message) => {
    setBusy(key);
    try {
      const res = await fn();
      toast.success(res?.data?.message || message);
      setRejecting(null);
      setRejectReason('');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const approveProperty = (p) => run(`prop-${p._id}`, () => api.patch(`/properties/${p._id}/approve`), 'Listing approved');
  const rejectProperty = () => {
    if (rejectReason.trim().length < 5) {
      toast.warning('Add a clear rejection reason');
      return;
    }
    run(`rej-${rejecting._id}`, () => api.patch(`/properties/${rejecting._id}/reject`, { reason: rejectReason.trim() }), 'Listing rejected');
  };
  const approveUser = (u) => run(`user-${u._id}`, () => api.patch(`/users/${u._id}/approve`), 'Account approved');
  const rejectUser = () => {
    if (rejectReason.trim().length < 5) {
      toast.warning('Add a clear rejection reason');
      return;
    }
    run(`rej-user-${rejecting._id}`, () => api.patch(`/users/${rejecting._id}/reject`, { reason: rejectReason.trim() }), 'Account rejected');
  };

  const filteredProperties = properties.filter((p) => !q || p.title?.toLowerCase().includes(q.toLowerCase()) || p.propertyId?.toLowerCase().includes(q.toLowerCase()));
  const filteredUsers = users.filter((u) => !q || u.name?.toLowerCase().includes(q.toLowerCase()) || u.email?.toLowerCase().includes(q.toLowerCase()));

  return (
    <div>
      <PageHeader
        title="Approvals"
        description="Verify professional accounts and moderate listings before they go live on the marketplace."
        actions={<Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh queue</Button>}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard label="Listings waiting" value={properties.length} icon={Building2} tone="amber" hint="New and resubmitted listings" />
        <StatCard label="Accounts waiting" value={users.length} icon={UserCheck} tone="rose" hint="Owners and agents to verify" />
        <StatCard label="Total in queue" value={properties.length + users.length} icon={ClipboardCheck} tone="violet" hint="Action needed from you" />
      </div>

      {error && <Alert tone="error" className="mb-4" title="Could not load approvals">{error}</Alert>}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            tabs={[{ value: 'properties', label: `Listings (${properties.length})` }, { value: 'accounts', label: `Accounts (${users.length})` }]}
            value={tab}
            onChange={(v) => { setTab(v); setQ(''); setPage(1); }}
            className="border-0 p-0"
          />
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === 'properties' ? 'Search listings…' : 'Search accounts…'} className="h-9 w-full rounded-lg border border-navy-200 pl-8 pr-3 text-xs focus:border-brand-400 focus:outline-none sm:w-56" />
          </div>
        </div>

        {tab === 'properties' && (
          loading ? <div className="space-y-2 p-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-24 rounded-xl" />)}</div> :
          filteredProperties.length === 0 ? (
            <EmptyState icon={BadgeCheck} title="No listings awaiting review" description="Every submitted listing has been moderated. New submissions will appear here automatically." action={<Button to="/dashboard/properties" size="sm" variant="outline">Open all properties</Button>} />
          ) : (
            <div className="divide-y divide-navy-100">
              {filteredProperties.map((p) => (
                <div key={p._id} className="flex flex-col gap-4 p-4 sm:flex-row">
                  <div className="h-28 w-full shrink-0 overflow-hidden rounded-xl bg-navy-100 sm:h-24 sm:w-36">
                    {getCover(p) ? <img src={getCover(p)} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center"><Building2 className="h-6 w-6 text-navy-300" /></div>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-sm font-extrabold text-navy-900">{p.title}</h3>
                      <Badge tone="amber" size="sm">pending</Badge>
                      <Badge tone="slate" size="sm">{p.propertyId}</Badge>
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-navy-500"><MapPin className="h-3 w-3" />{[p.address?.line1, p.address?.city, p.address?.state].filter(Boolean).join(', ')}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-navy-500">
                      <span className="font-bold text-navy-900">{formatINR(p.category === 'rent' ? p.rent : p.price)}{p.category === 'rent' ? '/mo' : ''}</span>
                      <span>{p.bedrooms} BHK · {Number(p.area || 0).toLocaleString('en-IN')} sqft</span>
                      <span>{titleCase(p.type)} · {titleCase(p.furnishing)}</span>
                      <span>Owner: {p.owner?.name || '—'}</span>
                      <span>Submitted {timeAgo(p.createdAt)}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" icon={CheckCircle2} onClick={() => approveProperty(p)} loading={busy === `prop-${p._id}`}>Approve & publish</Button>
                      <Button size="sm" variant="outline" icon={XCircle} onClick={() => { setRejecting({ ...p, kind: 'property' }); setRejectReason(''); }}>Reject</Button>
                      <Button size="sm" variant="ghost" icon={ExternalLink} to={`/properties/${p.slug || p._id}`}>Preview</Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {tab === 'accounts' && (
          loading ? <div className="space-y-2 p-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-20 rounded-xl" />)}</div> :
          filteredUsers.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No accounts awaiting verification" description="All owner and agent accounts are reviewed. New professional sign-ups will appear here." action={<Button to="/dashboard/users" size="sm" variant="outline">Manage users</Button>} />
          ) : (
            <div className="divide-y divide-navy-100">
              {filteredUsers.map((u) => (
                <div key={u._id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                  <Avatar user={u} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-navy-900">{u.name}</h3>
                      <Badge tone="violet" size="sm">{u.role}</Badge>
                      <Badge tone="amber" size="sm">pending</Badge>
                      {u.isEmailVerified ? <Badge tone="emerald" size="sm">email verified</Badge> : <Badge tone="rose" size="sm">email unverified</Badge>}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-navy-500">
                      <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" />{u.email}</span>
                      {u.phone && <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />{u.phone}</span>}
                      {u.company && <span>{u.company}</span>}
                      {u.licenseNumber && <span>License {u.licenseNumber}</span>}
                      <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />Joined {formatDate(u.createdAt)}</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" icon={CheckCircle2} onClick={() => approveUser(u)} loading={busy === `user-${u._id}`}>Approve</Button>
                    <Button size="sm" variant="outline" icon={XCircle} onClick={() => { setRejecting({ ...u, kind: 'user' }); setRejectReason(''); }}>Reject</Button>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </Card>

      <Alert tone="info" icon={AlertTriangle} className="mt-5" title="Verification checklist">
        Confirm identity documents, business details and contact information before approving. Rejections send your note to the applicant so they can correct the issue and resubmit.
      </Alert>

      <Modal
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title={rejecting?.kind === 'user' ? 'Reject account' : 'Reject listing'}
        description={rejecting?.kind === 'user' ? `Explain what ${rejecting?.name} needs to fix before verification.` : `Explain what needs to change for “${rejecting?.title}”.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setRejecting(null)}>Cancel</Button>
            <Button variant="danger" onClick={rejecting?.kind === 'user' ? rejectUser : rejectProperty} loading={busy.includes('rej')}>
              {rejecting?.kind === 'user' ? 'Reject account' : 'Reject listing'}
            </Button>
          </>
        }
      >
        <Textarea label="Reason (sent to the applicant)" rows={4} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder={rejecting?.kind === 'user' ? 'e.g. The licence number could not be verified. Please upload a clearer document.' : 'e.g. The photos are unclear and the address does not match the map pin.'} />
      </Modal>
    </div>
  );
}
