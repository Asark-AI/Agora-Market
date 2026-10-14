'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Bike, FileText, RefreshCw, ShieldCheck, UserRound } from 'lucide-react';
import { Button } from '@/app/super/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/super/components/ui/card';
import { Skeleton } from '@/app/super/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';

type RiderDocument = {
  id: string;
  requirementId: string;
  originalName: string;
  contentType: string;
  size: number;
  status: string;
  reviewReason?: string | null;
  submittedAt: string;
};

type Requirement = { id: string; label: string; required: boolean; enabled: boolean };
type Rider = {
  id: string;
  userId: string;
  name: string;
  phone: string;
  vehicleType: string;
  vehicleRegistration: string;
  status: string;
  documentVerificationStatus: string;
  accountStatus: string;
  serviceZone?: string | null;
  submittedAt?: string | null;
  updatedAt?: string | null;
  correctionReason?: string | null;
  rejectionReason?: string | null;
  documents: RiderDocument[];
  reviewHistory: Array<{ action: string; reason?: string; adminUid?: string | null; at: string }>;
};

const titleCase = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const dateText = (value?: string | null) => value ? new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';
const badgeClass = (status: string) => status === 'approved' || status === 'accepted' || status === 'active'
  ? 'border-emerald-800 bg-emerald-950/40 text-emerald-300'
  : status === 'rejected' || status === 'suspended' || status === 'replacement_required'
    ? 'border-red-900 bg-red-950/40 text-red-300'
    : 'border-[#7d6736] bg-[#211c10] text-[#e0c474]';

