import { useEffect, useState } from 'react';
import {
  User, ShieldCheck, FileText, Camera, Save, UploadCloud, Trash2, KeyRound,
  MailCheck, RefreshCw, ExternalLink, CheckCircle2, AlertTriangle, Building2,
  BadgeCheck, Phone, MapPin, Briefcase,
} from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  PageHeader, Button, Input, Textarea, Select, Card, CardHeader, Badge, Avatar,
  Alert, Tabs, Toggle, InfoRow, EmptyState, StatCard,
} from '../../components/ui/Primitives';
import { Modal, ConfirmDialog } from '../../components/ui/Modal';
import { formatDate, formatNumber, titleCase, toDateInput } from '../../lib/utils';
import { ROLE_LABELS } from '../../lib/constants';

const DOC_TYPES = [
  { value: 'id_proof', label: 'Identity proof' },
  { value: 'address_proof', label: 'Address proof' },
  { value: 'income_proof', label: 'Income proof' },
  { value: 'agreement', label: 'Agreement' },
  { value: 'receipt', label: 'Receipt' },
  { value: 'property_doc', label: 'Property document' },
  { value: 'kyc', label: 'KYC document' },
  { value: 'other', label: 'Other' },
];

const STATES = ['Maharashtra', 'Karnataka', 'Delhi', 'Haryana', 'Telangana', 'Tamil Nadu', 'Uttar Pradesh', 'Gujarat', 'Rajasthan', 'West Bengal'];

const blankProfile = (user) => ({
  name: user?.name || '',
  phone: user?.phone || '',
  bio: user?.bio || '',
  company: user?.company || '',
  licenseNumber: user?.licenseNumber || '',
  experienceYears: user?.experienceYears ?? '',
  staffSkills: (user?.staffSkills || []).join(', '),
  address: {
    line1: user?.address?.line1 || '',
    city: user?.address?.city || '',
    state: user?.address?.state || 'Maharashtra',
    country: user?.address?.country || 'India',
    zip: user?.address?.zip || '',
  },
  preferences: {
    emailNotifications: user?.preferences?.emailNotifications !== false,
    pushNotifications: user?.preferences?.pushNotifications !== false,
  },
});

