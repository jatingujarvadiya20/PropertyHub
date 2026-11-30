import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2, Plus, Search, Eye, Pencil, Trash2, CheckCircle2, XCircle, Send, MapPin,
  MoreHorizontal, BedDouble, Maximize, RefreshCw, Filter, ExternalLink, Globe2,
} from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Badge, Card, EmptyState, Pagination, Tabs,
  Textarea, IconButton, Alert,
} from '../../components/ui/Primitives';
import { Modal, ConfirmDialog } from '../../components/ui/Modal';
import { DataTable } from '../../components/ui/DataTable';
import { formatINR, formatDate, titleCase, getCover, cn } from '../../lib/utils';

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'approved', label: 'Live' },
  { value: 'pending', label: 'Pending' },
  { value: 'draft', label: 'Drafts' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'archived', label: 'Archived' },
];

export default function PropertiesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'superadmin';
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 12 };
      if (status) params.status = status;
      if (search) params.q = search;
      let res;
      if (isAdmin) {
        params.scope = 'manage';
        res = await api.get('/properties', { params });
      } else {
        res = await api.get('/properties/mine', { params });
      }
      setRows(res.data.data || []);
      setMeta(res.data.meta || { page: 1, pages: 1, total: res.data.data?.length || 0 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, page, status, search]);

  useEffect(() => {
    load();
  }, [load]);

  const submitSearch = (e) => {
    e.preventDefault();
    setPage(1);
    setSearch(q.trim());
  };

  const changeStatus = (value) => {
    setStatus(value);
    setPage(1);
  };

  const run = async (key, fn, successMessage) => {
    setBusy(key);
    setActionError('');
    try {
      const res = await fn();
      toast.success(successMessage || res?.data?.message || 'Done');
      setConfirm(null);
      setRejecting(null);
      setRejectReason('');
      await load();
    } catch (err) {
      setActionError(err.message);
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const approve = (p) => run(`approve-${p._id}`, () => api.patch(`/properties/${p._id}/approve`), 'Property approved and published');
  const submitForReview = (p) => run(`submit-${p._id}`, () => api.patch(`/properties/${p._id}/status`), 'Listing submitted for approval');
  const setAvailability = (p, availability) => run(`avail-${p._id}`, () => api.patch(`/properties/${p._id}/availability`, { availability }), `Marked ${availability}`);
  const archive = (p) => run(`delete-${p._id}`, () => api.delete(`/properties/${p._id}`), 'Listing removed');
  const reject = () => {
    if (rejectReason.trim().length < 5) {
      setActionError('Please provide a clear rejection reason.');
      return;
    }
    run(`reject-${rejecting._id}`, () => api.patch(`/properties/${rejecting._id}/reject`, { reason: rejectReason.trim() }), 'Property rejected and owner notified');
  };

  const columns = [
    {
      key: 'title',
      header: 'Property',
      render: (p) => (
        <div className="flex items-center gap-3">
          <div className="h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-navy-100">
            {getCover(p) ? <img src={getCover(p)} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center"><Building2 className="h-4 w-4 text-navy-300" /></div>}
          </div>
          <div className="min-w-0">
            <Link to={`/properties/${p.slug || p._id}`} className="line-clamp-1 text-[13px] font-bold text-navy-900 hover:text-brand-700">{p.title}</Link>
            <p className="mt-0.5 flex items-center gap-1 text-[10px] text-navy-500"><MapPin className="h-3 w-3" />{p.address?.city}{p.address?.state ? `, ${p.address.state}` : ''}</p>
            <p className="mt-0.5 font-mono text-[9px] text-navy-400">{p.propertyId}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      render: (p) => (
        <div>
          <p className="text-xs font-bold text-navy-900">{formatINR(p.category === 'rent' ? p.rent : p.price)}</p>
          <p className="text-[10px] text-navy-500">{p.category === 'rent' ? 'per month' : 'sale price'}</p>
        </div>
      ),
    },
    {
      key: 'specs',
      header: 'Specs',
      render: (p) => (
        <div className="flex flex-wrap gap-x-2 gap-y-1 text-[10px] text-navy-500">
          <span className="inline-flex items-center gap-0.5"><BedDouble className="h-3 w-3" />{p.bedrooms || 0} BHK</span>
          <span className="inline-flex items-center gap-0.5"><Maximize className="h-3 w-3" />{Number(p.area || 0).toLocaleString('en-IN')} sqft</span>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (p) => <Badge status={p.status} dot>{p.status}</Badge> },
    { key: 'availability', header: 'Availability', render: (p) => <Badge status={p.availability}>{p.availability}</Badge> },
    { key: 'views', header: 'Views', align: 'right', render: (p) => <span className="text-xs font-semibold text-navy-700">{Number(p.views || 0).toLocaleString('en-IN')}</span> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (p) => (
        <div className="flex flex-wrap items-center justify-end gap-1">
          <IconButton icon={Eye} label="View public listing" onClick={() => navigate(`/properties/${p.slug || p._id}`)} />
          {p.status !== 'archived' && <IconButton icon={Pencil} label="Edit listing" onClick={() => navigate(`/dashboard/properties/${p._id}/edit`)} />}
          {isAdmin && p.status === 'pending' && (
            <>
              <IconButton icon={CheckCircle2} label="Approve" className="text-emerald-600 hover:bg-emerald-50" onClick={() => approve(p)} disabled={busy === `approve-${p._id}`} />
              <IconButton icon={XCircle} label="Reject" className="text-rose-600 hover:bg-rose-50" onClick={() => { setActionError(''); setRejecting(p); }} />
            </>
          )}
          {!isAdmin && ['draft', 'rejected'].includes(p.status) && (
            <IconButton icon={Send} label="Submit for approval" onClick={() => submitForReview(p)} disabled={busy === `submit-${p._id}`} />
          )}
          {p.status === 'approved' && p.availability !== 'occupied' && (
            <button
              type="button"
              onClick={() => setAvailability(p, p.availability === 'available' ? 'unavailable' : 'available')}
              className="rounded-lg px-2 py-1 text-[10px] font-semibold text-navy-500 hover:bg-navy-100"
            >
              {p.availability === 'available' ? 'Mark unavailable' : 'Mark available'}
            </button>
          )}
          <IconButton icon={Trash2} label="Remove listing" className="hover:bg-rose-50 hover:text-rose-600" onClick={() => setConfirm(p)} />
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={isAdmin ? 'All properties' : 'My properties'}
        description={isAdmin ? 'Moderate every listing on the platform, approve submissions and manage availability.' : 'Create, edit and publish listings. New and edited listings go through admin moderation.'}
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>
            {isAdmin && <Button to="/dashboard/google-import" variant="soft" size="sm" icon={Globe2}>Import from Google</Button>}
            {['owner', 'agent', 'superadmin'].includes(user?.role) && (
              <Button to="/dashboard/properties/new" size="sm" icon={Plus}>Add property</Button>
            )}
          </>
        }
      />

      {actionError && !rejecting && <Alert tone="error" className="mb-4" title="Action failed">{actionError}</Alert>}
      {error && <Alert tone="error" className="mb-4">{error}</Alert>}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs tabs={STATUS_TABS} value={status} onChange={changeStatus} className="border-0 p-0" />
          <form onSubmit={submitSearch} className="flex gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title" className="h-9 w-full rounded-lg border border-navy-200 bg-white pl-8 pr-3 text-xs text-navy-800 placeholder:text-navy-400 focus:border-brand-400 focus:outline-none sm:w-48" />
            </div>
            <Button type="submit" size="sm" variant="outline">Search</Button>
          </form>
        </div>

        <DataTable
          rows={rows}
          columns={columns}
          loading={loading}
          empty={
            <EmptyState
              icon={Building2}
              title={status ? `No ${status} listings` : 'No properties yet'}
              description={isAdmin ? 'Properties created by owners and agents will appear here for moderation.' : 'Create your first listing to start receiving enquiries and applications.'}
              action={!isAdmin ? <Button to="/dashboard/properties/new" icon={Plus}>Add your first property</Button> : null}
            />
          }
        />
        {rows.length > 0 && <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />}
      </Card>

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={() => archive(confirm)}
        loading={busy === `delete-${confirm?._id}`}
        title="Remove this listing?"
        confirmLabel="Remove listing"
        description={`“${confirm?.title}” will be archived and hidden from the marketplace. Properties with an active lease cannot be removed.`}
      />

      <Modal
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="Reject listing"
        description={`Explain what needs to change for “${rejecting?.title}”. The owner receives this reason.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setRejecting(null)}>Cancel</Button>
            <Button variant="danger" onClick={reject} loading={busy === `reject-${rejecting?._id}`}>Reject listing</Button>
          </>
        }
      >
        {actionError && <Alert tone="error" className="mb-3">{actionError}</Alert>}
        <Textarea label="Rejection reason" rows={4} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="e.g. Photos are unclear and the address does not match the map pin." />
      </Modal>
    </div>
  );
}