export default function RiderDetailPage() {
  const params = useParams<{ uid: string }>();
  const uid = decodeURIComponent(params.uid);
  const [rider, setRider] = useState<Rider | null>(null);
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/super-admin/riders/${encodeURIComponent(uid)}`);
      const data = await response.json() as { rider?: Rider; requirements?: Requirement[]; error?: string };
      if (!response.ok) throw new Error(data.error || 'Unable to load rider details.');
      setRider(data.rider || null);
      setRequirements(data.requirements || []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load rider details.');
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => { void load(); }, [load]);

  const perform = async (action: string, extra: Record<string, string> = {}) => {
    if (reason.trim().length < 5) {
      setError('Enter a reason of at least 5 characters before recording this action.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/super-admin/riders/${encodeURIComponent(uid)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason, ...extra }),
      });
      const data = await response.json() as { rider?: Rider; error?: string };
      if (!response.ok) throw new Error(data.error || 'Unable to save rider review.');
      setRider(data.rider || rider);
      setReason('');
      setNotice('Review action recorded.');
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to save rider review.');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !rider) return <div className="space-y-4"><Skeleton className="h-10 w-64 bg-neutral-800" /><Skeleton className="h-48 bg-neutral-800" /><Skeleton className="h-72 bg-neutral-800" /></div>;
  if (!rider) return <div className="space-y-4"><Button asChild variant="outline" className="border-neutral-700 text-white"><Link href="/super/app/dashboard/riders"><ArrowLeft className="mr-2 size-4" />Rider directory</Link></Button><div role="alert" className="rounded-lg border border-red-900 bg-red-950/40 p-4 text-sm text-red-200">{error || 'Rider application not found.'}<Button onClick={() => void load()} variant="outline" size="sm" className="ml-3 border-red-800">Retry</Button></div></div>;

  const activeRequirements = requirements.filter((item) => item.enabled);
  const isAwaitingReview = ['pending', 'under_review', 'changes_requested'].includes(rider.status);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><Button asChild variant="ghost" className="-ml-3 text-neutral-300"><Link href="/super/app/dashboard/riders"><ArrowLeft className="mr-2 size-4" />Rider directory</Link></Button><h1 className="mt-2 text-3xl font-semibold text-white">{rider.name || 'Rider application'}</h1><p className="mt-1 font-mono text-xs text-neutral-400">{rider.id}</p></div>
        <Button onClick={() => void load()} disabled={loading} variant="outline" className="border-neutral-700 bg-[#171717] text-white"><RefreshCw className={`mr-2 size-4 ${loading ? 'animate-spin' : ''}`} />Refresh</Button>
      </header>
      {error && <div role="alert" className="rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-200">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-900 bg-emerald-950/30 p-3 text-sm text-emerald-300">{notice}</div>}

      <div className="grid gap-5 xl:grid-cols-[1fr_1.2fr]">
        <div className="space-y-5">
          <Card className="border-[#2c2c2c] bg-[#171717] text-white">
            <CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="size-5 text-[#d7b66a]" />Application details</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div><p className="text-xs text-neutral-400">Name</p><p className="mt-1 font-medium">{rider.name || 'Not provided'}</p></div>
              <div><p className="text-xs text-neutral-400">Phone</p><p className="mt-1 font-medium">{rider.phone || 'Not provided'}</p></div>
              <div><p className="text-xs text-neutral-400">Vehicle</p><p className="mt-1 font-medium capitalize">{rider.vehicleType || 'Not provided'}</p></div>
              <div><p className="text-xs text-neutral-400">Registration</p><p className="mt-1 font-medium">{rider.vehicleRegistration || 'Not provided'}</p></div>
              <div><p className="text-xs text-neutral-400">Application date</p><p className="mt-1 font-medium">{dateText(rider.submittedAt)}</p></div>
              <div><p className="text-xs text-neutral-400">Last updated</p><p className="mt-1 font-medium">{dateText(rider.updatedAt)}</p></div>
              <div><p className="text-xs text-neutral-400">Service zone</p><p className="mt-1 font-medium">{rider.serviceZone || 'Not configured'}</p></div>
              <div><p className="text-xs text-neutral-400">Account status</p><span className={`mt-1 inline-flex rounded-full border px-2 py-1 text-xs ${badgeClass(rider.accountStatus)}`}>{titleCase(rider.accountStatus)}</span></div>
              <div className="sm:col-span-2"><p className="text-xs text-neutral-400">Application status</p><span className={`mt-1 inline-flex rounded-full border px-2 py-1 text-xs ${badgeClass(rider.status)}`}>{titleCase(rider.status)}</span></div>
              {rider.correctionReason && <div className="sm:col-span-2"><p className="text-xs text-neutral-400">Requested corrections</p><p className="mt-1 text-sm text-[#e0c474]">{rider.correctionReason}</p></div>}
              {rider.rejectionReason && <div className="sm:col-span-2"><p className="text-xs text-neutral-400">Rejection reason</p><p className="mt-1 text-sm text-red-300">{rider.rejectionReason}</p></div>}
            </CardContent>
          </Card>

          <Card className="border-[#2c2c2c] bg-[#171717] text-white">
            <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="size-5 text-[#d7b66a]" />Administrative review</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm leading-6 text-neutral-400">Every action requires a reason and is recorded in the Super Admin audit trail. Document review is administrative review only; uploads do not represent independent identity verification.</p>
              <label htmlFor="review-reason" className="block text-sm font-medium">Review reason</label>
              <Textarea id="review-reason" value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} maxLength={500} placeholder="Enter the reason for the review decision (5–500 characters)." className="border-neutral-700 bg-[#101010] text-white placeholder:text-neutral-500" />
              <div className="flex flex-wrap gap-2">
                {isAwaitingReview && <>
                  <Button disabled={busy} onClick={() => void perform('approve')} className="bg-[#d0ad5f] text-black hover:bg-[#e0c477]">Approve</Button>
                  <Button disabled={busy} onClick={() => void perform('request_corrections')} variant="outline" className="border-[#8a713b] text-[#e0c474]">Request corrections</Button>
                  <Button disabled={busy} onClick={() => void perform('reject')} variant="destructive">Reject application</Button>
                </>}
                {rider.status === 'approved' && rider.accountStatus !== 'suspended' && <Button disabled={busy} onClick={() => void perform('suspend')} variant="destructive">Suspend rider</Button>}
                {(rider.status === 'suspended' || rider.status === 'approved') && rider.accountStatus === 'suspended' && <Button disabled={busy} onClick={() => void perform('reactivate')} className="bg-[#d0ad5f] text-black hover:bg-[#e0c477]">Reactivate rider</Button>}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="border-[#2c2c2c] bg-[#171717] text-white">
            <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="size-5 text-[#d7b66a]" />Submitted documents</CardTitle><p className="text-sm text-neutral-400">Private previews are streamed only to this authorized Super Admin session.</p></CardHeader>
            <CardContent className="space-y-4">
              {activeRequirements.length > 0 && <div className="space-y-2 rounded-lg border border-neutral-800 bg-[#111] p-3"><h3 className="text-sm font-medium">Configured checklist</h3>{activeRequirements.map((requirement) => {
                const accepted = rider.documents.some((document) => document.requirementId === requirement.id && document.status === 'accepted');
                return <div key={requirement.id} className="flex items-center justify-between gap-3 text-sm"><span className="text-neutral-300">{requirement.label}{requirement.required ? ' · required' : ' · optional'}</span><span className={accepted ? 'text-emerald-300' : 'text-amber-300'}>{accepted ? 'Accepted' : 'Outstanding'}</span></div>;
              })}</div>}
              {rider.documents.length === 0 ? <div className="rounded-lg border border-dashed border-neutral-700 p-8 text-center text-sm text-neutral-400">No documents have been submitted.</div> : rider.documents.map((document) => {
                const requirement = activeRequirements.find((item) => item.id === document.requirementId);
                return <section key={document.id} className="rounded-lg border border-neutral-800 bg-[#111] p-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="font-medium text-white">{requirement?.label || 'Supporting document'}</p><p className="mt-1 break-all text-xs text-neutral-400">{document.originalName} · {(document.size / (1024 * 1024)).toFixed(2)} MB · {dateText(document.submittedAt)}</p><span className={`mt-2 inline-flex rounded-full border px-2 py-1 text-xs ${badgeClass(document.status)}`}>{titleCase(document.status)}</span>{document.reviewReason && <p className="mt-2 text-sm text-red-300">{document.reviewReason}</p>}</div>
                    {['pending', 'rejected', 'replacement_required'].includes(document.status) && isAwaitingReview && <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => void perform('review_document', { documentId: document.id, decision: 'accepted' })} disabled={busy} className="bg-[#d0ad5f] text-black hover:bg-[#e0c477]">Accept</Button><Button size="sm" variant="outline" onClick={() => void perform('review_document', { documentId: document.id, decision: 'rejected' })} disabled={busy} className="border-red-900 text-red-300">Reject</Button><Button size="sm" variant="outline" onClick={() => void perform('review_document', { documentId: document.id, decision: 'replacement_required' })} disabled={busy} className="border-neutral-700 text-neutral-200">Replace</Button></div>}
                  </div>
                  {document.contentType.startsWith('image/') && <img src={`/api/super-admin/riders/${encodeURIComponent(uid)}/documents/${encodeURIComponent(document.id)}`} alt={`Private preview: ${requirement?.label || 'submitted document'}`} className="mt-3 max-h-[420px] w-full rounded-md border border-neutral-800 object-contain" />}
                  {document.contentType === 'application/pdf' && <iframe title={`Private preview: ${requirement?.label || 'submitted document'}`} src={`/api/super-admin/riders/${encodeURIComponent(uid)}/documents/${encodeURIComponent(document.id)}`} className="mt-3 h-[420px] w-full rounded-md border border-neutral-800 bg-white" />}
                </section>;
              })}
            </CardContent>
          </Card>
          <Card className="border-[#2c2c2c] bg-[#171717] text-white"><CardHeader><CardTitle>Review history</CardTitle></CardHeader><CardContent>{rider.reviewHistory.length === 0 ? <p className="text-sm text-neutral-400">No review history yet.</p> : <ol className="space-y-4">{[...rider.reviewHistory].reverse().map((event, index) => <li key={`${event.action}-${event.at}-${index}`} className="border-l border-[#8a713b] pl-3"><p className="text-sm font-medium">{titleCase(event.action)}</p><p className="mt-1 text-xs text-neutral-400">{dateText(event.at)}{event.adminUid ? ` · Super Admin ${event.adminUid}` : ' · Applicant'}</p>{event.reason && <p className="mt-1 text-sm text-neutral-300">{event.reason}</p>}</li>)}</ol>}</CardContent></Card>
        </div>
      </div>
    </div>
  );
}
