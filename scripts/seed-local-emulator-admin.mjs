import dotenv from 'dotenv';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

dotenv.config({ path: '.env.local' });

const projectId = 'demo-agora-local';

function isLoopbackEmulator(host, port) {
  return /^(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(host)
    && host.endsWith(`:${port}`);
}

async function main() {
  if (process.env.NODE_ENV === 'production'
    || process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== 'true') {
    throw new Error('Local admin seeding is allowed only with NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true outside production.');
  }

  const authEmulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
  const firestoreEmulatorHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8082';
  const storageEmulatorHost = process.env.FIREBASE_STORAGE_EMULATOR_HOST || '127.0.0.1:9199';
  if (!isLoopbackEmulator(authEmulatorHost, 9099)
    || !isLoopbackEmulator(firestoreEmulatorHost, 8082)
    || !isLoopbackEmulator(storageEmulatorHost, 9199)) {
    throw new Error('Refusing to seed users unless Auth, Firestore, and Storage emulator hosts are local loopback addresses on ports 9099, 8082, and 9199.');
  }

  const email = process.env.LOCAL_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.LOCAL_ADMIN_PASSWORD;
  if (!email) {
    throw new Error('Set LOCAL_ADMIN_EMAIL in .env.local to the account created in the Auth Emulator.');
  }
  if (password && password.length < 12) {
    throw new Error('If set, LOCAL_ADMIN_PASSWORD must be at least 12 characters.');
  }

  process.env.FIREBASE_AUTH_EMULATOR_HOST = authEmulatorHost;
  process.env.FIRESTORE_EMULATOR_HOST = firestoreEmulatorHost;
  process.env.FIREBASE_STORAGE_EMULATOR_HOST = storageEmulatorHost;
  const app = initializeApp({ projectId });
  const auth = getAuth(app);

  let user;
  try {
    user = await auth.getUserByEmail(email);
    user = await auth.updateUser(user.uid, {
      email,
      ...(password ? { password } : {}),
      emailVerified: true,
      disabled: false,
    });
  } catch (error) {
    if (!(error instanceof Error) || !('code' in error) || error.code !== 'auth/user-not-found') {
      throw error;
    }
    if (!password) {
      throw new Error('Create this account in the Auth Emulator UI first, or set LOCAL_ADMIN_PASSWORD locally.');
    }
    user = await auth.createUser({
      email,
      password,
      emailVerified: true,
    });
  }

  const claims = { ...user.customClaims, role: 'super_admin' };
  delete claims.superAdmin;
  await auth.setCustomUserClaims(user.uid, claims);

  await getFirestore(app).collection('staff').doc('local-sample').set({
    id: 'local-sample',
    name: 'Sample Team Member',
    email: 'staff@example.test',
    department: 'Customer Service',
    role: 'Agent',
    joinedDate: new Date().toISOString(),
    status: 'Active',
    avatar: { src: '', hint: 'sample staff member' },
  });

  console.log(`Local Super Admin emulator user is ready: ${email}`);
  console.log('Use the local emulator password configured for this test account to sign in at /admin/sign-in.');
  console.log(`Emulator project: ${projectId}; no live Firebase project was changed.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
