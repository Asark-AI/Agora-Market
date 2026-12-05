import { NextResponse } from 'next/server';
import { getAdminAuth } from '@/lib/firebase-admin';
import { EmailOtpRequestError, emailOtpErrorResponse, requireEmailOtpIdentity } from '@/lib/server/email-otp-auth';
import { issueEmailOtp } from '@/lib/server/email-otp-service';
import { trustedAppOrigin } from '@/lib/server/trusted-app-origin';

export async function POST(request: Request) {
  const origin = trustedAppOrigin(process.env.AGORA_APP_URL, process.env.NODE_ENV === 'production');
  if (!origin || request.headers.get('origin') !== origin) {
    return NextResponse.json({ error: 'This request origin is not allowed.', code: 'not_allowed' }, { status: 403 });
  }

  try {
    const identity = await requireEmailOtpIdentity(request);
    const adminAuth = getAdminAuth();
    const user = await adminAuth.getUser(identity.uid);
    if (user.customClaims?.agora_email_otp_required !== true) {
      await adminAuth.setCustomUserClaims(identity.uid, {
        ...user.customClaims,
        agora_email_otp_required: true,
        agora_email_otp_verified: false,
      });
    }

    const challenge = await issueEmailOtp(identity.uid, identity.email);
    return NextResponse.json({ ok: true, ...challenge });
  } catch (error) {
    if (error instanceof EmailOtpRequestError && error.status >= 500) {
      return emailOtpErrorResponse(new EmailOtpRequestError(
        error.message,
        error.status,
        error.code,
        error.retryAfterSeconds,
        true,
      ));
    }
    return emailOtpErrorResponse(error);
  }
}
