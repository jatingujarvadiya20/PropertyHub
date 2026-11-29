import { useEffect, useMemo, useState } from 'react';
import {
  Settings, Save, RefreshCw, ShieldCheck, CheckCircle2, Info, Mail, Cloud,
  CreditCard, Sparkles, MapPin, LockKeyhole, Globe2, Phone, Building2,
  Clock, CalendarDays, Wrench, AlertTriangle,
} from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import {
  PageHeader, Button, Input, Textarea, Card, CardHeader, Badge, Alert,
  Toggle, LoadingScreen,
} from '../../components/ui/Primitives';
import { titleCase, formatIST } from '../../lib/utils';

const GROUP_LABELS = {
  general: 'Site identity',
  contact: 'Contact details',
  payments: 'Payments',
  rentals: 'Rentals',
  properties: 'Listing policy',
  maintenance: 'Maintenance',
  system: 'Site maintenance',
};

const GROUP_ICONS = {
  payments: CreditCard,
  rentals: ShieldCheck,
  properties: Globe2,
  maintenance: Settings,
  system: Clock,
};

const GENERAL_KEYS = ['site.name', 'site.tagline', 'site.description', 'site.copyright'];
const CONTACT_KEYS = ['contact.email', 'contact.phone', 'contact.address', 'contact.hours'];
const SITE_KEYS = [...GENERAL_KEYS, ...CONTACT_KEYS];
const MAINTENANCE_KEYS = [
  'siteMaintenance.enabled',
  'siteMaintenance.date',
  'siteMaintenance.startTime',
  'siteMaintenance.endTime',
  'siteMaintenance.message',
];

const FIELD_LABELS = {
  'site.name': 'Website name',
  'site.tagline': 'Tagline',
  'site.description': 'Description',
  'site.copyright': 'Footer copyright',
  'contact.email': 'Support email',
  'contact.phone': 'Support phone',
  'contact.address': 'Office address',
  'contact.hours': 'Support hours',
};

const DEFAULT_MAINTENANCE_MESSAGE = 'We are performing scheduled maintenance. Service will resume shortly.';

const INTEGRATION_CARDS = [
  { key: 'email', label: 'Email / SMTP', icon: Mail, hint: 'Verification and reset emails' },
  { key: 'storage', label: 'Cloud storage', icon: Cloud, hint: 'Image and document uploads' },
  { key: 'razorpay', label: 'Razorpay', icon: CreditCard, hint: 'Real orders, refunds and payouts' },
  { key: 'ai', label: 'AI provider', icon: Sparkles, hint: 'Chat, search and estimates' },
  { key: 'googleMaps', label: 'Google Maps', icon: MapPin, hint: 'Interactive property maps' },
];

function IntegrationValue(data, key) {
  if (!data) return null;
  if (typeof data[key] === 'boolean') return data[key];
  const aliases = { email: 'email', storage: 'cloudinary', razorpay: 'razorpay', ai: 'ai', googleMaps: 'maps' };
  const value = data[aliases[key] || key];
  if (typeof value === 'boolean') return value;
  if (value && typeof value === 'object') return Boolean(value.enabled ?? value.configured ?? value.live);
  if (typeof value === 'string') return value.length > 0;
  if (data.integrations) return IntegrationValue(data.integrations, key);
  return null;
}

function SettingInput({ setting, value, onChange }) {
  if (typeof value === 'boolean') {
    return (
      <div className="rounded-xl border border-navy-100 p-3">
        <Toggle checked={value} onChange={onChange} label={setting.description || setting.key} description={setting.key} />
      </div>
    );
  }
  if (typeof value === 'number') {
    return <Input label={setting.description || setting.key} type="number" value={value} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} hint={setting.key} />;
  }
  if (String(value || '').length > 90) {
    return <Textarea label={setting.description || setting.key} rows={3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} hint={setting.key} />;
  }
  return <Input label={setting.description || setting.key} value={value ?? ''} onChange={(e) => onChange(e.target.value)} hint={setting.key} />;
}

function istToday() {
  return new Date(Date.now() + (5.5 * 60 * 60 * 1000)).toISOString().slice(0, 10);
}

