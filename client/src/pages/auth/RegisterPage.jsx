import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Eye, EyeOff, User, Mail, Phone, Lock, Building2, BadgeCheck, ArrowRight, CheckCircle2 } from 'lucide-react';
import AuthShell from './AuthShell';
import { Button, Input, Alert, Checkbox } from '../../components/ui/Primitives';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage } from '../../lib/api';
import { ROLE_OPTIONS } from '../../lib/constants';
import { cn } from '../../lib/utils';

function strength(password = '') {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

export default function RegisterPage() {
  const { register: registerUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialRole = ['owner', 'agent', 'customer'].includes(params.get('role')) ? params.get('role') : 'customer';
  const [role, setRole] = useState(initialRole);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [devUrl, setDevUrl] = useState('');
  const [accept, setAccept] = useState(false);
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm({
    defaultValues: { name: '', email: '', phone: '', password: '', company: '', licenseNumber: '' },
  });
  const password = watch('password');
  const score = useMemo(() => strength(password), [password]);
  const professional = ['owner', 'agent'].includes(role);

  const onSubmit = async (values) => {
    setError('');
    if (!accept) {
      setError('Please accept the terms and privacy policy to continue.');
      return;
    }
    try {
      const data = await registerUser({ ...values, role, acceptTerms: accept });
      setDevUrl(data.devVerificationUrl || '');
      toast.success(data.message || 'Account created');
      if (professional) {
        navigate('/dashboard', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Join PropertyHub to rent, buy, list and manage property with verified people and digital workflows."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">Sign in</Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {error && <Alert tone="error" title="Could not create your account">{error}</Alert>}
        {devUrl && (
          <Alert tone="info" title="Development email preview">
            <a href={devUrl} className="font-semibold underline">Open the verification link</a> — no SMTP is configured, so the link is shown here instead of being emailed.
          </Alert>
        )}

        <div>
          <label className="label-base">I want to join as</label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ROLE_OPTIONS.map((r) => {
              const Icon = r.icon;
              const active = role === r.value;
              return (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => setRole(r.value)}
                  className={cn(
                    'flex items-start gap-2 rounded-xl border p-2.5 text-left transition',
                    active ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-500/15' : 'border-navy-200 bg-white hover:border-navy-300'
                  )}
                >
                  <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', active ? 'text-brand-600' : 'text-navy-400')} />
                  <span>
                    <span className="block text-xs font-bold text-navy-900">{r.label}</span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-navy-500">{r.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {professional && (
            <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
              <BadgeCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Owner and agent accounts require admin verification before listings go live.
            </p>
          )}
        </div>

        <Input label="Full name" icon={User} placeholder="Your full name" required error={errors.name?.message} {...register('name', { required: 'Name is required', minLength: { value: 2, message: 'Name is too short' } })} />
        <Input label="Email address" type="email" icon={Mail} placeholder="you@example.com" required error={errors.email?.message} {...register('email', { required: 'Email is required', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email' } })} />
        <Input label="Phone number" icon={Phone} placeholder="+91 98XXX XXXXX" error={errors.phone?.message} {...register('phone')} />

        {professional && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label={role === 'owner' ? 'Company / portfolio' : 'Agency name'} icon={Building2} placeholder="Optional" {...register('company')} />
            <Input label="RERA / licence no." icon={BadgeCheck} placeholder="Optional" {...register('licenseNumber')} />
          </div>
        )}

        <div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-[38px] h-4 w-4 -translate-y-1/2 text-navy-400" />
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              required
              error={errors.password?.message}
              className="pl-10 pr-11"
              {...register('password', {
                required: 'Password is required',
                minLength: { value: 8, message: 'At least 8 characters' },
                validate: {
                  lower: (v) => /[a-z]/.test(v) || 'Add a lowercase letter',
                  upper: (v) => /[A-Z]/.test(v) || 'Add an uppercase letter',
                  number: (v) => /[0-9]/.test(v) || 'Add a number',
                },
              })}
            />
            <button type="button" onClick={() => setShowPassword((s) => !s)} className="absolute right-3 top-[38px] -translate-y-1/2 text-navy-400 hover:text-navy-700" aria-label="Toggle password">
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {password && (
            <div className="mt-2 flex items-center gap-1.5">
              {[1, 2, 3, 4].map((i) => (
                <span key={i} className={cn('h-1 flex-1 rounded-full', score >= i ? (score <= 2 ? 'bg-amber-400' : 'bg-emerald-500') : 'bg-navy-100')} />
              ))}
              <span className="ml-1 text-[10px] font-semibold text-navy-400">{score <= 2 ? 'Weak' : score === 3 ? 'Good' : 'Strong'}</span>
            </div>
          )}
        </div>

        <Checkbox
          checked={accept}
          onChange={(e) => setAccept(e.target.checked)}
          label={<span>I agree to the <Link to="/about" className="text-brand-600 hover:underline">Terms of Service</Link> and <Link to="/about" className="text-brand-600 hover:underline">Privacy Policy</Link>.</span>}
        />

        <Button type="submit" fullWidth size="lg" loading={isSubmitting} iconRight={ArrowRight}>
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>

        <p className="flex items-center justify-center gap-1.5 text-[11px] text-navy-400">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Your data is encrypted and never sold.
        </p>
      </form>
    </AuthShell>
  );
}
