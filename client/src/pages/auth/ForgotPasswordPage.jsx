import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Mail, ArrowLeft, Send } from 'lucide-react';
import AuthShell from './AuthShell';
import { Button, Input, Alert } from '../../components/ui/Primitives';
import api, { getErrorMessage } from '../../lib/api';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm();

  const onSubmit = async ({ email }) => {
    setError('');
    const normalized = email.trim().toLowerCase();
    try {
      await api.post('/auth/forgot-password', { email: normalized });
      navigate(`/reset-password?email=${encodeURIComponent(normalized)}`, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter the email linked to your PropertyHub account and we'll send you a 6-digit verification code."
      footer={<Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-brand-600 hover:text-brand-700"><ArrowLeft className="h-3.5 w-3.5" /> Back to sign in</Link>}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Input
          label="Email address"
          type="email"
          icon={Mail}
          placeholder="you@example.com"
          required
          autoComplete="email"
          error={errors.email?.message}
          {...register('email', { required: 'Email is required', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email' } })}
        />
        <Button type="submit" fullWidth size="lg" loading={isSubmitting} icon={Send}>Send verification code</Button>
        <p className="text-center text-[11px] text-navy-400">The code expires in 10 minutes.</p>
      </form>
    </AuthShell>
  );
}