function maintenanceWindow(draft) {
  const date = draft['siteMaintenance.date'] || istToday();
  const start = draft['siteMaintenance.startTime'] || '14:00';
  const end = draft['siteMaintenance.endTime'] || '14:30';
  const shapeOk = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(start) && /^\d{2}:\d{2}$/.test(end);
  const startsAt = new Date(`${date}T${start}:00+05:30`);
  const endsAt = new Date(`${date}T${end}:00+05:30`);
  const parsedOk = shapeOk && !Number.isNaN(startsAt.getTime()) && !Number.isNaN(endsAt.getTime());
  const ordered = parsedOk && endsAt > startsAt;
  const future = ordered && endsAt.getTime() > Date.now();
  const active = ordered && Date.now() >= startsAt.getTime() && Date.now() < endsAt.getTime();
  return { date, start, end, startsAt, endsAt, shapeOk, ordered, future, active };
}

export default function SettingsPage() {
  const toast = useToast();
  const { integrations, user } = useAuth();
  const { refresh: refreshSiteSettings } = useSiteSettings();
  const [settings, setSettings] = useState([]);
  const [draft, setDraft] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/settings');
      const list = res.data.data || [];
      setSettings(list);
      const map = {};
      list.forEach((s) => { map[s.key] = s.value; });
      setDraft(map);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const original = useMemo(() => {
    const map = {};
    settings.forEach((s) => { map[s.key] = s.value; });
    return map;
  }, [settings]);

  const grouped = useMemo(() => {
    const map = {};
    settings.forEach((s) => {
      const group = s.group || 'general';
      if (!map[group]) map[group] = [];
      map[group].push(s);
    });
    return Object.entries(map)
      .filter(([group]) => !['general', 'contact', 'system'].includes(group))
      .sort(([a], [b]) => a.localeCompare(b));
  }, [settings]);

  const changed = settings.filter((s) => !['general', 'contact', 'system'].includes(s.group) && JSON.stringify(draft[s.key]) !== JSON.stringify(original[s.key]));
  const siteDirty = SITE_KEYS.some((key) => JSON.stringify(draft[key]) !== JSON.stringify(original[key]));
  const windowInfo = maintenanceWindow(draft);
  const maintenanceEnabled = Boolean(draft['siteMaintenance.enabled']);

  const setValue = (key, value) => setDraft((d) => ({ ...d, [key]: value }));

  const payloadFor = (keys) => keys.map((key) => {
    const meta = settings.find((s) => s.key === key);
    return {
      key,
      value: draft[key] ?? '',
      description: meta?.description,
      group: meta?.group || 'general',
    };
  });

  const persist = async (payload, key, message) => {
    if (!payload.length) {
      toast.info('No changes to save');
      return false;
    }
    setSavingKey(key);
    try {
      const res = await api.put('/admin/settings', { settings: payload });
      toast.success(res.data.message || message);
      await load();
      window.dispatchEvent(new CustomEvent('propertyhub:site-settings-changed'));
      try {
        localStorage.setItem('propertyhub.siteSettingsVersion', String(Date.now()));
      } catch { /* private browsing may block storage; same tab still refreshes */ }
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setSavingKey('');
    }
  };

  const saveAll = () => persist(
    changed.map((s) => ({ key: s.key, value: draft[s.key], description: s.description, group: s.group })),
    'all',
    `${changed.length} setting(s) saved`
  );

  const saveSite = () => persist(payloadFor(SITE_KEYS), 'site', 'Site details updated everywhere');

  const saveMaintenance = () => {
    if (maintenanceEnabled) {
      if (!windowInfo.shapeOk) {
        toast.error('Enter a valid date and HH:mm start/end times.');
        return;
      }
      if (!windowInfo.ordered) {
        toast.error('Maintenance end time must be after the start time.');
        return;
      }
      if (!windowInfo.future) {
        toast.error('Maintenance end time must be in the future.');
        return;
      }
    }
    persist(
      MAINTENANCE_KEYS.map((key) => {
        const meta = settings.find((s) => s.key === key);
        return {
          key,
          value: key === 'siteMaintenance.date' ? windowInfo.date : (draft[key] ?? ''),
          description: meta?.description,
          group: 'system',
        };
      }),
      'maintenance',
      maintenanceEnabled ? 'Maintenance window scheduled' : 'Maintenance mode turned off'
    );
  };

  if (loading) return <LoadingScreen label="Loading platform settings…" />;

  if (user && user.role !== 'superadmin') {
    return (
      <Alert tone="error" title="Super Admin only">
        Only a Super Admin can view or change site details and the site maintenance window.
      </Alert>
    );
  }

  const statusTone = !maintenanceEnabled ? 'slate' : windowInfo.active ? 'amber' : windowInfo.future ? 'blue' : 'rose';
  const statusLabel = !maintenanceEnabled ? 'Off' : windowInfo.active ? 'Active now' : windowInfo.future ? 'Scheduled' : 'Window ended';

  return (
    <div>
      <PageHeader
        title="Platform settings"
        description="Super Admin controls for public site details, scheduled maintenance, payment gateway status, rent policies and moderation. Changes are audited."
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={load} loading={Boolean(savingKey)}>Reload</Button>
            <Button size="sm" icon={Save} onClick={saveAll} loading={savingKey === 'all'} disabled={!changed.length}>Save changes{changed.length ? ` (${changed.length})` : ''}</Button>
          </>
        }
      />

      {error && <Alert tone="error" className="mb-4" title="Could not load settings">{error}</Alert>}

      <div className="mb-5 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader
            title="Site details shown everywhere"
            subtitle="Updates the header, home page, auth screens, dashboards, footer, browser title and contact page."
            icon={Building2}
            action={<Badge tone={siteDirty ? 'amber' : 'emerald'} size="sm" dot>{siteDirty ? 'Unsaved' : 'Live'}</Badge>}
          />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Input
              label={FIELD_LABELS['site.name']}
              value={draft['site.name'] ?? ''}
              onChange={(e) => setValue('site.name', e.target.value)}
              hint="site.name"
            />
            <Input
              label={FIELD_LABELS['site.tagline']}
              value={draft['site.tagline'] ?? ''}
              onChange={(e) => setValue('site.tagline', e.target.value)}
              hint="site.tagline"
            />
            <Textarea
              label={FIELD_LABELS['site.description']}
              rows={3}
              className="sm:col-span-2"
              value={draft['site.description'] ?? ''}
              onChange={(e) => setValue('site.description', e.target.value)}
              hint="site.description · shown on home, about and auth pages"
            />
            <Input
              label={FIELD_LABELS['site.copyright']}
              value={draft['site.copyright'] ?? ''}
              onChange={(e) => setValue('site.copyright', e.target.value)}
              hint="site.copyright"
            />
            <div className="sm:col-span-2 grid gap-4 sm:grid-cols-2">
              <Input
                label={FIELD_LABELS['contact.email']}
                type="email"
                value={draft['contact.email'] ?? ''}
                onChange={(e) => setValue('contact.email', e.target.value)}
                hint="contact.email"
              />
              <Input
                label={FIELD_LABELS['contact.phone']}
                value={draft['contact.phone'] ?? ''}
                onChange={(e) => setValue('contact.phone', e.target.value)}
                hint="contact.phone"
              />
              <Input
                label={FIELD_LABELS['contact.address']}
                value={draft['contact.address'] ?? ''}
                onChange={(e) => setValue('contact.address', e.target.value)}
                hint="contact.address"
              />
              <Input
                label={FIELD_LABELS['contact.hours']}
                value={draft['contact.hours'] ?? ''}
                onChange={(e) => setValue('contact.hours', e.target.value)}
                hint="contact.hours"
              />
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-navy-50 p-3">
              <p className="text-xs text-navy-500">Publishing refreshes every open browser tab automatically.</p>
              <Button size="sm" icon={Save} onClick={saveSite} loading={savingKey === 'site'} disabled={!siteDirty}>Publish site details</Button>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Scheduled site maintenance"
              subtitle="Super Admin only · times are in India Standard Time"
              icon={Wrench}
              action={<Badge tone={statusTone} size="sm" dot>{statusLabel}</Badge>}
            />
            <div className="space-y-4 p-5">
              <div className="rounded-xl border border-navy-100 p-3">
                <Toggle
                  checked={maintenanceEnabled}
                  onChange={(value) => setValue('siteMaintenance.enabled', value)}
                  label="Maintenance mode"
                  description="Hides the site for everyone except Super Admin during the window"
                />
              </div>
              <Input
                label="Maintenance date (IST)"
                type="date"
                value={windowInfo.date}
                onChange={(e) => setValue('siteMaintenance.date', e.target.value)}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Start time (IST)"
                  type="time"
                  value={windowInfo.start}
                  onChange={(e) => setValue('siteMaintenance.startTime', e.target.value)}
                />
                <Input
                  label="End time (IST)"
                  type="time"
                  value={windowInfo.end}
                  onChange={(e) => setValue('siteMaintenance.endTime', e.target.value)}
                />
              </div>
              <Textarea
                label="Message shown to visitors"
                rows={3}
                value={draft['siteMaintenance.message'] ?? DEFAULT_MAINTENANCE_MESSAGE}
                onChange={(e) => setValue('siteMaintenance.message', e.target.value)}
              />
              {maintenanceEnabled && (!windowInfo.shapeOk || !windowInfo.ordered || !windowInfo.future) && (
                <Alert tone="warning" icon={AlertTriangle} title="Check the schedule">
                  Use a 24-hour HH:mm format, set an end time after the start, and keep the end time in the future.
                </Alert>
              )}
              <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
                <p className="flex items-center gap-1.5 font-semibold"><CheckCircle2 className="h-3.5 w-3.5" /> Automatic expiry is on</p>
                <p className="mt-1">At {maintenanceEnabled ? formatIST(windowInfo.endsAt) : 'the configured end time'} the server switches maintenance Off, closes the banner and logs the change. No manual action is needed.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" icon={Save} onClick={saveMaintenance} loading={savingKey === 'maintenance'}>
                  {maintenanceEnabled ? 'Schedule maintenance' : 'Turn off maintenance'}
                </Button>
                {maintenanceEnabled && windowInfo.ordered && (
                  <Badge tone={windowInfo.active ? 'amber' : 'slate'} size="sm">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3 w-3" /> {formatIST(windowInfo.startsAt)} → {formatIST(windowInfo.endsAt)}
                    </span>
                  </Badge>
                )}
              </div>
            </div>
          </Card>

          <Alert tone="info" icon={Clock} title="Who can see this?">
            Only Super Admin can open these controls or call the settings API. Other roles only see the maintenance notice while a window is active.
          </Alert>
        </div>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {INTEGRATION_CARDS.map((item) => {
          const live = IntegrationValue(integrations, item.key);
          return (
            <Card key={item.key} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-navy-50 text-navy-600"><item.icon className="h-4 w-4" /></span>
                <Badge tone={live ? 'emerald' : 'amber'} size="sm" dot>{live ? 'live' : 'fallback'}</Badge>
              </div>
              <p className="mt-3 text-xs font-bold text-navy-900">{item.label}</p>
              <p className="mt-0.5 text-[10px] text-navy-500">{item.hint}</p>
            </Card>
          );
        })}
      </div>

      <Alert tone="info" icon={Info} className="mb-5" title="Fallback mode is active">
        Optional integrations without credentials use clearly labelled local fallbacks: dev email links, disk storage, local AI engine and OpenStreetMap. Payments stay unavailable until Razorpay test keys are added; no simulated success is offered. Add keys in <code className="rounded bg-white/60 px-1">server/.env</code> to switch them on.
      </Alert>

      <div className="grid gap-4 xl:grid-cols-2">
        {grouped.map(([group, items]) => {
          const Icon = GROUP_ICONS[group] || Settings;
          return (
            <Card key={group}>
              <CardHeader title={GROUP_LABELS[group] || titleCase(group)} subtitle={`${items.length} setting${items.length === 1 ? '' : 's'}`} icon={Icon} />
              <div className="space-y-4 p-4">
                {items.map((s) => (
                  <SettingInput
                    key={s.key}
                    setting={s}
                    value={draft[s.key]}
                    onChange={(value) => setValue(s.key, value)}
                  />
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-navy-100 bg-white p-4 shadow-soft">
        <div>
          <p className="text-sm font-bold text-navy-900">{changed.length ? `${changed.length} unsaved policy change${changed.length === 1 ? '' : 's'}` : 'Everything is up to date'}</p>
          <p className="text-xs text-navy-500">Every save writes an audit entry visible in Audit logs.</p>
        </div>
        <Button icon={Save} onClick={saveAll} loading={savingKey === 'all'} disabled={!changed.length}>Save settings</Button>
      </div>

      <Alert tone="warning" icon={LockKeyhole} className="mt-5" title="Security configuration">
        JWT secrets, database credentials and third-party API keys are environment variables, not editable here. Rotate them in your hosting provider's secret store.
      </Alert>
    </div>
  );
}
