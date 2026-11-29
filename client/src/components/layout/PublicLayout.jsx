import { useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Phone, Mail, MapPin } from 'lucide-react';
import { Logo } from '../Brand';
import { PublicNavbar } from './PublicNavbar';
import { useSiteSettings } from '../../context/SiteSettingsContext';

function WhatsAppIcon({ className = 'h-5 w-5' }) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" className={className} aria-hidden="true">
      <path d="M16.004 0h-.008C7.174 0 0 7.176 0 16.004c0 3.094.867 6.118 2.51 8.722L0 32l7.53-1.972a15.97 15.97 0 0 0 8.474 2.425h.01c8.82 0 16.006-7.175 16.006-16.004C32.02 7.175 24.834 0 16.004 0zm0 29.194h-.008c-2.542 0-5.02-.685-7.197-1.98l-.516-.306-4.47 1.17 1.192-4.352-.336-.535a13.18 13.18 0 0 1-2.03-7.03c0-7.28 5.926-13.206 13.208-13.206 3.528 0 6.846 1.376 9.34 3.87a13.14 13.14 0 0 1 3.867 9.34c0 7.282-5.927 13.029-13.048 13.029zm7.253-9.85c-.397-.198-2.35-1.16-2.713-1.293-.363-.133-.628-.199-.893.199-.265.398-1.023 1.293-1.253 1.558-.23.265-.46.298-.856.1-.397-.2-1.675-.618-3.192-1.97-1.18-1.05-1.976-2.347-2.207-2.744-.23-.398-.024-.612.174-.81.177-.176.397-.46.596-.69.199-.23.265-.398.398-.663.132-.265.066-.498-.033-.696-.1-.199-.893-2.15-1.223-2.942-.322-.774-.65-.669-.893-.682h-.76c-.265 0-.696.1-1.06.498-.364.398-1.39 1.36-1.39 3.317s1.423 3.848 1.622 4.113c.199.265 2.8 4.272 6.78 5.99.948.41 1.687.655 2.263.84.95.302 1.815.26 2.498.157.762-.114 2.35-.96 2.683-1.887.331-.927.331-1.72.232-1.887-.1-.167-.364-.265-.76-.464z" />
    </svg>
  );
}

function whatsappLink(phone, siteName = 'PropertyHub') {
  const digits = String(phone || '').replace(/\D/g, '');
  const number = digits.length === 10 ? `91${digits}` : digits;
  const message = `Hi ${siteName}, I have a question about a property.`;
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function PublicLayout() {
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <PublicNavbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

function Footer() {
  const year = new Date().getFullYear();
  const { site, contact } = useSiteSettings();
  return (
    <footer className="mt-20 border-t border-navy-100 bg-navy-950 text-navy-300">
      <div className="container-page py-14">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <Logo dark />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-navy-400">{site.description}</p>
            <div className="mt-5 space-y-2 text-sm text-navy-400">
              <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" /> {contact.address}</p>
              <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-brand-400" /> <a href={`mailto:${contact.email}`} className="hover:text-white">{contact.email}</a></p>
              <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-brand-400" /> <a href={`tel:${contact.phone.replace(/\s/g, '')}`} className="hover:text-white">{contact.phone}</a></p>
              <p className="flex items-center gap-2">
                <WhatsAppIcon className="h-4 w-4 text-[#25D366]" />
                <a
                  href={whatsappLink(contact.phone, site.name)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Chat with ${site.name} on WhatsApp`}
                  className="hover:text-white"
                >
                  Chat on WhatsApp
                </a>
              </p>
            </div>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Explore</h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[
                { to: '/properties?category=rent', label: 'Rent a home' },
                { to: '/pg', label: 'PG / Co-living' },
                { to: '/properties?category=sale', label: 'Buy a property' },
                { to: '/properties?category=commercial', label: 'Commercial spaces' },
                { to: '/properties?sort=popular', label: 'Popular listings' },
                { to: '/compare', label: 'Compare properties' },
              ].map((l) => (
                <li key={l.label}><Link to={l.to} className="text-navy-400 transition hover:text-white">{l.label}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Platform</h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[
                { to: '/about', label: `About ${site.name}` },
                { to: '/contact', label: 'Contact us' },
                { to: '/register?role=owner', label: 'List your property' },
                { to: '/register?role=agent', label: 'Become an agent' },
                { to: '/register?role=staff', label: 'Join maintenance team' },
              ].map((l) => (
                <li key={l.label}><Link to={l.to} className="text-navy-400 transition hover:text-white">{l.label}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">For customers</h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[
                { to: '/dashboard', label: 'Customer dashboard' },
                { to: '/dashboard/payments', label: 'Pay rent online' },
                { to: '/dashboard/maintenance', label: 'Raise maintenance' },
                { to: '/dashboard/agreements', label: 'Digital agreements' },
              ].map((l) => (
                <li key={l.label}><Link to={l.to} className="text-navy-400 transition hover:text-white">{l.label}</Link></li>
              ))}
            </ul>
            <div className="mt-5 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-[10px] font-semibold text-emerald-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> RERA-ready workflows</span>
            </div>
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-navy-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} {site.copyright}</p>
          <p className="flex items-center gap-4">
            <Link to="/about" className="hover:text-navy-300">Privacy</Link>
            <Link to="/about" className="hover:text-navy-300">Terms</Link>
            <Link to="/contact" className="hover:text-navy-300">Support</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}

export default PublicLayout;
