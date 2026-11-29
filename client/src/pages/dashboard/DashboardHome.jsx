import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2, Users, Wallet, Wrench, ClipboardCheck, TrendingUp, Home, CalendarDays, Star,
  ArrowRight, ArrowUpRight, ShieldCheck, AlertTriangle, CheckCircle2, FileText, MessageSquare,
  ScrollText, Sparkles, Clock, Percent, Banknote, ListChecks, Heart, Activity,
} from 'lucide-react';
import api from '../../lib/api';
import { connectSocket, getSocket } from '../../lib/socket';
import { useAuth } from '../../context/AuthContext';
import {
  PageHeader, StatCard, Card, CardHeader, Badge, Button, Alert, EmptyState, Progress,
  LoadingScreen, Avatar, SectionTitle, InfoRow,
} from '../../components/ui/Primitives';
import { DataTable } from '../../components/ui/DataTable';
import { RevenueAreaChart, DonutChart, SimpleBarChart } from '../../components/ui/Charts';
import { formatINR, formatDate, formatDateTime, timeAgo, titleCase, daysUntil, getCover, statusTone } from '../../lib/utils';
import { ROLE_LABELS } from '../../lib/constants';

function QuickActions({ role }) {
  const actions = {
    superadmin: [
      { to: '/dashboard/approvals', label: 'Review approvals', icon: ClipboardCheck },
      { to: '/dashboard/users', label: 'Manage users', icon: Users },
      { to: '/dashboard/reports', label: 'Open reports', icon: TrendingUp },
    ],
    owner: [
      { to: '/dashboard/properties/new', label: 'Add a property', icon: Building2 },
      { to: '/dashboard/applications', label: 'Review applications', icon: ClipboardCheck },
      { to: '/dashboard/payments', label: 'Collect rent', icon: Wallet },
    ],
    agent: [
      { to: '/dashboard/properties/new', label: 'Create listing', icon: Building2 },
      { to: '/dashboard/inquiries', label: 'Work leads', icon: MessageSquare },
      { to: '/dashboard/appointments', label: 'Visit calendar', icon: CalendarDays },
    ],
    customer: [
      { to: '/dashboard/payments', label: 'Pay rent', icon: Wallet },
      { to: '/dashboard/maintenance', label: 'Raise a request', icon: Wrench },
      { to: '/dashboard/agreements', label: 'View agreement', icon: FileText },
      { to: '/properties', label: 'Browse homes', icon: Building2 },
    ],
    staff: [
      { to: '/dashboard/maintenance', label: 'My work orders', icon: Wrench },
      { to: '/dashboard/maintenance?status=completed', label: 'Completed jobs', icon: ListChecks },
      { to: '/dashboard/profile', label: 'My profile', icon: Users },
    ],
  };
  const list = actions[role] || actions.customer;
  return (
    <Card className="p-4">
      <p className="text-[11px] font-bold uppercase tracking-wide text-navy-400">Quick actions</p>
      <div className="mt-2 grid gap-1.5">
        {list.map((a) => (
          <Link key={a.label} to={a.to} className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-[13px] font-semibold text-navy-700 transition hover:bg-brand-50 hover:text-brand-700">
            <a.icon className="h-4 w-4 text-brand-600" /> {a.label}
            <ArrowRight className="ml-auto h-3.5 w-3.5 text-navy-300" />
          </Link>
        ))}
      </div>
    </Card>
  );
}

