import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { cn, formatINR, formatNumber } from '../../lib/utils';

const COLORS = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ef4444', '#64748b'];

const tooltipStyle = {
  contentStyle: {
    borderRadius: 12,
    border: '1px solid #e6eaf4',
    boxShadow: '0 12px 32px -16px rgba(10,18,36,0.25)',
    fontSize: 12,
    padding: '8px 12px',
  },
};

function ChartFrame({ height = 260, className, children }) {
  return (
    <div className={cn('h-52 w-full sm:h-[var(--chart-height)]', className)} style={{ '--chart-height': `${height}px` }}>
      {children}
    </div>
  );
}

function ChartTooltip({ active, payload, label, money }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-navy-100 bg-white px-3 py-2 text-xs shadow-card">
      {label && <p className="mb-1 font-bold text-navy-800">{label}</p>}
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-navy-600">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.fill }} />
          <span className="capitalize">{p.name}</span>
          <span className="ml-auto font-bold text-navy-900">{money ? formatINR(p.value) : formatNumber(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

export function RevenueAreaChart({ data, dataKey = 'value', xKey = 'month', money = true, height = 260, color = '#2563eb' }) {
  return (
    <ChartFrame height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id={`grad-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.25} />
              <stop offset="95%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="4 4" stroke="#eef2f9" vertical={false} />
          <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#6379a5' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: '#6379a5' }} axisLine={false} tickLine={false} tickFormatter={(v) => (money ? formatINR(v, { compact: true }) : formatNumber(v))} />
          <Tooltip content={<ChartTooltip money={money} />} />
          <Area type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2.5} fill={`url(#grad-${dataKey})`} name="Total" />
        </AreaChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

export function SimpleBarChart({ data, dataKey = 'value', xKey = 'name', height = 260, color = '#2563eb', money = false, horizontal = false, yAxisWidth = 72 }) {
  return (
    <ChartFrame height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 8, left: horizontal ? 10 : -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 4" stroke="#eef2f9" vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <XAxis type="number" tick={{ fontSize: 11, fill: '#6379a5' }} axisLine={false} tickLine={false} tickFormatter={(v) => (money ? formatINR(v, { compact: true }) : v)} />
              <YAxis
                type="category"
                dataKey={xKey}
                width={yAxisWidth}
                tick={{ fontSize: 10, fill: '#41577f' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => (String(v).length > 10 ? `${String(v).slice(0, 9)}…` : v)}
              />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#6379a5' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#6379a5' }} axisLine={false} tickLine={false} tickFormatter={(v) => (money ? formatINR(v, { compact: true }) : v)} />
            </>
          )}
          <Tooltip content={<ChartTooltip money={money} />} cursor={{ fill: 'rgba(37,99,235,0.04)' }} />
          <Bar dataKey={dataKey} fill={color} radius={horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]} name="Value" maxBarSize={44} />
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

export function MultiLineChart({ data, series = [], xKey = 'month', height = 260, money = false }) {
  return (
    <ChartFrame height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 4" stroke="#eef2f9" vertical={false} />
          <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#6379a5' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: '#6379a5' }} axisLine={false} tickLine={false} tickFormatter={(v) => (money ? formatINR(v, { compact: true }) : v)} />
          <Tooltip content={<ChartTooltip money={money} />} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
          {series.map((s, i) => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color || COLORS[i % COLORS.length]} strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

export function DonutChart({ data, height = 250, innerRadius = 58, outerRadius = 86, money = false, centerLabel, centerValue }) {
  return (
    <div className="relative">
      <ChartFrame height={height}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={innerRadius} outerRadius={outerRadius} paddingAngle={3} strokeWidth={0}>
              {data.map((entry, i) => (
                <Cell key={entry.name} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip money={money} />} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      </ChartFrame>
      {(centerLabel || centerValue) && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-10">
          <p className="font-display text-xl font-extrabold text-navy-900">{centerValue}</p>
          <p className="text-[10px] font-medium uppercase tracking-wider text-navy-400">{centerLabel}</p>
        </div>
      )}
    </div>
  );
}

export { COLORS };
