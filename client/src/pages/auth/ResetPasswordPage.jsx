import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Lock, Eye, EyeOff, ShieldCheck, ArrowRight, Mail, RefreshCw } from 'lucide-react';
import AuthShell from './AuthShell';
import { Button, Input, Alert } from '../../components/ui/Primitives';
import api, { getErrorMessage } from '../../lib/api';
import { useToast } from '../../context/ToastContext';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const email = params.get('email') || '';
  const navigate = useNavigate();
  const toast = useToast();
  const [show, setShow] = useState(false);
  const [verified, setVerified] = useState(false);
  const [verifiedOtp, setVerifiedOtp] = useState('');
  const [error, setError] = useState('');
  const [resending, setResending] = useState(false);

  const {
    register: registerOtp,
    handleSubmit: handleOtpSubmit,
    reset: resetOtp,
    formState: { errors: otpErrors, isSubmitting: verifying },
  } = useForm({ defaultValues: { otp: '' } });
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm();
  const password = watch('password');

  const onVerify = async ({ otp }) => {
    setError('');
    try {
      await api.post('/auth/verify-reset-otp', { email, otp: otp.trim() });
      setVerifiedOtp(otp.trim());
      setVerified(true);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const onSubmit = async ({ password: pwd }) => {
    setError('');
    try {
      await api.post('/auth/reset-password', { email, otp: verifiedOtp, password: pwd });
      toast.success('Password updated. Sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const onResend = async () => {
    setError('');
    setResending(true);
    try {
      await api.post('/auth/forgot-password', { email });
      setVerified(false);
      setVerifiedOtp('');
      resetOtp({ otp: '' });
      toast.success('A new code has been sent if an account exists for that email.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell
      title={verified ? 'Choose a new password' : 'Verify your email'}
      subtitle={verified
        ? 'Your code was verified. Set a strong password for your account.'
        : `Enter the 6-digit code sent to ${email || 'your email'}.`}
      footer={
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[13px]">
          <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">Back to sign in</Link>
          <Link to="/forgot-password" className="font-semibold text-navy-500 hover:text-navy-800">Use a different email</Link>
        </div>
      }
    >
      {!email ? (
        <Alert tone="error" title="Email missing">
          Start by entering your email address. <Link to="/forgot-password" className="font-semibold underline">Request a code</Link>.
        </Alert>
      ) : !verified ? (
        <form onSubmit={handleOtpSubmit(onVerify)} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          <Alert tone="info" title="Check your inbox">
            Enter the 6-digit verification code. It expires in 10 minutes.
          </Alert>
          <Input
            label="Verification code"
            icon={ShieldCheck}
            placeholder="000000"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            className="text-center text-lg font-bold tracking-[0.45em]"
            error={otpErrors.otp?.message}
            {...registerOtp('otp', {
              required: 'Enter the verification code',
              pattern: { value: /^\d{6}$/, message: 'Enter all 6 digits' },
            })}
          />
          <Button type="submit" fullWidth size="lg" loading={verifying} iconRight={ArrowRight}>Verify code</Button>
          <Button type="button" variant="outline" fullWidth icon={RefreshCw} loading={resending} onClick={onResend}>Resend code</Button>
        </form>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          <Alert tone="success" title="Code verified">
            You can now choose a new password.
          </Alert>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-[38px] h-4 w-4 -translate-y-1/2 text-navy-400" />
            <p className="input-base flex items-center bg-navy-50/60 pl-10 text-navy-600">{email}</p>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-[38px] h-4 w-4 -translate-y-1/2 text-navy-400" />
            <Input
              label="New password"
              type={show ? 'text' : 'password'}
              className="pl-10 pr-11"
              placeholder="At least 8 characters"
              required
              error={errors.password?.message}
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
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-[38px] -translate-y-1/2 text-navy-400" aria-label="Toggle password">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <Input
            label="Confirm password"
            type={show ? 'text' : 'password'}
            placeholder="Repeat your password"
            required
            error={errors.confirm?.message}
            {...register('confirm', { required: 'Confirm your password', validate: (v) => v === password || 'Passwords do not match' })}
          />
          <Button type="submit" fullWidth size="lg" loading={isSubmitting} iconRight={ArrowRight}>Update password</Button>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-navy-400"><ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Passwords are hashed with bcrypt.</p>
        </form>
      )}
    </AuthShell>
  );
}
