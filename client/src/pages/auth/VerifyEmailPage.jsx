import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2, MailCheck } from 'lucide-react';
import AuthShell from './AuthShell';
import { Button } from '../../components/ui/Primitives';
import api from '../../lib/api';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [state, setState] = useState(token ? 'loading' : 'idle');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) return;
    api
      .get(`/auth/verify-email?token=${encodeURIComponent(token)}`)
      .then((res) => {
        setState('success');
        setMessage(res.data.message);
      })
      .catch((err) => {
        setState('error');
        setMessage(err.message);
      });
  }, [token]);

  return (
    <AuthShell
      title="Email verification"
      subtitle="Verifying your email keeps your account secure and unlocks notifications."
      footer={<Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">Go to sign in</Link>}
    >
      <div className="rounded-2xl border border-navy-100 bg-white p-6 text-center shadow-soft">
        {state === 'loading' && (
          <>
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-brand-600" />
            <p className="mt-4 text-sm font-medium text-navy-600">Verifying your email…</p>
          </>
        )}
        {state === 'success' && (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
            <h2 className="mt-4 font-display text-lg font-extrabold text-navy-900">Email verified</h2>
            <p className="mt-1 text-sm text-navy-500">{message}</p>
            <Button to="/dashboard" className="mt-5" fullWidth>Open my dashboard</Button>
          </>
        )}
        {state === 'error' && (
          <>
            <XCircle className="mx-auto h-12 w-12 text-rose-500" />
            <h2 className="mt-4 font-display text-lg font-extrabold text-navy-900">Verification failed</h2>
            <p className="mt-1 text-sm text-navy-500">{message}</p>
            <Button to="/login" variant="outline" className="mt-5" fullWidth>Sign in to resend</Button>
          </>
        )}
        {state === 'idle' && (
          <>
            <MailCheck className="mx-auto h-12 w-12 text-brand-500" />
            <h2 className="mt-4 font-display text-lg font-extrabold text-navy-900">Check your inbox</h2>
            <p className="mt-1 text-sm text-navy-500">
              Open the verification link we emailed you. In development, the link is also shown on the registration screen and in the server log.
            </p>
            <Button to="/login" className="mt-5" fullWidth>Back to sign in</Button>
          </>
        )}
      </div>
    </AuthShell>
  );
}
