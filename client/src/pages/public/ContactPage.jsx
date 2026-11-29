import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Mail, Phone, MapPin, Clock, Send, MessageSquare, CheckCircle2, HelpCircle, Building2, Wrench, Wallet } from 'lucide-react';
import api, { getErrorMessage } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { Button, Input, Textarea, Select, Alert, SectionTitle } from '../../components/ui/Primitives';

const FAQS = [
  { q: 'How do I list my property?', a: 'Create an owner or agent account, complete verification, then use “Add property” in your dashboard. Listings go live after admin moderation.' },
  { q: 'Is my rent payment secure?', a: 'Payments are processed through Razorpay with signature and webhook verification. If the gateway is not configured, checkout returns a clear error — there is no simulated success.' },
  { q: 'Can I sign a lease digitally?', a: 'Yes. Owners create the agreement, both parties e-sign from their dashboards, and the lease activates automatically with a downloadable PDF.' },
  { q: 'How do maintenance requests work?', a: 'Customers raise a ticket with priority and photos, owners assign maintenance staff, and the job closes after completion notes and owner approval.' },
  { q: 'What does verification involve?', a: 'Owners and agents need admin approval before publishing. We review identity and business details; customers and buyers can start browsing immediately.' },
];

const ROUTES = [
  { icon: Building2, title: 'List or manage a property', text: 'Owner and agent onboarding, verification and portfolio support.', to: '/register?role=owner' },
  { icon: Wallet, title: 'Payments & receipts', text: 'Rent, deposit, refund or receipt questions for customers and owners.', to: '/dashboard/payments' },
  { icon: Wrench, title: 'Maintenance help', text: 'Raise a ticket, escalate an SLA breach or follow up on a work order.', to: '/dashboard/maintenance' },
];

const SERVICE_SUBJECTS = {
  valuation: 'Property valuation request',
  inspection: 'Property inspection request',
  agent: 'Find a real estate agent',
  management: 'Property management enquiry',
  'rental-management': 'Rental management enquiry',
  agreements: 'Digital rental agreement help',
  maintenance: 'Maintenance service request',
};

