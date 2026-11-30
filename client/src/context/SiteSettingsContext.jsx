import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../lib/api';

const SiteSettingsContext = createContext(null);

const DEFAULT_SITE = {
  site: {
    name: 'PropertyHub',
    tagline: 'Smart Real Estate & Rental Ecosystem',
    description: 'A smarter way to buy, rent and manage property — verified listings, digital agreements, secure rent payments and real-time maintenance.',
    copyright: 'PropertyHub Technologies Pvt. Ltd. All rights reserved.',
  },
  contact: {
    email: 'hello@propertyhub.dev',
    phone: '+91 22 4000 1200',
    address: 'Level 6, One BKC, Bandra Kurla Complex, Mumbai 400051',
    hours: 'Mon–Sat, 9:00–19:00 IST',
  },
  maintenance: {
    active: false,
    enabled: false,
    startsAt: null,
    endsAt: null,
    message: 'We are performing scheduled maintenance. Service will resume shortly.',
    autoOff: true,
    secondsRemaining: 0,
  },
  rentGraceDays: 5,
};

function normalize(data = {}) {
  return {
    site: {
      ...DEFAULT_SITE.site,
      name: data['site.name'] || DEFAULT_SITE.site.name,
      tagline: data['site.tagline'] || DEFAULT_SITE.site.tagline,
      description: data['site.description'] || DEFAULT_SITE.site.description,
      copyright: data['site.copyright'] || DEFAULT_SITE.site.copyright,
    },
    contact: {
      ...DEFAULT_SITE.contact,
      email: data['contact.email'] || DEFAULT_SITE.contact.email,
      phone: data['contact.phone'] || DEFAULT_SITE.contact.phone,
      address: data['contact.address'] || DEFAULT_SITE.contact.address,
      hours: data['contact.hours'] || DEFAULT_SITE.contact.hours,
    },
    maintenance: { ...DEFAULT_SITE.maintenance, ...(data.maintenance || {}) },
    rentGraceDays: data['rent.graceDays'] ?? DEFAULT_SITE.rentGraceDays,
  };
}

export function SiteSettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SITE);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get('/admin/settings/public');
      setSettings(normalize(res.data?.data));
    } catch {
      setSettings(DEFAULT_SITE);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onChanged = () => refresh();
    // Same-tab saves dispatch the custom event; other tabs notice the version key
    // through the native storage event. Both paths use the same public endpoint.
    const onStorage = (event) => {
      if (event.key === 'propertyhub.siteSettingsVersion') refresh();
    };
    window.addEventListener('propertyhub:site-settings-changed', onChanged);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('propertyhub:site-settings-changed', onChanged);
      window.removeEventListener('storage', onStorage);
    };
  }, [refresh]);

  // Refresh exactly when a scheduled window ends, plus a fallback poll while active.
  const { active, endsAt } = settings.maintenance;
  useEffect(() => {
    if (!active || !endsAt) return undefined;
    const end = new Date(endsAt).getTime();
    if (!Number.isFinite(end)) return undefined;
    const timeout = setTimeout(refresh, Math.min(Math.max(1000, end - Date.now() + 1500), 2147483647));
    const poll = setInterval(refresh, 30000);
    return () => {
      clearTimeout(timeout);
      clearInterval(poll);
    };
  }, [active, endsAt, refresh]);

  useEffect(() => {
    const name = settings.site.name;
    document.title = `${name} — ${settings.site.tagline}`;
    let meta = document.querySelector('meta[name="description"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'description');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', settings.site.description);
  }, [settings.site.name, settings.site.tagline, settings.site.description]);

  const value = useMemo(
    () => ({ ...settings, refresh, loading }),
    [settings, refresh, loading]
  );

  return <SiteSettingsContext.Provider value={value}>{children}</SiteSettingsContext.Provider>;
}

export function useSiteSettings() {
  const ctx = useContext(SiteSettingsContext);
  if (!ctx) throw new Error('useSiteSettings must be used inside SiteSettingsProvider');
  return ctx;
}

export default SiteSettingsContext;
