import { useCallback, useEffect, useState } from 'react';
import {
  ListChecks, RefreshCw, Search, ShieldCheck, Activity, CheckCircle2, XCircle,
  Clock, Globe2, Filter,
} from 'lucide-react';
import api from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Input, Select, Badge, Card, EmptyState, Pagination, Alert,
  StatCard, Avatar,
} from '../../components/ui/Primitives';
import { DataTable } from '../../components/ui/DataTable';
import { formatDateTime, timeAgo, titleCase, toDateInput } from '../../lib/utils';

const ENTITIES = ['User', 'Property', 'Rental', 'RentalAgreement', 'Payment', 'MaintenanceRequest', 'SystemSetting', 'Review', 'Inquiry'];
const STATUSES = ['success', 'failed', 'warning'];

export default function AuditLogsPage() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ action: '', entity: '', status: '', from: '', to: '' });
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 25 };
      Object.entries(filters).forEach(([key, value]) => { if (value) params[key] = value; });
      if (action) params.action = action;
      const res = await api.get('/admin/audit-logs', { params });
      setRows(res.data.data || []);
      setMeta(res.data.meta || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters, action, page]);

  useEffect(() => { load(); }, [load]);

  const setFilter = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const clear = () => {
    setFilters({ action: '', entity: '', status: '', from: '', to: '' });
    setAction('');
    setPage(1);
  };

  const successCount = rows.filter((r) => r.status !== 'failed').length;

  const columns = [
    {
      key: 'action',
      header: 'Action',
      render: (l) => (
        <div>
          <p className="font-mono text-[11px] font-bold text-navy-900">{l.action}</p>
          {l.description && <p className="mt-0.5 line-clamp-1 text-[10px] text-navy-500">{l.description}</p>}
        </div>
      ),
    },
    {
      key: 'entity',
      header: 'Entity',
      render: (l) => (
        <div>
          <Badge tone="slate" size="sm">{l.entity || '—'}</Badge>
          {l.entityId && <p className="mt-0.5 font-mono text-[9px] text-navy-400">{String(l.entityId).slice(-8)}</p>}
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (l) => (
        <div className="flex items-center gap-2">
          {l.actor ? <Avatar user={l.actor} size="sm" /> : <span className="grid h-9 w-9 place-items-center rounded-full bg-navy-100 text-navy-500"><ShieldCheck className="h-4 w-4" /></span>}
          <div>
            <p className="text-xs font-semibold text-navy-800">{l.actor?.name || 'System'}</p>
            <p className="text-[10px] text-navy-400">{l.actorRole || l.actor?.role || 'system'}</p>
          </div>
        </div>
      ),
    },
    { key: 'status', header: 'Result', render: (l) => <Badge tone={l.status === 'failed' ? 'rose' : l.status === 'warning' ? 'amber' : 'emerald'} size="sm" dot>{l.status || 'success'}</Badge> },
    {
      key: 'ip',
      header: 'Source',
      render: (l) => (
        <div className="text-[11px] text-navy-500">
          <p className="inline-flex items-center gap-1"><Globe2 className="h-3 w-3" />{l.ip || '—'}</p>
        </div>
      ),
    },
    { key: 'time', header: 'When', render: (l) => <span className="text-xs text-navy-500" title={formatDateTime(l.createdAt)}>{timeAgo(l.createdAt)}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Audit logs"
        description="An immutable trail of administrative and high-impact actions across the platform."
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>
            <Button variant="ghost" size="sm" onClick={clear}>Clear filters</Button>
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard label="Events on this page" value={rows.length} icon={ListChecks} tone="brand" />
        <StatCard label="Successful" value={successCount} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Failed" value={rows.length - successCount} icon={XCircle} tone="rose" />
      </div>

      {error && <Alert tone="error" className="mb-4" title="Could not load audit logs">{error}</Alert>}

      <Card className="mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <form onSubmit={(e) => { e.preventDefault(); setFilter('action', action); }} className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-navy-400" />
            <input value={action} onChange={(e) => setAction(e.target.value)} placeholder="Action (e.g. payment)" className="h-9 w-full rounded-lg border border-navy-200 pl-8 pr-3 text-xs focus:border-brand-400 focus:outline-none" />
          </form>
          <Select placeholder="All entities" options={ENTITIES.map((e) => ({ value: e, label: e }))} value={filters.entity} onChange={(e) => setFilter('entity', e.target.value)} />
          <Select placeholder="All results" options={STATUSES.map((s) => ({ value: s, label: titleCase(s) }))} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} />
          <Input type="date" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} aria-label="From date" />
          <Input type="date" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} aria-label="To date" />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <DataTable
          rows={rows}
          columns={columns}
          loading={loading}
          empty={<EmptyState icon={Activity} title="No audit events found" description="Try widening your filters. High-impact actions are recorded automatically." action={<Button size="sm" variant="outline" onClick={clear}>Clear filters</Button>} />}
        />
        {rows.length > 0 && <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />}
      </Card>

      <Alert tone="info" icon={Filter} className="mt-5" title="Compliance note">
        Audit entries include the actor, their role, source IP and outcome. They are retained even when a user account is deactivated.
      </Alert>
    </div>
  );
}
