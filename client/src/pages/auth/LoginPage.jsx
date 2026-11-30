import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Eye, EyeOff, LogIn, Mail, Lock, ArrowRight } from 'lucide-react';
import AuthShell, { DemoCredentials } from './AuthShell';
import { Button, Input, Alert, Checkbox } from '../../components/ui/Primitives';
import { useAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage } from '../../lib/api';

export default function LoginPage() {
  const { login } = useAuth();
  const { maintenance } = useSiteSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [remember, setRemember] = useState(true);
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm({
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values) => {
    setError('');
    try {
      const user = await login({ email: values.email.trim(), password: values.password });
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
      const redirect = params.get('redirect');
      navigate(redirect ? decodeURIComponent(redirect) : '/dashboard', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to manage your properties, lease, payments and maintenance in one place."
      footer={maintenance.active ? (
        <span className="text-[11px] text-navy-400">Only Super Admin accounts can sign in during maintenance.</span>
      ) : (
        <>
          New to PropertyHub?{' '}
          <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">Create an account</Link>
        </>
      )}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {error && <Alert tone="error" title="Could not sign you in">{error}</Alert>}
        <Input
          label="Email address"
          type="email"
          icon={Mail}
          placeholder="you@example.com"
          autoComplete="email"
          required
          error={errors.email?.message}
          {...register('email', {
            required: 'Email is required',
            pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email' },
          })}
        />
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="label-base mb-0">Password</label>
            <Link to="/forgot-password" className="text-[11px] font-semibold text-brand-600 hover:text-brand-700">Forgot password?</Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter your password"
              autoComplete="current-password"
              className="input-base pl-10 pr-11"
              {...register('password', { required: 'Password is required' })}
            />
            <button type="button" onClick={() => setShowPassword((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-400 hover:text-navy-700" aria-label="Toggle password visibility">
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="mt-1.5 text-xs font-medium text-rose-600">{errors.password.message}</p>}
        </div>
        <Checkbox label="Keep me signed in" checked={remember} onChange={(e) => setRemember(e.target.checked)} />

        <Button type="submit" fullWidth size="lg" loading={isSubmitting} iconRight={ArrowRight}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <div className="hidden">
        <div className="my-5 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wide text-navy-300">
          <span className="h-px flex-1 bg-navy-200" /> Demo access <span className="h-px flex-1 bg-navy-200" />
        </div>
        <DemoCredentials onPick={(email) => { setValue('email', email); setValue('password', 'PropertyHub@123'); setError(''); }} />
        <p className="mt-3 text-center text-[11px] leading-relaxed text-navy-400">
          These accounts are for local development only. Never reuse demo credentials in production.
        </p>
      </div>
    </AuthShell>
  );
}
