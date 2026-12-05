import { NextResponse } from 'next/server';
import { emailOtpErrorResponse, requireEmailOtpIdentity } from '@/lib/server/email-otp-auth';
import { prepareGoogleEmailOtp } from '@/lib/server/email-otp-service';
import { trustedAppOrigin } from '@/lib/server/trusted-app-origin';

export async function POST(request: Request) {
  const origin = trustedAppOrigin(process.env.AGORA_APP_URL, process.env.NODE_ENV === 'production');
  if (!origin || request.headers.get('origin') !== origin) {
    return NextResponse.json({ error: 'This request origin is not allowed.', code: 'not_allowed' }, { status: 403 });
  }

  try {
    const identity = await requireEmailOtpIdentity(request, { allowVerified: true });
    return NextResponse.json(await prepareGoogleEmailOtp(identity.uid, identity.email));
  } catch (error) {
    return emailOtpErrorResponse(error);
  }
}
