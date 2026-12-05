import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Check, ShieldCheck } from 'lucide-react';
import { AppLogo } from '@/components/app-logo';
import { getAdminDb } from '@/lib/firebase-admin';
import { verifyMarketplaceSession } from '@/lib/server/admin-auth';

export default async function VerificationSuccessPage() {
  const identity = await verifyMarketplaceSession();
  if (!identity) redirect('/sign-in');

  const sellerSnapshot = await getAdminDb()
    .collection('sellers')
    .where('userId', '==', identity.uid)
    .limit(1)
    .get();
  const seller = sellerSnapshot.docs[0]?.data();
  const destination = seller
    ? ['approved', 'active'].includes(String(seller.status)) ? '/dashboard' : '/seller/application-status'
    : '/';

  return (
    <main className="flex min-h-[100svh] items-center justify-center bg-[#090c0d] px-4 py-8 text-[#f4efe5]">
      <section className="w-full max-w-lg rounded-2xl border border-[#292e2b] bg-[#111514] p-6 text-center shadow-[0_24px_70px_rgba(0,0,0,0.28)] sm:p-10">
        <div className="mx-auto mb-7 flex size-16 items-center justify-center rounded-2xl border border-[#80643a] bg-[#171817] text-[#e5bd70]">
          <AppLogo className="size-10" />
        </div>
        <div className="mx-auto mb-5 flex size-12 items-center justify-center rounded-full border border-[#8b754a] bg-[#252116] text-[#e4c477]">
          <Check className="size-6" aria-hidden="true" />
        </div>
        <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#d9b469]">Verification complete</p>
        <h1 className="font-headline text-3xl font-semibold tracking-[-0.02em] text-[#f6f1e7]">You’re ready for Agora</h1>
        <p className="mx-auto mt-4 max-w-sm text-sm leading-6 text-[#b9bbb3]">
          Your email has been verified and your secure session is active.
        </p>
        <p className="mt-6 inline-flex items-center gap-2 text-xs font-medium text-[#c5c6bd]">
          <ShieldCheck className="size-4 text-[#d9b469]" aria-hidden="true" />
          Your account is protected
        </p>
        <Link href={destination} className="mt-8 flex min-h-12 w-full items-center justify-center rounded-xl bg-[#d7b76b] px-5 text-sm font-semibold text-[#17150f] transition-colors hover:bg-[#e5c77e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0d99c] motion-reduce:transition-none">
          Continue to Agora
        </Link>
      </section>
    </main>
  );
}
