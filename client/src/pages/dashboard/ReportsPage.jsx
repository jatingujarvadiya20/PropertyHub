import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3, RefreshCw, Download, FileSpreadsheet, FileText, CalendarDays,
  TrendingUp, Wallet, Building2, Users, HandCoins, Info, Filter, Table2,
  PieChart,
} from 'lucide-react';
import api, { downloadFile, getErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Input, Select, Badge, Card, CardHeader, EmptyState,
  Tabs, Alert, StatCard,
} from '../../components/ui/Primitives';
import { SimpleBarChart } from '../../components/ui/Charts';
import { DataTable } from '../../components/ui/DataTable';
import { formatDate, titleCase } from '../../lib/utils';

const REPORTS = [
  { value: 'income', label: 'Income', icon: Wallet, description: 'Collections, fees and receipts' },
  { value: 'occupancy', label: 'Occupancy', icon: Building2, description: 'Portfolio availability and customers' },
  { value: 'customer-payments', label: 'Customer payments', icon: Users, description: 'Rent, dues and lease status' },
  { value: 'agent-performance', label: 'Agent performance', icon: TrendingUp, description: 'Leads, visits and conversions', roles: ['superadmin', 'owner'] },
  { value: 'brokerage', label: 'Brokerage payouts', icon: HandCoins, description: 'Brokerage paid to agents on activated leases', roles: ['superadmin'] },
  { value: 'property-performance', label: 'Property performance', icon: PieChart, description: 'Views, leads, leases and ratings' },
];

const monthStart = () => {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
};

export default function ReportsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const allowed = useMemo(() => REPORTS.filter((r) => !r.roles || r.roles.includes(user?.role)), [user?.role]);
  const [type, setType] = useState(allowed[0]?.value || 'income');
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [chartKey, setChartKey] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/reports/${type}`, { params: { from, to } });
      const data = res.data.data || {};
      setReport(data);
      const numeric = (data.columns || []).find((c) => {
        const first = (data.rows || []).find((r) => r[c.key] !== null && r[c.key] !== undefined && r[c.key] !== '');
        return first && !Number.isNaN(Number(String(first[c.key]).replace(/[₹,\s]/g, '')));
      });
      setChartKey(numeric?.key || '');
    } catch (err) {
      setError(getErrorMessage(err));
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [type, from, to]);

  useEffect(() => { load(); }, [load]);

  const download = async (format) => {
    setBusy(format);
    try {
      await downloadFile(`/reports/${type}?format=${format}&from=${from}&to=${to}`, `propertyhub-${type}.${format}`);
      toast.success(`${format.toUpperCase()} report downloaded`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const chartData = useMemo(() => {
    if (!chartKey || !report?.rows?.length) return [];
    return report.rows.slice(0, 12).map((r, i) => {
      const labelKey = (report.columns || []).find((c) => c.key !== chartKey && typeof r[c.key] === 'string')?.key;
      return {
        name: String(r[labelKey] || r.date || r.period || `#${i + 1}`).slice(0, 18),
        value: Number(String(r[chartKey]).replace(/[₹,\s%]/g, '')) || 0,
      };
    }).filter((d) => d.value > 0);
  }, [chartKey, report]);

  const active = allowed.find((r) => r.value === type);

  return (
    <div>
      <PageHeader
        title="Reports & exports"
        description="Generate live reports from your MongoDB data and export them as CSV or a print-ready PDF."
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>
            <Button variant="outline" size="sm" icon={FileSpreadsheet} onClick={() => download('csv')} loading={busy === 'csv'}>Export CSV</Button>
            <Button size="sm" icon={FileText} onClick={() => download('pdf')} loading={busy === 'pdf'}>Export PDF</Button>
          </>
        }
      />

      <Card className="mb-5 p-4">
        <Tabs
          tabs={allowed.map((r) => ({ value: r.value, label: r.label, icon: r.icon }))}
          value={type}
          onChange={(v) => setType(v)}
          className="border-0 p-0"
        />
        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-navy-100 pt-4">
          <div>
            <p className="label-base">Report</p>
            <p className="text-sm font-bold text-navy-900">{active?.label || titleCase(type)}</p>
            <p className="text-xs text-navy-500">{active?.description}</p>
          </div>
          <div className="ml-auto flex flex-wrap items-end gap-2">
            <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} containerClassName="w-full sm:w-36" className="h-9 text-xs" />
            <Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} containerClassName="w-full sm:w-36" className="h-9 text-xs" />
            <Button size="sm" variant="secondary" icon={Filter} onClick={load} loading={loading}>Generate</Button>
          </div>
        </div>
      </Card>

      {error && <Alert tone="error" className="mb-4" title="Report could not be generated">{error}</Alert>}

      {loading ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}</div>
          <div className="skeleton h-72 rounded-2xl" />
        </div>
      ) : report ? (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(report.summary || []).map((s) => (
              <StatCard key={s.label} label={s.label} value={s.value} icon={BarChart3} tone="brand" />
            ))}
          </div>

          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-navy-900">{report.title}</h2>
              <p className="text-xs text-navy-500">{report.subtitle}</p>
            </div>
            <Badge tone="emerald" size="sm" dot>live data</Badge>
          </div>

          {chartData.length > 0 && (
            <Card className="mb-5 p-4">
              <CardHeader title={`${titleCase(chartKey)} overview`} subtitle={`Top ${chartData.length} rows in this report`} icon={BarChart3} className="-mx-4 -mt-4 mb-4" />
              <SimpleBarChart data={chartData} dataKey="value" xKey="name" money={/amount|rent|fee|commission|income/i.test(chartKey)} height={260} />
            </Card>
          )}

          <Card className="overflow-hidden">
            <DataTable
              columns={(report.columns || []).map((c) => ({
                key: c.key,
                header: c.label,
                align: c.align || (/amount|rent|fee|commission|income|views|leads|properties/i.test(c.key) ? 'right' : undefined),
                render: (row) => {
                  const value = row[c.key];
                  if (value === null || value === undefined || value === '') return '—';
                  if (/^(₹[\d,]+|\d+(\.\d+)?)$/.test(String(value)) && /amount|rent|fee|commission|income/i.test(c.key)) {
                    return <span className="font-semibold text-navy-900">{String(value).startsWith('₹') ? value : `₹${Number(value).toLocaleString('en-IN')}`}</span>;
                  }
                  if (c.key === 'status') return <Badge status={value} dot />;
                  if (c.key === 'date') return formatDate(value);
                  return String(value);
                },
              }))}
              rows={report.rows || []}
              empty={<EmptyState icon={Table2} title="No rows for this period" description="Try widening the date range or choose a different report." action={<Button size="sm" variant="outline" onClick={() => { setFrom(monthStart()); setTo(new Date().toISOString().slice(0, 10)); }}>Reset dates</Button>} />}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-navy-100 px-4 py-3 text-xs text-navy-500">
              <span>{(report.rows || []).length} row(s) · Source: MongoDB</span>
              <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> {formatDate(from)} — {formatDate(to)}</span>
            </div>
          </Card>

          <Alert tone="info" icon={Info} className="mt-5" title="About these figures">
            Reports are generated on request from live records. Paid payments, active leases and approved listings feed the numbers; exports include exactly the rows shown here.
          </Alert>
        </>
      ) : (
        <EmptyState icon={BarChart3} title="Nothing to show" description="Choose a report and date range, then click Generate." />
      )}
    </div>
  );
}