export default function ProfilePage() {
  const { user, updateProfile, refreshUser } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('profile');
  const [form, setForm] = useState(() => blankProfile(user));
  const [saving, setSaving] = useState('');
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordError, setPasswordError] = useState('');
  const [documents, setDocuments] = useState([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [upload, setUpload] = useState({ name: '', type: 'id_proof', file: null });
  const [deletingDoc, setDeletingDoc] = useState(null);

  useEffect(() => {
    if (user) setForm(blankProfile(user));
  }, [user?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadDocuments = async () => {
    setDocsLoading(true);
    try {
      const res = await api.get('/uploads/documents');
      setDocuments(res.data.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDocsLoading(false);
    }
  };

  useEffect(() => { loadDocuments(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const saveProfile = async () => {
    if (form.name.trim().length < 2) {
      toast.warning('Please enter your full name');
      return;
    }
    setSaving('profile');
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        bio: form.bio.trim(),
        company: form.company.trim(),
        licenseNumber: form.licenseNumber.trim(),
        experienceYears: form.experienceYears === '' ? undefined : Number(form.experienceYears),
        staffSkills: form.staffSkills.split(',').map((s) => s.trim()).filter(Boolean),
        address: {
          line1: form.address.line1.trim(),
          city: form.address.city.trim(),
          state: form.address.state,
          country: 'India',
          zip: form.address.zip.trim(),
        },
        preferences: form.preferences,
      };
      await updateProfile(payload);
      await refreshUser().catch(() => {});
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving('');
    }
  };

  const uploadAvatar = async (file) => {
    if (!file) return;
    setAvatarBusy(true);
    try {
      const fd = new FormData();
      fd.append('avatar', file);
      const res = await api.post('/auth/avatar', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      await refreshUser().catch(() => {});
      toast.success(res.data.message || 'Profile photo updated');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAvatarBusy(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPasswordError('');
    if (password.newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters');
      return;
    }
    if (password.newPassword !== password.confirmPassword) {
      setPasswordError('New passwords do not match');
      return;
    }
    setSaving('password');
    try {
      const res = await api.patch('/auth/change-password', {
        currentPassword: password.currentPassword,
        newPassword: password.newPassword,
      });
      toast.success(res.data.message || 'Password changed');
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setPasswordError(err.message);
    } finally {
      setSaving('');
    }
  };

  const resendVerification = async () => {
    setSaving('verify');
    try {
      const res = await api.post('/auth/resend-verification');
      toast.success(res.data.message || 'Verification link sent');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving('');
    }
  };

  const submitDocument = async () => {
    if (!upload.file) {
      toast.warning('Choose a file to upload');
      return;
    }
    setSaving('document');
    try {
      const fd = new FormData();
      fd.append('file', upload.file);
      fd.append('name', upload.name || upload.file.name);
      fd.append('type', upload.type);
      const res = await api.post('/uploads/document', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success(res.data.message || 'Document uploaded');
      setUploadOpen(false);
      setUpload({ name: '', type: 'id_proof', file: null });
      await loadDocuments();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving('');
    }
  };

  const deleteDocument = async () => {
    setSaving('delete-doc');
    try {
      const res = await api.delete(`/uploads/documents/${deletingDoc._id}`);
      toast.success(res.data.message || 'Document deleted');
      setDeletingDoc(null);
      await loadDocuments();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving('');
    }
  };

  const upd = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const updAddress = (key, value) => setForm((f) => ({ ...f, address: { ...f.address, [key]: value } }));
  const updPref = (key, value) => setForm((f) => ({ ...f, preferences: { ...f.preferences, [key]: value } }));

  return (
    <div>
      <PageHeader
        title="Profile & documents"
        description="Keep your contact details, preferences and verification documents up to date."
        actions={<Button size="sm" icon={RefreshCw} variant="outline" onClick={async () => { await refreshUser().catch(() => {}); await loadDocuments(); }}>Reload</Button>}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Card className="flex items-center gap-4 p-5">
          <div className="relative">
            <Avatar user={user} size="xl" ring />
            <label className="absolute bottom-0 right-0 grid h-8 w-8 cursor-pointer place-items-center rounded-full border-2 border-white bg-brand-600 text-white shadow hover:bg-brand-700" title="Change profile photo">
              {avatarBusy ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => uploadAvatar(e.target.files?.[0])} />
            </label>
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-extrabold text-navy-900">{user?.name}</p>
            <p className="truncate text-xs text-navy-500">{user?.email}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <Badge tone="brand" size="sm">{ROLE_LABELS[user?.role] || user?.role}</Badge>
              {user?.isEmailVerified ? <Badge tone="emerald" size="sm">Email verified</Badge> : <Badge tone="amber" size="sm">Email unverified</Badge>}
            </div>
          </div>
        </Card>
        <StatCard label="Account status" value={user?.isBlocked ? 'Blocked' : user?.isActive === false ? 'Inactive' : 'Active'} icon={BadgeCheck} tone={user?.isBlocked ? 'rose' : 'emerald'} hint="Your sign-in status" />
        <StatCard label="Member since" value={formatDate(user?.createdAt)} icon={BadgeCheck} tone="violet" hint="Joined PropertyHub" />
      </div>

      {!user?.isEmailVerified && (
        <Alert tone="warning" icon={MailCheck} className="mb-5" title="Verify your email" action={<Button size="sm" variant="outline" onClick={resendVerification} loading={saving === 'verify'}>Resend link</Button>}>
          A verified email helps you reset your password and builds trust with other users. Check your inbox or the API development log for the verification link.
        </Alert>
      )}

      <Card className="overflow-hidden">
        <div className="border-b border-navy-100 p-4">
          <Tabs
            tabs={[
              { value: 'profile', label: 'Personal details', icon: User },
              { value: 'security', label: 'Security', icon: ShieldCheck },
              { value: 'documents', label: `Documents (${documents.length})`, icon: FileText },
            ]}
            value={tab}
            onChange={setTab}
            className="border-0 p-0"
          />
        </div>

        {tab === 'profile' && (
          <div className="space-y-5 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Full name" required value={form.name} onChange={(e) => upd('name', e.target.value)} />
              <Input label="Phone" value={form.phone} onChange={(e) => upd('phone', e.target.value)} placeholder="98765 43210" />
              <Input label="Company" value={form.company} onChange={(e) => upd('company', e.target.value)} placeholder="Optional" />
              <Input label="Licence number" value={form.licenseNumber} onChange={(e) => upd('licenseNumber', e.target.value)} placeholder="Optional" />
              {['agent', 'staff'].includes(user?.role) && (
                <>
                  <Input label="Experience (years)" type="number" min="0" max="60" value={form.experienceYears} onChange={(e) => upd('experienceYears', e.target.value)} />
                  {user?.role === 'staff' && <Input label="Skills (comma separated)" value={form.staffSkills} onChange={(e) => upd('staffSkills', e.target.value)} placeholder="plumbing, electrical" />}
                </>
              )}
              <Textarea label="About you" rows={3} value={form.bio} onChange={(e) => upd('bio', e.target.value)} containerClassName="sm:col-span-2" placeholder="Tell clients and neighbours a little about yourself." />
            </div>

            <div className="border-t border-navy-100 pt-5">
              <p className="mb-3 flex items-center gap-2 text-sm font-bold text-navy-900"><MapPin className="h-4 w-4 text-brand-600" />Mailing address</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Address line 1" value={form.address.line1} onChange={(e) => updAddress('line1', e.target.value)} containerClassName="sm:col-span-2" />
                <Input label="City" value={form.address.city} onChange={(e) => updAddress('city', e.target.value)} />
                <Select label="State" options={STATES.map((s) => ({ value: s, label: s }))} value={form.address.state} onChange={(e) => updAddress('state', e.target.value)} />
                <Input label="PIN code" value={form.address.zip} onChange={(e) => updAddress('zip', e.target.value)} />
              </div>
            </div>

            <div className="border-t border-navy-100 pt-5">
              <p className="mb-3 flex items-center gap-2 text-sm font-bold text-navy-900"><Briefcase className="h-4 w-4 text-brand-600" />Notifications</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-navy-100 p-3">
                  <Toggle checked={form.preferences.emailNotifications} onChange={(v) => updPref('emailNotifications', v)} label="Email notifications" description="Lease, payment and maintenance updates" />
                </div>
                <div className="rounded-xl border border-navy-100 p-3">
                  <Toggle checked={form.preferences.pushNotifications} onChange={(v) => updPref('pushNotifications', v)} label="In-app notifications" description="Real-time alerts while you are signed in" />
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-navy-100 pt-4">
              <Button icon={Save} onClick={saveProfile} loading={saving === 'profile'}>Save changes</Button>
            </div>
          </div>
        )}

        {tab === 'security' && (
          <form onSubmit={changePassword} className="max-w-xl space-y-4 p-5">
            <Alert tone="info" icon={ShieldCheck} title="Password requirements">
              Use at least 8 characters with uppercase, lowercase and a number. Never reuse a password from another site.
            </Alert>
            {passwordError && <Alert tone="error" title="Could not change password">{passwordError}</Alert>}
            <Input label="Current password" type="password" required value={password.currentPassword} onChange={(e) => setPassword((p) => ({ ...p, currentPassword: e.target.value }))} autoComplete="current-password" />
            <Input label="New password" type="password" required value={password.newPassword} onChange={(e) => setPassword((p) => ({ ...p, newPassword: e.target.value }))} autoComplete="new-password" />
            <Input label="Confirm new password" type="password" required value={password.confirmPassword} onChange={(e) => setPassword((p) => ({ ...p, confirmPassword: e.target.value }))} autoComplete="new-password" />
            <Button type="submit" icon={KeyRound} loading={saving === 'password'}>Update password</Button>
            <div className="border-t border-navy-100 pt-4">
              <InfoRow label="Email address" value={user?.email} icon={MailCheck} />
              <InfoRow label="Last sign-in" value={formatDate(user?.lastLoginAt || user?.updatedAt)} icon={BadgeCheck} />
              <InfoRow label="Role" value={titleCase(user?.role)} icon={User} />
            </div>
          </form>
        )}

        {tab === 'documents' && (
          <div className="space-y-4 p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-navy-900">Verification documents</p>
                <p className="text-xs text-navy-500">Identity, address, income and agreement files you have uploaded.</p>
              </div>
              <Button size="sm" icon={UploadCloud} onClick={() => { setUploadOpen(true); setUpload({ name: '', type: 'id_proof', file: null }); }}>Upload document</Button>
            </div>

            {docsLoading ? (
              <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-16 rounded-xl" />)}</div>
            ) : documents.length === 0 ? (
              <EmptyState icon={FileText} title="No documents uploaded" description="Upload identity or proof documents so admins and counterparties can verify your account." action={<Button size="sm" icon={UploadCloud} onClick={() => setUploadOpen(true)}>Upload your first document</Button>} />
            ) : (
              <div className="divide-y divide-navy-100 rounded-xl border border-navy-100">
                {documents.map((doc) => (
                  <div key={doc._id} className="flex flex-wrap items-center gap-3 p-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-600"><FileText className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-bold text-navy-900">{doc.name}</p>
                      <p className="text-[10px] text-navy-500">{DOC_TYPES.find((d) => d.value === doc.type)?.label || titleCase(doc.type)} · {formatNumber(doc.size / 1024)} KB · {formatDate(doc.createdAt)}</p>
                    </div>
                    {doc.verified ? <Badge tone="emerald" size="sm">verified</Badge> : <Badge tone="slate" size="sm">uploaded</Badge>}
                    <Button href={doc.url} target="_blank" rel="noreferrer" variant="ghost" size="xs" icon={ExternalLink}>Open</Button>
                    <Button variant="ghost" size="xs" icon={Trash2} className="text-rose-600 hover:bg-rose-50" onClick={() => setDeletingDoc(doc)}>Delete</Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload a document"
        description="PDF, JPG or PNG up to 5 MB. Stored securely with your account."
        footer={<><Button variant="outline" onClick={() => setUploadOpen(false)}>Cancel</Button><Button icon={UploadCloud} onClick={submitDocument} loading={saving === 'document'}>Upload</Button></>}
      >
        <div className="space-y-4">
          <Input label="Display name" value={upload.name} onChange={(e) => setUpload((u) => ({ ...u, name: e.target.value }))} placeholder="e.g. Aadhaar card" />
          <Select label="Document type" options={DOC_TYPES} value={upload.type} onChange={(e) => setUpload((u) => ({ ...u, type: e.target.value }))} />
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-navy-200 px-4 py-8 text-center transition hover:border-brand-400 hover:bg-brand-50/40">
            <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={(e) => setUpload((u) => ({ ...u, file: e.target.files?.[0] || null }))} />
            <UploadCloud className="h-8 w-8 text-brand-500" />
            <span className="text-sm font-semibold text-navy-800">{upload.file ? upload.file.name : 'Choose a file'}</span>
            <span className="text-[11px] text-navy-500">PDF, JPG or PNG · max 5 MB</span>
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingDoc)}
        onClose={() => setDeletingDoc(null)}
        onConfirm={deleteDocument}
        loading={saving === 'delete-doc'}
        title="Delete this document?"
        confirmLabel="Delete document"
        description={`“${deletingDoc?.name}” will be removed permanently from your account.`}
      />
    </div>
  );
}