export default function ContactPage() {
  const toast = useToast();
  const { site, contact } = useSiteSettings();
  const [params] = useSearchParams();
  const serviceSubject = SERVICE_SUBJECTS[params.get('service')] || '';
  const channels = [
    { icon: Mail, label: 'Email', value: contact.email, hint: 'We reply within one business day', href: `mailto:${contact.email}` },
    { icon: Phone, label: 'Phone', value: contact.phone, hint: contact.hours, href: `tel:${contact.phone.replace(/\s/g, '')}` },
    { icon: MapPin, label: 'Office', value: contact.address, hint: 'Visits by appointment', href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.address)}` },
  ];
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [openFaq, setOpenFaq] = useState(0);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    defaultValues: { name: '', email: '', phone: '', subject: serviceSubject, message: '', type: 'info' },
  });

  const onSubmit = async (values) => {
    setError('');
    try {
      const res = await api.post('/inquiries', { ...values, type: 'contact' });
      toast.success(res.data.message);
      setSent(true);
      reset();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="container-page py-12">
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-brand-700">
          <MessageSquare className="h-3.5 w-3.5" /> Contact {site.name}
        </span>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-navy-900">Let's solve it together</h1>
        <p className="mt-3 text-sm leading-relaxed text-navy-500">
          Questions about a listing, a payment, verification or a maintenance issue? Send us a message and the right team will pick it up.
        </p>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-2xl border border-navy-100 bg-white p-6 shadow-soft">
          {sent ? (
            <div className="flex flex-col items-center py-12 text-center">
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-emerald-50 text-emerald-600"><CheckCircle2 className="h-8 w-8" /></span>
              <h2 className="mt-4 font-display text-2xl font-extrabold text-navy-900">Message received</h2>
              <p className="mt-2 max-w-sm text-sm text-navy-500">
                Thanks for reaching out. Your message is in our support queue and an admin has been notified. We usually respond within one business day.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <Button onClick={() => setSent(false)} variant="outline">Send another message</Button>
                <Button to="/properties">Browse properties</Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-extrabold text-navy-900">Send a message</h2>
                <p className="mt-0.5 text-xs text-navy-500">Fields marked with * are required.</p>
              </div>
              {error && <Alert tone="error" title="Message not sent">{error}</Alert>}
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Full name" required placeholder="Your name" error={errors.name?.message} {...register('name', { required: 'Name is required', minLength: { value: 2, message: 'Name is too short' } })} />
                <Input label="Email address" type="email" required placeholder="you@example.com" error={errors.email?.message} {...register('email', { required: 'Email is required', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email' } })} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Phone (optional)" placeholder="+91 98XXX XXXXX" {...register('phone')} />
                <Select
                  label="What is this about?"
                  options={[
                    { value: 'contact', label: 'General question' },
                    { value: 'info', label: 'Property information' },
                    { value: 'visit', label: 'Scheduling a visit' },
                    { value: 'offer', label: 'Making an offer' },
                    { value: 'callback', label: 'Request a callback' },
                  ]}
                  {...register('type')}
                />
              </div>
              <Input label="Subject" required placeholder="Short summary" error={errors.subject?.message} {...register('subject', { required: 'Subject is required', maxLength: { value: 160, message: 'Keep it under 160 characters' } })} />
              <Textarea
                label="Message"
                rows={6}
                required
                placeholder="Tell us what you need help with. Include a property ID or receipt number if relevant."
                error={errors.message?.message}
                {...register('message', { required: 'Message is required', minLength: { value: 10, message: 'Please add a little more detail' } })}
              />
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] text-navy-400">By submitting you agree to our privacy policy.</p>
                <Button type="submit" loading={isSubmitting} icon={Send}>Send message</Button>
              </div>
            </form>
          )}
        </div>

        <div className="space-y-4">
          {channels.map((c) => (
            <a key={c.label} href={c.href} className="flex items-start gap-3 rounded-2xl border border-navy-100 bg-white p-4 shadow-soft transition hover:border-brand-200 hover:shadow-card">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><c.icon className="h-4 w-4" /></span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-navy-400">{c.label}</p>
                <p className="text-sm font-semibold text-navy-900">{c.value}</p>
                <p className="mt-0.5 text-[11px] text-navy-500">{c.hint}</p>
              </div>
            </a>
          ))}
          <div className="rounded-2xl border border-navy-100 bg-white p-4 shadow-soft">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-navy-400"><Clock className="h-3.5 w-3.5" /> Support hours</p>
            <div className="mt-2 space-y-1.5 text-xs text-navy-600">
              <p className="flex justify-between"><span>Monday – Friday</span><span className="font-semibold text-navy-900">9:00 – 19:00</span></p>
              <p className="flex justify-between"><span>Saturday</span><span className="font-semibold text-navy-900">10:00 – 16:00</span></p>
              <p className="flex justify-between"><span>Sunday</span><span className="font-semibold text-navy-900">Emergency only</span></p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-12">
        <SectionTitle title="Go straight to the right place" description="Many requests can be handled faster from your dashboard." />
        <div className="grid gap-4 sm:grid-cols-3">
          {ROUTES.map((r) => (
            <Link key={r.title} to={r.to} className="group rounded-2xl border border-navy-100 bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy-900 text-brand-300"><r.icon className="h-4 w-4" /></span>
              <h3 className="mt-3 text-sm font-bold text-navy-900 group-hover:text-brand-700">{r.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-navy-500">{r.text}</p>
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-12 grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
        <div>
          <SectionTitle title="Frequently asked" description="Quick answers to the most common questions." />
          <div className="rounded-2xl border border-brand-100 bg-brand-50/60 p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold text-brand-800"><HelpCircle className="h-4 w-4" /> Still stuck?</p>
            <p className="mt-1 text-xs leading-relaxed text-brand-900/80">Send us a message above and include your account email. We can look up your applications, leases and payments quickly.</p>
          </div>
        </div>
        <div className="divide-y divide-navy-100 overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-soft">
          {FAQS.map((f, i) => (
            <div key={f.q}>
              <button type="button" onClick={() => setOpenFaq(openFaq === i ? -1 : i)} className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left">
                <span className="text-sm font-semibold text-navy-900">{f.q}</span>
                <span className="text-lg font-bold text-navy-300">{openFaq === i ? '−' : '+'}</span>
              </button>
              {openFaq === i && <p className="px-4 pb-4 text-xs leading-relaxed text-navy-500">{f.a}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
