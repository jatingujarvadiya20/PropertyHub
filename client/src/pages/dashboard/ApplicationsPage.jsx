import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardCheck, Search, RefreshCw, CheckCircle2, XCircle, Eye, Clock, User, Briefcase,
  CalendarDays, Home, ArrowRight, FileSignature, Building2, Wallet,
} from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Input, Badge, Card, EmptyState, Pagination, Tabs, Avatar, Alert,
  StatCard, Textarea, InfoRow,
} from '../../components/ui/Primitives';
import { Modal, ConfirmDialog } from '../../components/ui/Modal';
import { formatINR, formatDate, timeAgo, getCover, titleCase } from '../../lib/utils';

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'submitted', label: 'New' },
  { value: 'under_review', label: 'Under review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'withdrawn', label: 'Withdrawn' },
];

export default function ApplicationsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isHost = ['owner', 'agent', 'superadmin'].includes(user?.role);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [review, setReview] = useState({ status: '', note: '' });
  const [busy, setBusy] = useState('');
  const [withdrawing, setWithdrawing] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 12 };
      if (status) params.status = status;
      const res = await api.get('/applications', { params });
      let data = res.data.data || [];
      if (search) {
        const rx = search.toLowerCase();
        data = data.filter((a) => a.applicant?.name?.toLowerCase().includes(rx) || a.property?.title?.toLowerCase().includes(rx) || a.applicationNumber?.toLowerCase().includes(rx));
      }
      setRows(data);
      setMeta(res.data.meta || { page: 1, pages: 1, total: data.length });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, status, search]);

  useEffect(() => { load(); }, [load]);

  const openDetail = async (a) => {
    setSelected(a);
    setDetail(null);
    setReview({ status: a.status === 'submitted' ? 'under_review' : a.status, note: a.reviewNote || '' });
    setDetailLoading(true);
    try {
      const res = await api.get(`/applications/${a._id}`);
      setDetail(res.data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const submitReview = async (nextStatus) => {
    if (!detail) return;
    if (nextStatus === 'rejected' && review.note.trim().length < 5) {
      toast.warning('Add a short note so the applicant knows what to fix');
      return;
    }
    setBusy(nextStatus);
    try {
      const res = await api.patch(`/applications/${detail._id}/review`, { status: nextStatus, note: review.note.trim() || undefined });
      toast.success(res.data.message);
      setSelected(null);
      setDetail(null);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const withdraw = async (a) => {
    setBusy(`withdraw-${a._id}`);
    try {
      const res = await api.post(`/applications/${a._id}/withdraw`);
      toast.success(res.data.message);
      setWithdrawing(null);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const counts = {
    total: meta.total,
    new: rows.filter((r) => r.status === 'submitted').length,
    approved: rows.filter((r) => r.status === 'approved').length,
  };

  return (
    <div>
      <PageHeader
        title={isHost ? 'Rental applications' : 'My applications'}
        description={isHost ? 'Review customer applications, request details and approve to generate a lease agreement.' : 'Track every rental application you have submitted and withdraw if your plans change.'}
        actions={<Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>}
      />

      {!isHost && (
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <StatCard label="Total applications" value={counts.total} icon={ClipboardCheck} />
          <StatCard label="Awaiting decision" value={rows.filter((r) => ['submitted', 'under_review'].includes(r.status)).length} icon={Clock} tone="amber" />
          <StatCard label="Approved" value={counts.approved} icon={CheckCircle2} tone="emerald" />
        </div>
      )}

      {error && <Alert tone="error" className="mb-4">{error}</Alert>}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs tabs={STATUS_TABS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} className="border-0 p-0" />
          <form onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); setPage(1); }} className="flex gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search applicant or property" className="h-9 w-full rounded-lg border border-navy-200 pl-8 pr-3 text-xs focus:border-brand-400 focus:outline-none sm:w-52" />
            </div>
            <Button type="submit" size="sm" variant="outline">Search</Button>
          </form>
        </div>

        {loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-24 rounded-xl" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title={status ? `No ${status.replace('_', ' ')} applications` : 'No applications yet'}
            description={isHost ? 'Applications from customers and buyers will appear here for review.' : 'Browse rental homes and submit your first application to get started.'}
            action={<Button to={isHost ? '/dashboard/properties' : '/properties?category=rent'} size="sm">{isHost ? 'View listings' : 'Find a rental'}</Button>}
          />
        ) : (
          <div className="divide-y divide-navy-100">
            {rows.map((a) => (
              <div key={a._id} className="flex flex-col gap-4 p-4 transition hover:bg-navy-50/40 lg:flex-row lg:items-center">
                <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl bg-navy-100 sm:h-20 sm:w-28">
                  {getCover(a.property) ? <img src={getCover(a.property)} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center"><Building2 className="h-5 w-5 text-navy-300" /></div>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[13px] font-bold text-navy-900">{a.property?.title || 'Property removed'}</p>
                    <Badge status={a.status} size="sm">{a.status?.replace('_', ' ')}</Badge>
                    <span className="font-mono text-[10px] text-navy-400">{a.applicationNumber}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-navy-500">
                    {isHost ? (
                      <span className="inline-flex items-center gap-1"><User className="h-3 w-3" />{a.applicant?.name} · {a.applicant?.email}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1"><Home className="h-3 w-3" />{a.property?.address?.city || '—'} · {formatINR(a.property?.rent)}/mo</span>
                    )}
                    <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" />Move-in {formatDate(a.moveInDate)}</span>
                    <span>{a.leaseTermMonths} months · {a.occupants} occupant(s)</span>
                    <span>Applied {timeAgo(a.createdAt)}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" icon={Eye} onClick={() => openDetail(a)}>View</Button>
                  {isHost && ['submitted', 'under_review'].includes(a.status) && (
                    <>
                      <Button size="sm" icon={CheckCircle2} onClick={() => openDetail(a)}>Review</Button>
                    </>
                  )}
                  {!isHost && !['approved', 'withdrawn', 'rejected'].includes(a.status) && (
                    <Button size="sm" variant="ghost" icon={XCircle} onClick={() => setWithdrawing(a)}>Withdraw</Button>
                  )}
                  {a.status === 'approved' && (
                    <Button size="sm" variant="outline" icon={FileSignature} to="/dashboard/agreements">Agreement</Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {rows.length > 0 && <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />}
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => { setSelected(null); setDetail(null); }}
        title="Application details"
        description={detail?.applicationNumber || selected?.applicationNumber}
        size="lg"
        footer={
          isHost && detail && ['submitted', 'under_review'].includes(detail.status) ? (
            <>
              <Button variant="outline" onClick={() => submitReview('under_review')} loading={busy === 'under_review'}>Mark under review</Button>
              <Button variant="danger" onClick={() => submitReview('rejected')} loading={busy === 'rejected'} icon={XCircle}>Reject</Button>
              <Button onClick={() => submitReview('approved')} loading={busy === 'approved'} icon={CheckCircle2}>Approve & create agreement</Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => { setSelected(null); setDetail(null); }}>Close</Button>
          )
        }
      >
        {detailLoading ? (
          <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-12 rounded-lg" />)}</div>
        ) : detail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge status={detail.status} dot>{detail.status?.replace('_', ' ')}</Badge>
              <Badge tone="slate" size="sm">{formatDate(detail.createdAt)}</Badge>
              {detail.agreement && <Badge tone="emerald" size="sm">Agreement created</Badge>}
            </div>
            <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-3">
              <p className="text-sm font-bold text-navy-900">{detail.property?.title}</p>
              <p className="text-[11px] text-navy-500">{[detail.property?.address?.line1, detail.property?.address?.city].filter(Boolean).join(', ')}</p>
              <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-navy-600">
                <span className="font-bold">{formatINR(detail.property?.rent)}/mo</span>
                <span>Deposit {formatINR(detail.property?.deposit)}</span>
                <span>{detail.property?.bedrooms} BHK · {detail.property?.area} sqft</span>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-navy-100 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-navy-400"><User className="h-3.5 w-3.5" />Applicant</p>
                <div className="mt-2 flex items-center gap-2">
                  <Avatar user={detail.applicant} size="sm" />
                  <div>
                    <p className="text-xs font-semibold text-navy-900">{detail.applicant?.name}</p>
                    <p className="text-[10px] text-navy-500">{detail.applicant?.email}</p>
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-navy-100 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-navy-400"><CalendarDays className="h-3.5 w-3.5" />Tenancy</p>
                <div className="mt-2 space-y-1 text-[11px] text-navy-600">
                  <p>Move-in: <span className="font-semibold text-navy-900">{formatDate(detail.moveInDate)}</span></p>
                  <p>Term: <span className="font-semibold text-navy-900">{detail.leaseTermMonths} months</span></p>
                  <p>Occupants: <span className="font-semibold text-navy-900">{detail.occupants}</span></p>
                </div>
              </div>
            </div>
            {detail.employment && (detail.employment.employer || detail.employment.jobTitle || detail.employment.monthlyIncome) && (
              <div className="rounded-xl border border-navy-100 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-navy-400"><Briefcase className="h-3.5 w-3.5" />Employment</p>
                <div className="mt-2 grid gap-1 text-[11px] text-navy-600 sm:grid-cols-3">
                  <p>Employer: <span className="font-semibold text-navy-900">{detail.employment.employer || '—'}</span></p>
                  <p>Role: <span className="font-semibold text-navy-900">{detail.employment.jobTitle || '—'}</span></p>
                  <p>Income: <span className="font-semibold text-navy-900">{detail.employment.monthlyIncome ? formatINR(detail.employment.monthlyIncome) : '—'}</span></p>
                </div>
              </div>
            )}
            {detail.message && (
              <div className="rounded-xl border border-navy-100 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-navy-400">Applicant message</p>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-navy-700">{detail.message}</p>
              </div>
            )}
            {detail.reviewNote && (
              <Alert tone={detail.status === 'rejected' ? 'error' : 'info'} title="Review note">{detail.reviewNote}</Alert>
            )}
            {isHost && ['submitted', 'under_review'].includes(detail.status) && (
              <Textarea
                label="Note to applicant (required for rejection)"
                rows={3}
                value={review.note}
                onChange={(e) => setReview((r) => ({ ...r, note: e.target.value }))}
                placeholder="e.g. Your documents are complete. We will schedule a call to confirm the move-in date."
              />
            )}
            {detail.status === 'approved' && (
              <Alert tone="success" icon={FileSignature} title="Agreement generated">
                A rental agreement has been created. Both parties must e-sign before the lease becomes active.
                <div className="mt-2"><Button to="/dashboard/agreements" size="sm" variant="outline" iconRight={ArrowRight}>Open agreements</Button></div>
              </Alert>
            )}
          </div>
        ) : (
          <Alert tone="error">Could not load this application.</Alert>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(withdrawing)}
        onClose={() => setWithdrawing(null)}
        onConfirm={() => withdraw(withdrawing)}
        loading={busy === `withdraw-${withdrawing?._id}`}
        title="Withdraw this application?"
        confirmLabel="Withdraw application"
        description={`Your application for “${withdrawing?.property?.title}” will be withdrawn. You can apply again later if the property is still available.`}
      />
    </div>
  );
}
