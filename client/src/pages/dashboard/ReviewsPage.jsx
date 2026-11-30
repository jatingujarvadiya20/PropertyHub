import { useCallback, useEffect, useState } from 'react';
import {
  Star, ShieldCheck, CheckCircle2, XCircle, RefreshCw, Eye, MessageSquare,
  BadgeCheck, AlertTriangle,
} from 'lucide-react';
import api from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Badge, Card, EmptyState, Pagination, Tabs, Avatar, Alert,
  StatCard, Textarea, StarRating,
} from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';
import { DataTable } from '../../components/ui/DataTable';
import { formatDate, timeAgo, titleCase } from '../../lib/utils';

const TABS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Published' },
  { value: 'rejected', label: 'Rejected' },
];

export default function ReviewsPage() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const [moderating, setModerating] = useState(null);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 15 };
      if (status) params.status = status;
      const res = await api.get('/reviews/admin/list', { params });
      setRows(res.data.data || []);
      setMeta(res.data.meta || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => { load(); }, [load]);

  const moderate = async (nextStatus) => {
    if (nextStatus === 'rejected' && note.trim().length < 5) {
      toast.warning('Add a short note explaining the rejection');
      return;
    }
    setBusy(nextStatus);
    try {
      const res = await api.patch(`/reviews/${moderating._id}/moderate`, { status: nextStatus, note: note.trim() || undefined });
      toast.success(res.data.message || `Review ${nextStatus}`);
      setModerating(null);
      setNote('');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const pendingCount = rows.filter((r) => r.status === 'pending').length;
  const avgRating = rows.length ? (rows.reduce((s, r) => s + Number(r.rating || 0), 0) / rows.length).toFixed(1) : '0.0';

  const columns = [
    {
      key: 'review',
      header: 'Review',
      render: (r) => (
        <div className="max-w-md">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[13px] font-bold text-navy-900">{r.title || 'Untitled review'}</p>
            {r.isVerifiedTenant && <Badge tone="emerald" size="sm">verified customer</Badge>}
          </div>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-navy-500">{r.comment}</p>
        </div>
      ),
    },
    {
      key: 'rating',
      header: 'Rating',
      render: (r) => <StarRating value={r.rating} size="sm" showValue />,
    },
    {
      key: 'property',
      header: 'Property',
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-navy-800">{r.property?.title || 'Removed listing'}</p>
          <Button to={`/properties/${r.property?.slug || r.property?._id}`} variant="ghost" size="xs" icon={Eye}>View</Button>
        </div>
      ),
    },
    {
      key: 'user',
      header: 'Author',
      render: (r) => (
        <div className="flex items-center gap-2">
          <Avatar user={r.user} size="sm" />
          <div>
            <p className="text-xs font-semibold text-navy-800">{r.user?.name || 'Unknown'}</p>
            <p className="text-[10px] text-navy-400">{r.user?.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (r) => <Badge status={r.status} dot /> },
    { key: 'created', header: 'Submitted', render: (r) => <span className="text-xs text-navy-500" title={formatDate(r.createdAt)}>{timeAgo(r.createdAt)}</span> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          {['pending', 'rejected'].includes(r.status) && (
            <Button size="xs" variant="soft" icon={CheckCircle2} onClick={() => { setModerating(r); setNote(''); }}>Publish</Button>
          )}
          {r.status === 'approved' && (
            <Button size="xs" variant="danger-soft" icon={XCircle} onClick={() => { setModerating(r); setNote(''); }}>Reject</Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Review moderation"
        description="Publish verified customer reviews, reject inappropriate content and keep listing ratings trustworthy."
        actions={<Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <StatCard label="Total reviews" value={meta.total} icon={MessageSquare} tone="brand" />
        <StatCard label="Awaiting review" value={pendingCount} icon={AlertTriangle} tone="amber" hint="On this page" />
        <StatCard label="Average rating" value={`${avgRating} / 5`} icon={Star} tone="emerald" hint="On this page" />
        <StatCard label="Verified customers" value={rows.filter((r) => r.isVerifiedTenant).length} icon={BadgeCheck} tone="violet" hint="On this page" />
      </div>

      {error && <Alert tone="error" className="mb-4" title="Could not load reviews">{error}</Alert>}

      <Card className="overflow-hidden">
        <div className="border-b border-navy-100 p-4">
          <Tabs tabs={TABS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} className="border-0 p-0" />
        </div>
        <DataTable
          rows={rows}
          columns={columns}
          loading={loading}
          empty={<EmptyState icon={Star} title="No reviews here" description="Reviews from customers and buyers will appear here for moderation." />}
        />
        {rows.length > 0 && <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />}
      </Card>

      <Alert tone="info" icon={ShieldCheck} className="mt-5" title="How ratings are calculated">
        Only approved reviews count towards a property's public rating. Publishing or rejecting a review recalculates the listing's rating instantly; the author is notified by email and in-app.
      </Alert>

      <Modal
        open={Boolean(moderating)}
        onClose={() => setModerating(null)}
        title={`${moderating?.status === 'approved' ? 'Reject' : 'Publish'} this review?`}
        description={moderating?.property?.title || 'Review moderation'}
        size="lg"
        footer={
          moderating?.status === 'approved' ? (
            <>
              <Button variant="outline" onClick={() => setModerating(null)}>Cancel</Button>
              <Button variant="danger" icon={XCircle} onClick={() => moderate('rejected')} loading={busy === 'rejected'}>Reject review</Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setModerating(null)}>Cancel</Button>
              <Button variant="danger-soft" icon={XCircle} onClick={() => moderate('rejected')} loading={busy === 'rejected'}>Reject</Button>
              <Button icon={CheckCircle2} onClick={() => moderate('approved')} loading={busy === 'approved'}>Publish review</Button>
            </>
          )
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-3">
            <div className="flex items-center gap-2">
              <StarRating value={moderating?.rating} showValue />
              <span className="text-sm font-bold text-navy-900">{moderating?.title}</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-navy-700">{moderating?.comment}</p>
            <p className="mt-2 text-[10px] text-navy-400">{moderating?.user?.name} · {formatDate(moderating?.createdAt)}</p>
          </div>
          <Textarea label="Moderation note (sent to the author)" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional for approval, required for rejection." />
        </div>
      </Modal>
    </div>
  );
}
