'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bike, CheckCircle2, Clock3, FileText, MapPin, ShieldAlert, Trash2, UserRound } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import type { CapabilityStatus, RiderProfile } from '@/lib/types';
import { DemoRiderWorkspace } from '@/components/delivery/demo-rider-workspace';

type RiderApiProfile = Pick<RiderProfile, 'userId' | 'status' | 'riderType' | 'storeId' | 'isOnline' | 'vehicleType' | 'vehicleRegistration' | 'ratingAverage' | 'completedDeliveries'> & {
  phone?: string;
  name?: string;
  documentVerificationStatus?: string;
  accountStatus?: string;
  correctionReason?: string | null;
  rejectionReason?: string | null;
  documents?: Array<{ id: string; requirementId: string; originalName: string; contentType: string; size: number; status: string; reviewReason?: string | null }>;
};
type RiderRequirement = { id: string; label: string; required: boolean; enabled: boolean };

const statusCopy: Record<CapabilityStatus, { title: string; description: string }> = {
  pending: { title: 'Application submitted', description: 'Agora is reviewing your rider application. Delivery controls will appear after approval.' },
  under_review: { title: 'Application under review', description: 'Your rider details are being checked. We will update this space when a decision is made.' },
  changes_requested: { title: 'Updates requested', description: 'Please review the requested changes, update your application or documents, then resubmit for review.' },
  approved: { title: 'Rider account approved', description: 'You can accept deliveries when you are online.' },
  rejected: { title: 'Application needs attention', description: 'Your previous application was not approved. You can submit updated details below.' },
  suspended: { title: 'Rider account suspended', description: 'Availability is disabled while your account is suspended. Contact Agora support for help.' },
  deactivated: { title: 'Rider account deactivated', description: 'This rider account is no longer active.' },
};