function PaymentTable({ rows }) {
  return (
    <DataTable
      rows={rows || []}
      columns={[
        { key: 'receiptNumber', header: 'Receipt', render: (r) => <span className="font-mono text-[11px] font-semibold text-navy-800">{r.receiptNumber}</span> },
        { key: 'payer', header: 'Payer', render: (r) => r.user?.name || '—' },
        { key: 'property', header: 'Property', render: (r) => <span className="line-clamp-1">{r.property?.title || '—'}</span> },
        { key: 'type', header: 'Type', render: (r) => <Badge tone="slate" size="sm">{titleCase(r.type)}</Badge> },
        { key: 'amount', header: 'Amount', align: 'right', render: (r) => <span className="font-bold text-navy-900">{formatINR(r.amount)}</span> },
        { key: 'paidAt', header: 'Date', render: (r) => <span className="text-xs text-navy-500">{formatDate(r.paidAt || r.createdAt)}</span> },
      ]}
      empty={<EmptyState icon={Wallet} title="No payments yet" description="Payments will appear here as soon as rent is collected." />}
    />
  );
}

function AdminDashboard({ data }) {
  const { cards, charts, recent, alerts } = data;
  return (
    <>
      {alerts?.length > 0 && (
        <div className="mb-5 grid gap-2">
          {alerts.map((a) => (
            <Link key={a.text} to={a.link} className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900 transition hover:border-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" /> {a.text}
              <ArrowRight className="ml-auto h-3.5 w-3.5" />
            </Link>
          ))}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total users" value={Number(cards.totalUsers).toLocaleString('en-IN')} icon={Users} hint={`${cards.owners} owners · ${cards.agents} agents · ${cards.customers} customers`} to="/dashboard/users" />
        <StatCard label="Properties" value={Number(cards.totalProperties).toLocaleString('en-IN')} icon={Building2} hint={`${cards.approvedProperties} approved`} tone="violet" to="/dashboard/properties" />
        <StatCard label="Active leases" value={cards.activeRentals} icon={ScrollText} hint={`${cards.totalRentals} total leases`} tone="emerald" to="/dashboard/rentals" />
        <StatCard label="Payments collected" value={formatINR(cards.revenue, { compact: true })} icon={Wallet} hint={`${formatINR(cards.payouts, { compact: true })} paid out · no deductions`} tone="amber" to="/dashboard/reports" />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pending approvals" value={cards.pendingUsers + cards.pendingProperties} icon={ClipboardCheck} hint={`${cards.pendingProperties} listings · ${cards.pendingUsers} accounts`} tone="rose" to="/dashboard/approvals" />
        <StatCard label="Open maintenance" value={cards.openMaintenance} icon={Wrench} hint="Pending, assigned or in progress" tone="cyan" to="/dashboard/maintenance" />
        <StatCard label="Occupancy" value={`${cards.occupancyRate}%`} icon={Percent} hint="Active leases over approved listings" tone="emerald" />
        <StatCard label="Reviews to moderate" value={cards.pendingReviews} icon={Star} hint="Awaiting admin review" tone="amber" to="/dashboard/reviews" />
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="Revenue collected" subtitle="Paid rent and deposits over the last 12 months" icon={TrendingUp} action={<Badge tone="emerald">Paid only</Badge>} />
          <div className="px-3 py-4"><RevenueAreaChart data={charts.revenue} /></div>
        </Card>
        <Card>
          <CardHeader title="Users by role" subtitle="Platform composition" icon={Users} />
          <div className="p-3"><DonutChart data={charts.usersByRole.map((r) => ({ name: titleCase(r.name), value: r.value }))} centerLabel="Users" centerValue={cards.totalUsers} /></div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Listings by status" subtitle="Moderation pipeline" icon={Building2} />
          <div className="p-3"><DonutChart data={charts.propertiesByStatus.map((r) => ({ name: titleCase(r.name), value: r.value }))} height={230} /></div>
        </Card>
        <Card>
          <CardHeader title="Top cities" subtitle="Approved listings by city" icon={Activity} />
          <div className="p-3"><SimpleBarChart data={charts.propertiesByCity.map((r) => ({ name: r.name, value: r.value }))} horizontal height={230} /></div>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader title="Recent payments" subtitle="Latest settled transactions" icon={Wallet} action={<Button to="/dashboard/payments" size="xs" variant="ghost" iconRight={ArrowRight}>All</Button>} />
          <PaymentTable rows={recent.payments} />
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Newest users" subtitle="Latest sign-ups" icon={Users} action={<Button to="/dashboard/users" size="xs" variant="ghost">Manage</Button>} />
            <div className="divide-y divide-navy-50">
              {(recent.users || []).map((u) => (
                <div key={u._id} className="flex items-center gap-2.5 px-4 py-2.5">
                  <Avatar user={u} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-navy-900">{u.name}</p>
                    <p className="truncate text-[10px] text-navy-400">{u.email}</p>
                  </div>
                  <Badge status={u.approvalStatus} size="sm">{u.approvalStatus?.replace('_', ' ')}</Badge>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <CardHeader title="Audit trail" subtitle="Recent admin activity" icon={ShieldCheck} action={<Button to="/dashboard/audit-logs" size="xs" variant="ghost">Open</Button>} />
            <div className="divide-y divide-navy-50">
              {(recent.audit || []).slice(0, 5).map((l) => (
                <div key={l._id} className="px-4 py-2.5">
                  <p className="text-[11px] font-semibold text-navy-800">{l.action}</p>
                  <p className="text-[10px] text-navy-400">{l.actor?.name || 'System'} · {timeAgo(l.createdAt)}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function OwnerDashboard({ data }) {
  const { cards, charts, recent } = data;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Monthly rent roll" value={formatINR(cards.monthlyRentRoll, { compact: true })} icon={Banknote} hint={`${cards.activeRentals} active lease${cards.activeRentals === 1 ? '' : 's'}`} tone="emerald" to="/dashboard/rentals" />
        <StatCard label="Collected this month" value={formatINR(cards.incomeMonth, { compact: true })} icon={Wallet} hint={`${formatINR(cards.incomeYear, { compact: true })} this year`} to="/dashboard/payments" />
        <StatCard label="Outstanding dues" value={formatINR(cards.outstanding, { compact: true })} icon={AlertTriangle} hint={cards.outstanding ? 'Follow up with customers' : 'All rent up to date'} tone={cards.outstanding ? 'rose' : 'emerald'} />
        <StatCard label="Occupancy" value={`${cards.occupancyRate}%`} icon={Home} hint={`${cards.occupied} occupied · ${cards.vacant} vacant`} tone="violet" to="/dashboard/properties" />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="My properties" value={cards.totalProperties} icon={Building2} hint="Across your portfolio" to="/dashboard/properties" />
        <StatCard label="Applications" value={cards.pendingApplications} icon={ClipboardCheck} hint="Awaiting your review" tone="amber" to="/dashboard/applications" />
        <StatCard label="Open maintenance" value={cards.openMaintenance} icon={Wrench} hint="Needs attention" tone="cyan" to="/dashboard/maintenance" />
        <StatCard label="New leads" value={cards.pendingInquiries} icon={MessageSquare} hint={`${cards.upcomingAppointments} upcoming visits`} tone="rose" to="/dashboard/inquiries" />
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="Rental income" subtitle="Collected over the last 6 months" icon={TrendingUp} action={<Button to="/dashboard/reports" size="xs" variant="ghost" iconRight={ArrowRight}>Reports</Button>} />
          <div className="px-3 py-4"><RevenueAreaChart data={charts.income} color="#059669" /></div>
        </Card>
        <Card>
          <CardHeader title="Portfolio status" subtitle="Occupied vs vacant" icon={Building2} />
          <div className="p-3"><DonutChart data={charts.portfolio} centerLabel="Properties" centerValue={cards.totalProperties} /></div>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-[1.25fr_1fr]">
        <Card>
          <CardHeader title="Active customers" subtitle="Current leases in your portfolio" icon={ScrollText} action={<Button to="/dashboard/rentals" size="xs" variant="ghost">Manage</Button>} />
          {recent.rentals?.length ? (
            <div className="divide-y divide-navy-50">
              {recent.rentals.map((r) => (
                <Link key={r._id} to={`/dashboard/rentals/${r._id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-navy-50/50">
                  <Avatar user={r.tenant} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-navy-900">{r.tenant?.name}</p>
                    <p className="truncate text-[10px] text-navy-500">{r.property?.title}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold text-navy-900">{formatINR(r.rentAmount)}</p>
                    <p className={`text-[10px] font-semibold ${r.outstanding ? 'text-rose-600' : 'text-emerald-600'}`}>{r.outstanding ? `${formatINR(r.outstanding)} due` : 'Paid up'}</p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState icon={Home} title="No active leases" description="Approve a rental application to activate your first lease." action={<Button to="/dashboard/applications" size="sm">Review applications</Button>} />
          )}
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Expiring soon" subtitle="Leases ending within 60 days" icon={Clock} />
            {recent.expiring?.length ? (
              <div className="divide-y divide-navy-50">
                {recent.expiring.map((r) => (
                  <div key={r._id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-navy-900">{r.tenant?.name}</p>
                      <p className="truncate text-[10px] text-navy-500">{r.property?.title}</p>
                    </div>
                    <Badge tone="amber" size="sm">{daysUntil(r.endDate)}d left</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="px-4 py-6 text-center text-xs text-navy-400">No leases expiring in the next 60 days.</p>
            )}
          </Card>
          <QuickActions role="owner" />
        </div>
      </div>

      <div className="mt-6">
        <Card>
          <CardHeader title="Recent payments" subtitle="Latest rent collected" icon={Wallet} action={<Button to="/dashboard/payments" size="xs" variant="ghost" iconRight={ArrowRight}>View all</Button>} />
          <PaymentTable rows={recent.payments} />
        </Card>
      </div>
    </>
  );
}

function AgentDashboard({ data }) {
  const { cards, charts, recent } = data;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Assigned listings" value={cards.assignedProperties} icon={Building2} hint="Properties you manage" to="/dashboard/properties" />
        <StatCard label="Total leads" value={cards.totalLeads} icon={MessageSquare} hint={`${cards.newLeads} new · ${cards.qualifiedLeads} qualified`} tone="violet" to="/dashboard/inquiries" />
        <StatCard label="Conversion rate" value={`${cards.conversionRate}%`} icon={Percent} hint={`${cards.conversions} converted leads`} tone="emerald" />
        <StatCard label="Agreed brokerage" value={formatINR(cards.agreedBrokerage, { compact: true })} icon={Wallet} hint="Separately agreed · no platform cut" tone="amber" to="/dashboard/payments" />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Upcoming visits" value={cards.appointments} icon={CalendarDays} hint="Pending or confirmed" tone="cyan" to="/dashboard/appointments" />
        <StatCard label="Applications" value={cards.applications} icon={ClipboardCheck} hint="Awaiting review" to="/dashboard/applications" />
        <StatCard label="Qualified leads" value={cards.qualifiedLeads} icon={CheckCircle2} hint="Ready to convert" tone="emerald" to="/dashboard/inquiries?status=qualified" />
        <StatCard label="New leads" value={cards.newLeads} icon={Sparkles} hint="Untouched enquiries" tone="rose" to="/dashboard/inquiries?status=new" />
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="Lead flow" subtitle="Leads assigned to you over the last 6 months" icon={TrendingUp} />
          <div className="px-3 py-4"><RevenueAreaChart data={charts.leads} money={false} color="#8b5cf6" /></div>
        </Card>
        <Card>
          <CardHeader title="Pipeline" subtitle="Where your leads stand" icon={Activity} />
          <div className="space-y-3 p-4">
            {[
              { label: 'New', value: cards.newLeads, tone: 'brand' },
              { label: 'Qualified', value: cards.qualifiedLeads, tone: 'emerald' },
              { label: 'Converted', value: cards.conversions, tone: 'violet' },
            ].map((p) => (
              <Progress key={p.label} label={p.label} value={cards.totalLeads ? (p.value / cards.totalLeads) * 100 : 0} tone={p.tone} />
            ))}
            <div className="rounded-xl bg-navy-50 p-3 text-[11px] text-navy-600">
              <p className="font-semibold text-navy-800">{cards.totalLeads} total leads</p>
              <p className="mt-0.5">Respond quickly to keep your conversion rate high.</p>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Latest leads" subtitle="Most recent enquiries" icon={MessageSquare} action={<Button to="/dashboard/inquiries" size="xs" variant="ghost">All leads</Button>} />
          {recent.leads?.length ? (
            <div className="divide-y divide-navy-50">
              {recent.leads.map((l) => (
                <Link key={l._id} to="/dashboard/inquiries" className="flex items-center gap-3 px-4 py-3 hover:bg-navy-50/50">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{l.name?.slice(0, 2).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-navy-900">{l.name}</p>
                    <p className="truncate text-[10px] text-navy-500">{l.property?.title || l.subject}</p>
                  </div>
                  <Badge status={l.status} size="sm">{l.status}</Badge>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState icon={MessageSquare} title="No leads yet" description="New enquiries on your listings will appear here." />
          )}
        </Card>
        <Card>
          <CardHeader title="Upcoming visits" subtitle="Your next property showings" icon={CalendarDays} action={<Button to="/dashboard/appointments" size="xs" variant="ghost">Calendar</Button>} />
          {recent.appointments?.length ? (
            <div className="divide-y divide-navy-50">
              {recent.appointments.map((a) => (
                <div key={a._id} className="flex items-center gap-3 px-4 py-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-violet-50 text-violet-600"><CalendarDays className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-navy-900">{a.user?.name} · {a.property?.title}</p>
                    <p className="text-[10px] text-navy-500">{formatDateTime(a.scheduledAt)} · {titleCase(a.mode)}</p>
                  </div>
                  <Badge status={a.status} size="sm">{a.status}</Badge>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={CalendarDays} title="No upcoming visits" description="Confirmed property visits will show up here." />
          )}
        </Card>
      </div>

      {recent.properties?.length > 0 && (
        <div className="mt-6">
          <SectionTitle title="Your listings" description="Quick access to the properties you manage." action={<Button to="/dashboard/properties" size="sm" variant="outline" iconRight={ArrowRight}>All listings</Button>} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {recent.properties.slice(0, 6).map((p) => (
              <Link key={p._id} to={`/dashboard/properties/${p._id}/edit`} className="flex items-center gap-3 rounded-2xl border border-navy-100 bg-white p-3 shadow-soft transition hover:border-brand-200 hover:shadow-card">
                <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-navy-100">
                  {getCover(p) ? <img src={getCover(p)} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center"><Building2 className="h-4 w-4 text-navy-300" /></div>}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 text-xs font-bold text-navy-900">{p.title}</p>
                  <p className="mt-0.5 text-[10px] text-navy-500">{formatINR(p.rent || p.price, { compact: true })} · {titleCase(p.availability)}</p>
                  <Badge status={p.status} size="sm" className="mt-1">{p.status}</Badge>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function CustomerFinance({ data }) {
  const { cards, charts, recent } = data;
  const rental = recent.rental;
  return (
    <>
      {!cards.hasLease && (
        <Alert tone="info" icon={Home} title="You don't have an active lease yet" className="mb-5">
          Browse verified rentals, apply online and track your application from this dashboard.
          <div className="mt-2"><Button to="/properties?category=rent" size="sm">Find a rental</Button></div>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Outstanding" value={formatINR(cards.outstanding)} icon={AlertTriangle} hint={cards.nextDueDate ? `Next due ${formatDate(cards.nextDueDate)}` : 'Nothing due'} tone={cards.outstanding ? 'rose' : 'emerald'} to="/dashboard/payments" />
        <StatCard label="Paid this year" value={formatINR(cards.paidYear, { compact: true })} icon={Wallet} hint="Rent, deposits and purchases" to="/dashboard/payments" />
        <StatCard label="Maintenance" value={cards.maintenanceOpen} icon={Wrench} hint="Open requests" tone="cyan" to="/dashboard/maintenance" />
        <StatCard label="Agreement" value={titleCase(cards.agreementStatus || 'none')} icon={FileText} hint="Digital lease status" tone="violet" to="/dashboard/agreements" />
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Your home" subtitle={rental ? 'Active lease details' : 'No active lease'} icon={Home} action={rental && <Button to={`/dashboard/rentals/${rental._id}`} size="xs" variant="ghost" iconRight={ArrowRight}>Details</Button>} />
          {rental ? (
            <div className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="h-32 w-full shrink-0 overflow-hidden rounded-xl bg-navy-100 sm:w-44">
                  {getCover(rental.property) ? <img src={getCover(rental.property)} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center"><Building2 className="h-8 w-8 text-navy-300" /></div>}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-base font-extrabold text-navy-900">{rental.property?.title}</p>
                  <p className="mt-0.5 text-xs text-navy-500">{rental.property?.address?.city}{rental.property?.address?.line1 ? `, ${rental.property.address.line1}` : ''}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge status={rental.status} dot>{rental.status}</Badge>
                    <Badge tone="slate">{formatINR(rental.rentAmount)}/mo</Badge>
                    <Badge tone="slate">Lease {formatDate(rental.startDate)} – {formatDate(rental.endDate)}</Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg bg-navy-50 px-2.5 py-2"><p className="text-navy-400">Owner</p><p className="font-semibold text-navy-800">{rental.owner?.name}</p></div>
                    <div className="rounded-lg bg-navy-50 px-2.5 py-2"><p className="text-navy-400">Deposit held</p><p className="font-semibold text-navy-800">{formatINR(rental.deposit?.heldAmount || 0)}</p></div>
                  </div>
                </div>
              </div>
              {cards.nextDueDate && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800">Next rent due</p>
                    <p className="text-sm font-bold text-navy-900">{formatINR(cards.nextDueAmount)} · {formatDate(cards.nextDueDate)}</p>
                  </div>
                  <Button to="/dashboard/payments" size="sm">Pay now</Button>
                </div>
              )}
            </div>
          ) : (
            <EmptyState icon={Home} title="No active rental" description="Once your application is approved and the lease is signed, your home appears here." action={<Button to="/properties?category=rent" size="sm">Browse rentals</Button>} />
          )}
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Rent payments" subtitle="Last 6 months" icon={Wallet} />
            <div className="px-3 py-3"><RevenueAreaChart data={charts.payments} height={170} color="#059669" /></div>
          </Card>
        </div>
      </div>

      <div className="mt-6">
        <Card>
          <CardHeader title="Payment history" subtitle="Your latest receipts" icon={Wallet} action={<Button to="/dashboard/payments" size="xs" variant="ghost" iconRight={ArrowRight}>All payments</Button>} />
          <PaymentTable rows={recent.allPayments} />
        </Card>
      </div>
    </>
  );
}

function CustomerDashboard({ data }) {
  const { cards, recent } = data;
  return (
    <>
      <CustomerFinance data={data} />

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Saved homes" value={cards.favorites} icon={Heart} hint="Your shortlist" tone="rose" to="/dashboard/favorites" />
        <StatCard label="Applications" value={cards.applications} icon={ClipboardCheck} hint={`${cards.approvedApplications} approved`} to="/dashboard/applications" />
        <StatCard label="Inquiries" value={cards.inquiries} icon={MessageSquare} hint="Messages sent" tone="violet" to="/dashboard/inquiries" />
        <StatCard label="Visits" value={cards.appointments} icon={CalendarDays} hint="Pending or confirmed" tone="cyan" to="/dashboard/appointments" />
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Recent applications" subtitle="Track your rental applications" icon={ClipboardCheck} action={<Button to="/dashboard/applications" size="xs" variant="ghost">All</Button>} />
          {recent.applications?.length ? (
            <div className="divide-y divide-navy-50">
              {recent.applications.map((a) => (
                <Link key={a._id} to="/dashboard/applications" className="flex items-center gap-3 px-4 py-3 hover:bg-navy-50/50">
                  <div className="h-11 w-12 shrink-0 overflow-hidden rounded-lg bg-navy-100">
                    {getCover(a.property) ? <img src={getCover(a.property)} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center"><Building2 className="h-4 w-4 text-navy-300" /></div>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-navy-900">{a.property?.title}</p>
                    <p className="text-[10px] text-navy-500">{a.applicationNumber} · {formatDate(a.createdAt)}</p>
                  </div>
                  <Badge status={a.status} size="sm">{a.status?.replace('_', ' ')}</Badge>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState icon={ClipboardCheck} title="No applications yet" description="Apply for a rental property and track its progress here." action={<Button to="/properties?category=rent" size="sm">Find rentals</Button>} />
          )}
        </Card>
        <Card>
          <CardHeader title="Upcoming visits" subtitle="Your property tour schedule" icon={CalendarDays} action={<Button to="/dashboard/appointments" size="xs" variant="ghost">All</Button>} />
          {recent.appointments?.length ? (
            <div className="divide-y divide-navy-50">
              {recent.appointments.map((a) => (
                <div key={a._id} className="flex items-center gap-3 px-4 py-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-cyan-50 text-cyan-600"><CalendarDays className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-navy-900">{a.property?.title}</p>
                    <p className="text-[10px] text-navy-500">{formatDateTime(a.scheduledAt)}</p>
                  </div>
                  <Badge status={a.status} size="sm">{a.status}</Badge>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={CalendarDays} title="No visits scheduled" description="Book a visit from any property page." action={<Button to="/properties" size="sm">Browse properties</Button>} />
          )}
        </Card>
      </div>

      <div className="mt-6">
        <SectionTitle title="Saved for later" description="Your most recent shortlist." action={<Button to="/dashboard/favorites" size="sm" variant="outline" iconRight={ArrowRight}>View all</Button>} />
        {recent.favorites?.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recent.favorites.map((f) => (
              <Link key={f._id} to={`/properties/${f.property?.slug || f.property?._id}`} className="group overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-soft transition hover:-translate-y-0.5 hover:shadow-card">
                <div className="aspect-[16/10] overflow-hidden bg-navy-100">
                  {getCover(f.property) ? <img src={getCover(f.property)} alt="" className="h-full w-full object-cover transition group-hover:scale-105" /> : <div className="grid h-full place-items-center"><Building2 className="h-6 w-6 text-navy-300" /></div>}
                </div>
                <div className="p-3">
                  <p className="line-clamp-1 text-xs font-bold text-navy-900">{f.property?.title}</p>
                  <p className="mt-0.5 text-[10px] text-navy-500">{f.property?.address?.city} · {formatINR(f.property?.rent || f.property?.price, { compact: true })}</p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <Card><EmptyState icon={Heart} title="Nothing saved yet" description="Tap the heart on any listing to build your shortlist." action={<Button to="/properties" size="sm">Browse properties</Button>} /></Card>
        )}
      </div>
    </>
  );
}

function StaffDashboard({ data }) {
  const { cards, charts, recent } = data;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Assigned jobs" value={cards.assigned} icon={Wrench} hint={`${cards.inProgress} in progress`} to="/dashboard/maintenance" />
        <StatCard label="Completed" value={cards.completed} icon={CheckCircle2} hint={`${cards.completedMonth} this month`} tone="emerald" to="/dashboard/maintenance?status=completed" />
        <StatCard label="Urgent" value={cards.urgent} icon={AlertTriangle} hint="High-priority open jobs" tone="rose" to="/dashboard/maintenance?priority=urgent" />
        <StatCard label="Rating" value={cards.rating ? `${cards.rating}/5` : '—'} icon={Star} hint={`${cards.ratingCount} customer ratings`} tone="amber" />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Payouts pending" value={cards.payoutsPending || 0} icon={Wallet} hint={`${cards.payoutsPaid || 0} paid · approved amounts only`} to="/dashboard/payments" />
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-[1fr_1.6fr]">
        <Card>
          <CardHeader title="Workload" subtitle="Your job distribution" icon={Activity} />
          <div className="p-3"><DonutChart data={charts.workload} centerLabel="Jobs" centerValue={cards.assigned + cards.inProgress + cards.completed} height={230} /></div>
        </Card>
        <Card>
          <CardHeader title="My work orders" subtitle="Prioritised by urgency and deadline" icon={Wrench} action={<Button to="/dashboard/maintenance" size="xs" variant="ghost">Open board</Button>} />
          {recent.workOrders?.length ? (
            <div className="divide-y divide-navy-50">
              {recent.workOrders.slice(0, 6).map((w) => (
                <Link key={w._id} to="/dashboard/maintenance" className="flex items-center gap-3 px-4 py-3 hover:bg-navy-50/50">
                  <span className={`grid h-9 w-9 place-items-center rounded-lg ${w.priority === 'urgent' ? 'bg-rose-50 text-rose-600' : 'bg-brand-50 text-brand-600'}`}><Wrench className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-navy-900">{w.title}</p>
                    <p className="truncate text-[10px] text-navy-500">{w.property?.title} · {w.tenant?.name || 'Customer'}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge status={w.status} size="sm">{w.status?.replace('_', ' ')}</Badge>
                    <Badge status={w.priority} size="sm">{w.priority}</Badge>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState icon={Wrench} title="No work orders" description="Assigned maintenance jobs will appear here." />
          )}
        </Card>
      </div>
    </>
  );
}

function getGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  if (hour < 21) return 'Good evening';
  return 'Good night';
}

export default function DashboardHome() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await api.get('/dashboard');
      setData(res.data.data);
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Razorpay webhook settlement emits payment:updated; refresh without a loading flash.
  useEffect(() => {
    const socket = getSocket() || connectSocket();
    if (!socket) return undefined;
    const onPaymentUpdated = () => load(true);
    socket.on('payment:updated', onPaymentUpdated);
    return () => socket.off('payment:updated', onPaymentUpdated);
  }, [load]);

  if (loading) return <LoadingScreen label="Building your dashboard…" />;
  if (error) {
    return (
      <div>
        <PageHeader title="Dashboard" description="We couldn't load your dashboard." />
        <Alert tone="error" title="Something went wrong" action={<Button size="sm" onClick={() => load()}>Retry</Button>}>{error}</Alert>
      </div>
    );
  }
  if (!data) return null;

  const firstName = user?.name?.split(' ')[0] || 'there';
  const greeting = getGreeting(now);

  return (
    <div>
      <PageHeader
        title={`${greeting}, ${firstName}`}
        description={`${ROLE_LABELS[user?.role]} workspace · ${now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`}
        actions={
          <>
            <Button to="/properties" variant="outline" size="sm" icon={Building2}>Marketplace</Button>
            {user?.role !== 'staff' && <Button to="/dashboard/assistant" size="sm" icon={Sparkles}>AI assistant</Button>}
          </>
        }
      />

      {user?.role === 'superadmin' && <AdminDashboard data={data} />}
      {user?.role === 'owner' && <OwnerDashboard data={data} />}
      {user?.role === 'agent' && <AgentDashboard data={data} />}
      {user?.role === 'customer' && <CustomerDashboard data={data} />}
      {user?.role === 'staff' && <StaffDashboard data={data} />}
    </div>
  );
}
