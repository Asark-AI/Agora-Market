'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bike, ChevronLeft, ChevronRight, CircleAlert, FileCheck2, RefreshCw, Search, Settings2, Users } from 'lucide-react';
import { Button } from '@/app/super/components/ui/button';
import { Card, CardContent } from '@/app/super/components/ui/card';
import { Input } from '@/app/super/components/ui/input';
import { Skeleton } from '@/app/super/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/super/components/ui/select';

type RiderRecord = {
  id: string;
  name: string;
  phone: string;
  vehicleType: string;
  vehicleRegistration: string;
  status: string;
  documentVerificationStatus: string;
  accountStatus: string;
  serviceZone: string | null;
  submittedAt: string | null;
  updatedAt: string | null;
};

type Requirement = { id: string; label: string; required: boolean; enabled: boolean };
type Counts = { total: number; pending: number; changesRequested: number; approved: number; rejected: number; suspended: number };

const statusLabel = (status: string) => status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const dateLabel = (value: string | null) => value ? new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium' }).format(new Date(value)) : '—';

function SummaryCard({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Users }) {
  return <Card className="border-[#2c2c2c] bg-[#171717] text-white"><CardContent className="flex items-center justify-between gap-4 p-5"><div><p className="text-sm text-neutral-400">{label}</p><p className="mt-2 text-3xl font-semibold text-[#d7b66a]">{value.toLocaleString()}</p></div><Icon className="size-5 text-[#d7b66a]" /></CardContent></Card>;
}