export default function RiderPage() {
  const { user, firebaseUser, loading } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [isDemo, setIsDemo] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);
  const [profile, setProfile] = useState<RiderApiProfile | null>(null);
  const [requirements, setRequirements] = useState<RiderRequirement[]>([]);
  const [uploadRequirement, setUploadRequirement] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [pageLoading, setPageLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [vehicleType, setVehicleType] = useState('motorcycle');
  const [vehicleRegistration, setVehicleRegistration] = useState('');

  useEffect(() => {
    setIsDemo(new URLSearchParams(window.location.search).get('demo') === '1');
    setHasMounted(true);
  }, []);

  const getToken = async () => {
    if (!firebaseUser) throw new Error('Please sign in again.');
    return firebaseUser.getIdToken();
  };

  const loadProfile = async () => {
    if (!firebaseUser) return;
    setPageLoading(true);
    try {
      const token = await getToken();
      const response = await fetch('/api/rider/profile', { headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json() as { profile?: RiderApiProfile; requirements?: RiderRequirement[]; error?: string };
      if (!response.ok) throw new Error(data.error || 'Unable to load rider access.');
      setProfile(data.profile || null);
      setRequirements(data.requirements || []);
      setName(data.profile?.name || user?.name || '');
      setPhone(data.profile?.phone || user?.phone || '');
      setVehicleType(data.profile?.vehicleType || 'motorcycle');
      setVehicleRegistration(data.profile?.vehicleRegistration || '');
    } catch (error) {
      toast({ variant: 'destructive', title: 'Unable to load Rider Center', description: error instanceof Error ? error.message : 'Please try again.' });
    } finally {
      setPageLoading(false);
    }
  };

  useEffect(() => {
    if (hasMounted && !isDemo && !loading && !user) router.replace('/sign-in');
  }, [hasMounted, isDemo, loading, router, user]);

  useEffect(() => {
    if (!isDemo && firebaseUser) void loadProfile();
  }, [firebaseUser, isDemo]);

  const submitApplication = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    try {
      const token = await getToken();
      const response = await fetch('/api/rider/profile', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, vehicleType, vehicleRegistration, declarationAccepted }),
      });
      const data = await response.json() as { profile?: RiderApiProfile; error?: string };
      if (!response.ok) throw new Error(data.error || 'Unable to submit application.');
      setProfile(data.profile || null);
      toast({ title: 'Application submitted', description: 'Agora will review your rider details.' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Application not submitted', description: error instanceof Error ? error.message : 'Please try again.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const uploadDocument = async (file: File | undefined) => {
    if (!file || !firebaseUser) return;
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type) || file.size < 1 || file.size > 4 * 1024 * 1024) {
      setUploadError('Choose a PDF, JPEG, PNG, or WebP file up to 4 MB.');
      return;
    }
    if (!uploadRequirement) {
      setUploadError('Select a document category first.');
      return;
    }
    setUploadError('');
    setUploadProgress(0);
    try {
      const token = await getToken();
      const form = new FormData();
      form.set('requirementId', uploadRequirement);
      form.set('file', file, file.name);
      const result = await new Promise<{ status: number; body: string }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/rider/documents');
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) setUploadProgress(Math.round(event.loaded / event.total * 100));
        };
        xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
        xhr.onerror = () => reject(new Error('Document upload failed. Check your connection and retry.'));
        xhr.send(form);
      });
      const data = JSON.parse(result.body) as { profile?: RiderApiProfile; error?: string };
      if (result.status < 200 || result.status >= 300) throw new Error(data.error || 'Unable to register the uploaded document.');
      setProfile(data.profile || null);
      setUploadError('');
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Document upload failed. Please retry.');
    } finally {
      setUploadProgress(null);
    }
  };

  const removeDocument = async (documentId: string) => {
    setUploadError('');
    try {
      const token = await getToken();
      const response = await fetch('/api/rider/documents', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || 'Unable to remove document.');
      await loadProfile();
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Unable to remove document.');
    }
  };

  const downloadDocument = async (document: NonNullable<RiderApiProfile['documents']>[number]) => {
    try {
      const token = await getToken();
      const response = await fetch(`/api/rider/documents/${encodeURIComponent(document.id)}`, {
        headers: { Authorization: 'Bearer ' + token },
      });
      if (!response.ok) {
        const data = await response.json() as { error?: string };
        throw new Error(data.error || 'Unable to download document.');
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = window.document.createElement('a');
      link.href = objectUrl;
      link.download = document.originalName;
      link.rel = 'noopener noreferrer';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (error) {
      toast({ variant: 'destructive', title: 'Document unavailable', description: error instanceof Error ? error.message : 'Please try again.' });
    }
  };

  const toggleAvailability = async () => {
    if (!profile || profile.status !== 'approved') return;
    setIsSubmitting(true);
    try {
      const token = await getToken();
      const response = await fetch('/api/rider/profile', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ isOnline: !profile.isOnline }),
      });
      const data = await response.json() as { profile?: RiderApiProfile; error?: string };
      if (!response.ok) throw new Error(data.error || 'Unable to update availability.');
      setProfile(data.profile || null);
    } catch (error) {
      toast({ variant: 'destructive', title: 'Availability not updated', description: error instanceof Error ? error.message : 'Please try again.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!hasMounted) return <div className="mx-auto max-w-2xl space-y-4 p-4 sm:p-8"><Skeleton className="h-8 w-48" /><Skeleton className="h-40 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (isDemo) return <DemoRiderWorkspace />;
  if (loading || pageLoading) {
    return <div className="mx-auto max-w-2xl space-y-4 p-4 sm:p-8"><Skeleton className="h-8 w-48" /><Skeleton className="h-40 w-full" /><Skeleton className="h-64 w-full" /></div>;
  }
  if (!user) return null;

  const status = profile?.accountStatus === 'suspended' ? 'suspended' : profile?.status;
  const copy = status ? statusCopy[status] : null;

  return (
    <main className="min-h-screen bg-muted/30 px-4 py-6 sm:px-8 sm:py-10">
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-muted-foreground">Agora</p>
            <h1 className="text-2xl font-semibold tracking-tight">Rider Center</h1>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-full border bg-background"><UserRound className="size-5 text-muted-foreground" /></div>
        </header>

        {(!profile || profile.status === 'rejected' || profile.status === 'changes_requested') && (
          <section className="rounded-xl border bg-background p-5 shadow-sm sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Bike className="size-5" /></div>
              <div><h2 className="font-semibold">{profile ? 'Update your application' : 'Apply to deliver with Agora'}</h2><p className="mt-1 text-sm text-muted-foreground">Use your existing Agora account. We&apos;ll review your details before enabling delivery work.</p></div>
            </div>
            <form onSubmit={submitApplication} className="mt-6 space-y-4">
              <div className="space-y-2"><Label htmlFor="rider-full-name">Full name</Label><Input id="rider-full-name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required /></div>
              <div className="space-y-2"><Label htmlFor="rider-phone">Phone number</Label><Input id="rider-phone" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="024 000 0000" required /></div>
              <div className="space-y-2"><Label>Vehicle type</Label><Select value={vehicleType} onValueChange={setVehicleType}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="motorcycle">Motorcycle</SelectItem><SelectItem value="car">Car</SelectItem><SelectItem value="van">Van</SelectItem><SelectItem value="bicycle">Bicycle</SelectItem><SelectItem value="other">Other</SelectItem></SelectContent></Select></div>
              <div className="space-y-2"><Label htmlFor="vehicle-registration">Vehicle registration</Label><Input id="vehicle-registration" value={vehicleRegistration} onChange={(event) => setVehicleRegistration(event.target.value)} placeholder="AS 1234-24" required /></div>
              <label htmlFor="rider-declaration" className="flex items-start gap-3 rounded-lg border p-3 text-sm leading-5 text-muted-foreground"><input id="rider-declaration" type="checkbox" checked={declarationAccepted} onChange={(event) => setDeclarationAccepted(event.target.checked)} required className="mt-1 size-4 shrink-0 accent-primary" /><span>I confirm that the application information is accurate and consent to Agora’s administrative review of my application and submitted documents.</span></label>
              <Button type="submit" disabled={isSubmitting} className="w-full">{isSubmitting ? 'Submitting...' : profile ? 'Resubmit application' : 'Submit rider application'}</Button>
            </form>
          </section>
        )}

        {profile && copy && (
          <>
            <section className="rounded-xl border bg-background p-5 shadow-sm sm:p-6">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">{status === 'approved' ? <CheckCircle2 className="size-5" /> : status === 'pending' || status === 'under_review' ? <Clock3 className="size-5" /> : <ShieldAlert className="size-5" />}</div>
                <div><h2 className="font-semibold">{copy.title}</h2><p className="mt-1 text-sm text-muted-foreground">{copy.description}</p></div>
              </div>
            </section>

            {status === 'approved' && profile.accountStatus !== 'suspended' && (
              <section className="rounded-xl border bg-background p-5 shadow-sm sm:p-6">
                <div className="flex items-center justify-between gap-4"><div><p className="text-sm text-muted-foreground">Availability</p><p className="mt-1 text-xl font-semibold">{profile.isOnline ? "You're online" : "You're offline"}</p></div><span className={`size-3 rounded-full ${profile.isOnline ? 'bg-emerald-500' : 'bg-muted-foreground/40'}`} /></div>
                <Button onClick={toggleAvailability} disabled={isSubmitting} variant={profile.isOnline ? 'outline' : 'default'} className="mt-5 h-12 w-full">{isSubmitting ? 'Updating...' : profile.isOnline ? 'Go offline' : 'Go online'}</Button>
                <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><MapPin className="size-3.5" /> Location and delivery requests activate only while you are online.</p>
              </section>
            )}

          </>
        )}

        {profile && (
          <section className="rounded-xl border bg-background p-5 shadow-sm sm:p-6">
            <div className="flex items-start gap-3"><div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary"><FileText className="size-5" /></div><div><h2 className="font-semibold">Application documents</h2><p className="mt-1 text-sm text-muted-foreground">Uploaded files remain private. An upload is not verification; an administrator must review it.</p></div></div>
            {profile.correctionReason && <div className="mt-4 rounded-lg border border-amber-300/40 bg-amber-50 p-3 text-sm text-amber-900"><strong>Requested update:</strong> {profile.correctionReason}</div>}
            {profile.rejectionReason && <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><strong>Review outcome:</strong> {profile.rejectionReason}</div>}
            <p className="mt-4 text-xs text-muted-foreground">Document review status: {profile.documentVerificationStatus?.replaceAll('_', ' ') || 'not configured'}</p>
            {profile.documents?.length ? <ul className="mt-3 space-y-2">{profile.documents.map((document) => {
              const requirement = requirements.find((item) => item.id === document.requirementId);
              return <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"><span className="min-w-0"><span className="block font-medium">{requirement?.label || 'Supporting document'}</span><span className="block break-all text-xs text-muted-foreground">{document.originalName} · {(document.size / (1024 * 1024)).toFixed(2)} MB</span>{document.reviewReason && <span className="mt-1 block text-xs text-destructive">{document.reviewReason}</span>}</span><span className="capitalize text-xs">{document.status.replaceAll('_', ' ')}</span><div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => void downloadDocument(document)} disabled={uploadProgress !== null}>Download</Button>{['pending', 'rejected', 'replacement_required'].includes(document.status) && ['pending', 'rejected', 'changes_requested'].includes(profile.status) && <Button type="button" size="sm" variant="outline" onClick={() => void removeDocument(document.id)} disabled={uploadProgress !== null}><Trash2 className="mr-1 size-3.5" />Remove</Button>}</div></li>;
            })}</ul> : <p className="mt-3 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No documents uploaded yet. No document types are mandatory until configured by Agora.</p>}
            {['pending', 'rejected', 'changes_requested'].includes(profile.status) && <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div className="space-y-2"><Label htmlFor="rider-document-requirement">Document category</Label><Select value={uploadRequirement} onValueChange={setUploadRequirement}><SelectTrigger id="rider-document-requirement"><SelectValue placeholder="Choose a category" /></SelectTrigger><SelectContent>{requirements.filter((item) => item.enabled).map((item) => <SelectItem key={item.id} value={item.id}>{item.label}{item.required ? ' (required)' : ''}</SelectItem>)}<SelectItem value="supporting_document">Supporting document</SelectItem></SelectContent></Select></div>
              <div className="space-y-2"><Label htmlFor="rider-document">File (PDF, JPEG, PNG, WebP; max 4 MB)</Label><Input id="rider-document" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" disabled={uploadProgress !== null} onChange={(event) => { void uploadDocument(event.target.files?.[0]); event.currentTarget.value = ''; }} /></div>
              {uploadProgress !== null && <div className="text-sm text-muted-foreground sm:pb-2" role="status">Uploading… {uploadProgress}%</div>}
            </div>}
            {uploadError && <p role="alert" className="mt-3 text-sm text-destructive">{uploadError}</p>}
          </section>
        )}
      </div>
    </main>
  );
}
