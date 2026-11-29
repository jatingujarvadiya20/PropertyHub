import { useMemo, useState } from 'react';
import {
  Bell, CheckCheck, Trash2, BellRing, ArrowRight, Wallet, Wrench, FileText,
  Building2, MessageSquare, CalendarDays, ShieldCheck, Star, Info, RefreshCw,
} from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Card, Badge, EmptyState, Tabs, Alert, IconButton, StatCard,
} from '../../components/ui/Primitives';
import { ConfirmDialog } from '../../components/ui/Modal';
import { formatDateTime, timeAgo, titleCase } from '../../lib/utils';

const ICONS = {
  payment: Wallet,
  rent: Wallet,
  maintenance: Wrench,
  agreement: FileText,
  application: FileText,
  property: Building2,
  chat: MessageSquare,
  message: MessageSquare,
  appointment: CalendarDays,
  approval: ShieldCheck,
  review: Star,
};

function iconFor(type, category) {
  return ICONS[type] || ICONS[category] || Bell;
}

export default function NotificationsPage() {
  const toast = useToast();
  const {
    notifications, unread, loading, refresh, markRead, markAllRead, remove, clearRead,
  } = useNotifications();
  const [tab, setTab] = useState('all');
  const [confirm, setConfirm] = useState(null);

  const shown = useMemo(
    () => (tab === 'unread' ? notifications.filter((n) => !n.read) : notifications),
    [notifications, tab]
  );

  const readCount = notifications.filter((n) => n.read).length;

  const act = async (fn, message) => {
    try {
      await fn();
      if (message) toast.success(message);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Everything that needs your attention across listings, leases, payments and maintenance."
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={refresh} loading={loading}>Refresh</Button>
            <Button size="sm" icon={CheckCheck} disabled={!unread} onClick={() => act(() => markAllRead(), 'All notifications marked as read')}>Mark all read</Button>
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard label="Total" value={notifications.length} icon={Bell} />
        <StatCard label="Unread" value={unread} icon={BellRing} tone="rose" hint="Need your attention" />
        <StatCard label="Read" value={readCount} icon={CheckCheck} tone="emerald" />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            tabs={[
              { value: 'all', label: `All (${notifications.length})` },
              { value: 'unread', label: `Unread (${unread})` },
            ]}
            value={tab}
            onChange={setTab}
            className="border-0 p-0"
          />
          <Button variant="ghost" size="sm" icon={Trash2} disabled={!readCount} onClick={() => setConfirm({ kind: 'clear' })}>
            Clear read
          </Button>
        </div>

        {loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton h-16 rounded-xl" />)}</div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={tab === 'unread' ? CheckCheck : Bell}
            title={tab === 'unread' ? 'You are all caught up' : 'No notifications yet'}
            description={tab === 'unread' ? 'There are no unread updates. New activity will appear here in real time.' : 'Updates about payments, maintenance, applications and messages will show up here.'}
          />
        ) : (
          <div className="divide-y divide-navy-100">
            {shown.map((n) => {
              const Icon = iconFor(n.type, n.category);
              return (
                <div
                  key={n._id}
                  className={`group flex items-start gap-3 px-4 py-3.5 transition ${n.read ? 'bg-white' : 'bg-brand-50/30'}`}
                >
                  <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${n.read ? 'bg-navy-50 text-navy-500' : 'bg-brand-100 text-brand-700'}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`text-[13px] ${n.read ? 'font-semibold text-navy-700' : 'font-bold text-navy-900'}`}>{n.title}</p>
                      {!n.read && <span className="h-2 w-2 rounded-full bg-brand-600" />}
                      {n.type && <Badge tone="slate" size="sm">{titleCase(n.type)}</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-navy-500">{n.message}</p>
                    <p className="mt-1 text-[10px] text-navy-400" title={formatDateTime(n.createdAt)}>{timeAgo(n.createdAt)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {n.link && (
                      <Button to={n.link} variant="ghost" size="xs" iconRight={ArrowRight} onClick={() => !n.read && act(() => markRead(n._id))}>
                        Open
                      </Button>
                    )}
                    {!n.read && (
                      <IconButton icon={CheckCheck} label="Mark as read" className="text-emerald-600 hover:bg-emerald-50" onClick={() => act(() => markRead(n._id))} />
                    )}
                    <IconButton icon={Trash2} label="Delete notification" className="hover:bg-rose-50 hover:text-rose-600" onClick={() => setConfirm({ kind: 'one', note: n })} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Alert tone="info" icon={Info} className="mt-5" title="Real-time updates">
        Notifications arrive instantly while you are signed in. Payment receipts, lease milestones and maintenance changes also appear in your inbox based on your role.
      </Alert>

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm?.kind === 'clear') act(() => clearRead(), 'Read notifications cleared');
          else act(() => remove(confirm.note._id), 'Notification removed');
          setConfirm(null);
        }}
        title={confirm?.kind === 'clear' ? 'Clear all read notifications?' : 'Delete this notification?'}
        confirmLabel={confirm?.kind === 'clear' ? 'Clear read' : 'Delete'}
        description={confirm?.kind === 'clear' ? 'Unread notifications will be kept. This cannot be undone.' : `“${confirm?.note?.title}” will be removed from your list.`}
      />
    </div>
  );
}