export default function RiderDirectoryPage() {
  const [records, setRecords] = useState<RiderRecord[]>([]);
  const [counts, setCounts] = useState<Counts>({ total: 0, pending: 0, changesRequested: 0, approved: 0, rejected: 0, suspended: 0 });
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingRequirements, setSavingRequirements] = useState(false);
  const [error, setError] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [applicationStatus, setApplicationStatus] = useState('all');
  const [verificationStatus, setVerificationStatus] = useState('all');
  const [accountStatus, setAccountStatus] = useState('all');
  const [cursor, setCursor] = useState<string | null>(null);
  const [cursorHistory, setCursorHistory] = useState<Array<string | null>>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [requirementsError, setRequirementsError] = useState('');
  const [requirementsSaved, setRequirementsSaved] = useState(false);

  const refreshRequirements = useCallback(async () => {
    const response = await fetch('/api/super-admin/riders/config');
    const data = await response.json() as { requirements?: Requirement[]; error?: string };
    if (!response.ok) throw new Error(data.error || 'Unable to load document requirements.');
    setRequirements(data.requirements || []);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (search) params.set('search', search);
      if (applicationStatus !== 'all') params.set('applicationStatus', applicationStatus);
      if (verificationStatus !== 'all') params.set('verificationStatus', verificationStatus);
      if (accountStatus !== 'all') params.set('accountStatus', accountStatus);
      if (cursor) params.set('cursor', cursor);
      const [response] = await Promise.all([fetch(`/api/super-admin/riders?${params.toString()}`), refreshRequirements()]);
      const data = await response.json() as { records?: RiderRecord[]; counts?: Counts; nextCursor?: string | null; error?: string };
      if (!response.ok) throw new Error(data.error || 'Unable to load the rider directory.');
      setRecords(data.records || []);
      setCounts(data.counts || { total: 0, pending: 0, changesRequested: 0, approved: 0, rejected: 0, suspended: 0 });
      setNextCursor(data.nextCursor || null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load the rider directory.');
    } finally {
      setLoading(false);
    }
  }, [accountStatus, applicationStatus, cursor, refreshRequirements, search, verificationStatus]);

  useEffect(() => { void load(); }, [load]);

  const resetPage = () => {
    setCursor(null);
    setCursorHistory([]);
  };

  const saveRequirements = async () => {
    setSavingRequirements(true);
    setRequirementsError('');
    setRequirementsSaved(false);
    try {
      const response = await fetch('/api/super-admin/riders/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requirements }),
      });
      const data = await response.json() as { requirements?: Requirement[]; error?: string };
      if (!response.ok) throw new Error(data.error || 'Unable to save document requirements.');
      setRequirements(data.requirements || []);
      setRequirementsSaved(true);
      await load();
    } catch (saveError) {
      setRequirementsError(saveError instanceof Error ? saveError.message : 'Unable to save document requirements.');
    } finally {
      setSavingRequirements(false);
    }
  };

  const addRequirement = () => setRequirements((items) => [...items, { id: `requirement_${crypto.randomUUID().slice(0, 8)}`, label: '', required: false, enabled: true }]);

  return (
    <div className="space-y-7">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#b9974e]">People & operations</p><h1 className="mt-2 text-3xl font-semibold text-white">Rider Management</h1><p className="mt-2 text-sm text-neutral-400">Review rider applications, documents, and account status.</p></div>
        <Button onClick={() => void load()} disabled={loading} variant="outline" className="border-neutral-700 bg-[#171717] text-white"><RefreshCw className={`mr-2 size-4 ${loading ? 'animate-spin' : ''}`} />Refresh</Button>
      </header>

      <section aria-label="Rider application counts" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <SummaryCard label="Total applications" value={counts.total} icon={Users} />
        <SummaryCard label="Pending review" value={counts.pending} icon={FileCheck2} />
        <SummaryCard label="Corrections requested" value={counts.changesRequested} icon={CircleAlert} />
        <SummaryCard label="Approved riders" value={counts.approved} icon={Bike} />
        <SummaryCard label="Rejected applications" value={counts.rejected} icon={CircleAlert} />
        <SummaryCard label="Suspended riders" value={counts.suspended} icon={CircleAlert} />
      </section>

      <section className="rounded-xl border border-[#2c2c2c] bg-[#171717] p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <form onSubmit={(event) => { event.preventDefault(); setSearch(searchDraft.trim()); resetPage(); }} className="relative sm:col-span-2">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-500" />
            <Input value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} placeholder="Search rider name, ID, or phone prefix" aria-label="Search rider directory" className="border-neutral-700 bg-[#101010] pl-9 text-white placeholder:text-neutral-500" />
          </form>
          <Select value={applicationStatus} onValueChange={(value) => { setApplicationStatus(value); resetPage(); }}><SelectTrigger aria-label="Filter application status" className="border-neutral-700 bg-[#101010] text-white"><SelectValue placeholder="Application status" /></SelectTrigger><SelectContent><SelectItem value="all">All application statuses</SelectItem>{['pending', 'under_review', 'changes_requested', 'approved', 'rejected', 'suspended'].map((item) => <SelectItem key={item} value={item}>{statusLabel(item)}</SelectItem>)}</SelectContent></Select>
          <Select value={verificationStatus} onValueChange={(value) => { setVerificationStatus(value); resetPage(); }}><SelectTrigger aria-label="Filter document verification" className="border-neutral-700 bg-[#101010] text-white"><SelectValue placeholder="Document verification" /></SelectTrigger><SelectContent><SelectItem value="all">All document statuses</SelectItem>{['unconfigured', 'under_review', 'incomplete', 'verified'].map((item) => <SelectItem key={item} value={item}>{statusLabel(item)}</SelectItem>)}</SelectContent></Select>
          <Select value={accountStatus} onValueChange={(value) => { setAccountStatus(value); resetPage(); }}><SelectTrigger aria-label="Filter rider account status" className="border-neutral-700 bg-[#101010] text-white"><SelectValue placeholder="Account status" /></SelectTrigger><SelectContent><SelectItem value="all">All account statuses</SelectItem>{['pending', 'active', 'inactive', 'suspended'].map((item) => <SelectItem key={item} value={item}>{statusLabel(item)}</SelectItem>)}</SelectContent></Select>
        </div>
        {error && <div role="alert" className="mt-4 flex flex-col gap-3 rounded-lg border border-red-900/70 bg-red-950/40 p-3 text-sm text-red-200 sm:flex-row sm:items-center sm:justify-between"><span>{error}</span><Button onClick={() => void load()} variant="outline" size="sm" className="border-red-800">Retry</Button></div>}
        {loading ? <div className="mt-4 space-y-2" aria-label="Loading rider records"><Skeleton className="h-14 bg-neutral-800" /><Skeleton className="h-14 bg-neutral-800" /><Skeleton className="h-14 bg-neutral-800" /></div> : records.length === 0 ? <div className="py-12 text-center"><Bike className="mx-auto size-8 text-neutral-500" /><p className="mt-3 font-medium text-white">No rider applications found</p><p className="mt-1 text-sm text-neutral-400">Try adjusting the search or filters.</p></div> : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-y border-neutral-800 text-xs uppercase tracking-wide text-neutral-400"><tr><th className="px-3 py-3">Rider</th><th className="px-3 py-3">Rider ID</th><th className="px-3 py-3">Applied</th><th className="px-3 py-3">Verification</th><th className="px-3 py-3">Account</th><th className="px-3 py-3">Service zone</th><th className="px-3 py-3">Details</th></tr></thead>
              <tbody className="divide-y divide-neutral-800 text-neutral-200">{records.map((rider) => <tr key={rider.id} className="hover:bg-neutral-900/70"><td className="px-3 py-3"><p className="font-medium text-white">{rider.name || 'Name not provided'}</p><p className="mt-1 text-xs text-neutral-400">{rider.phone || 'No phone provided'}</p></td><td className="px-3 py-3 font-mono text-xs">{rider.id}</td><td className="px-3 py-3">{dateLabel(rider.submittedAt)}</td><td className="px-3 py-3">{statusLabel(rider.documentVerificationStatus)}</td><td className="px-3 py-3">{statusLabel(rider.accountStatus)}</td><td className="px-3 py-3">{rider.serviceZone || 'Not configured'}</td><td className="px-3 py-3"><Button asChild size="sm" variant="outline" className="border-[#8a713b] text-[#e1c575]"><Link href={`/super/app/dashboard/riders/${encodeURIComponent(rider.id)}`}>Review</Link></Button></td></tr>)}</tbody>
            </table>
          </div>
        )}
        <div className="mt-4 flex items-center justify-between border-t border-neutral-800 pt-4 text-sm text-neutral-400">
          <span>{records.length} records on this page</span>
          <div className="flex gap-2"><Button variant="outline" size="sm" disabled={!cursorHistory.length || loading} onClick={() => { const history = [...cursorHistory]; const previous = history.pop() ?? null; setCursorHistory(history); setCursor(previous); }} className="border-neutral-700 text-white"><ChevronLeft className="mr-1 size-4" />Previous</Button><Button variant="outline" size="sm" disabled={!nextCursor || loading} onClick={() => { setCursorHistory((history) => [...history, cursor]); setCursor(nextCursor); }} className="border-neutral-700 text-white">Next<ChevronRight className="ml-1 size-4" /></Button></div>
        </div>
      </section>

      <section className="rounded-xl border border-[#2c2c2c] bg-[#171717] p-4 sm:p-5">
        <div className="flex items-start gap-3"><Settings2 className="mt-0.5 size-5 text-[#d7b66a]" /><div><h2 className="font-semibold text-white">Document verification checklist</h2><p className="mt-1 max-w-3xl text-sm text-neutral-400">No document types are mandatory by default. Configure requirements only after business/legal approval. Requirements describe administrative review, not independent identity verification.</p></div></div>
        <div className="mt-4 space-y-3">{requirements.map((requirement, index) => <div key={`${requirement.id}-${index}`} className="grid gap-3 rounded-lg border border-neutral-800 bg-[#111] p-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-center">
          <Input aria-label="Requirement label" value={requirement.label} onChange={(event) => setRequirements((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, label: event.target.value } : item))} placeholder="Business-approved document name" className="border-neutral-700 bg-[#171717] text-white" />
          <label className="flex items-center gap-2 text-sm text-neutral-300"><input type="checkbox" checked={requirement.required} onChange={(event) => setRequirements((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, required: event.target.checked } : item))} />Mandatory</label>
          <label className="flex items-center gap-2 text-sm text-neutral-300"><input type="checkbox" checked={requirement.enabled} onChange={(event) => setRequirements((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, enabled: event.target.checked } : item))} />Enabled</label>
          <Button variant="outline" size="sm" onClick={() => setRequirements((items) => items.filter((_, itemIndex) => itemIndex !== index))} className="border-neutral-700 text-neutral-300">Remove</Button>
        </div>)}</div>
        <div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" onClick={addRequirement} className="border-neutral-700 text-white">Add requirement</Button><Button onClick={() => void saveRequirements()} disabled={savingRequirements} className="bg-[#d0ad5f] text-black hover:bg-[#e0c477]">{savingRequirements ? 'Saving…' : 'Save checklist'}</Button>{requirementsSaved && <p role="status" className="self-center text-sm text-emerald-400">Checklist saved.</p>}{requirementsError && <p role="alert" className="self-center text-sm text-red-300">{requirementsError}</p>}</div>
      </section>
    </div>
  );
}
