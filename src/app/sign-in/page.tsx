
'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { EmailVerificationRequiredError, useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { AuthShell } from '@/components/auth-shell';
import { AuthFormSkeleton } from '@/components/auth-form-skeleton';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { GoogleMark } from '@/components/google-mark';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email address.' }),
  password: z.string().min(1, { message: 'Password is required.' }),
});

type FormValues = z.infer<typeof formSchema>;

export default function SignInPage() {
  const { logIn, signInWithGoogle, user, firebaseUser, loading, seller, logOut } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isFormLoading, setIsFormLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const hasRouted = useRef(false);

  useEffect(() => {
    if (searchParams.has('email') || searchParams.has('password')) {
      router.replace('/sign-in');
    }
  }, [router, searchParams]);

  useEffect(() => {
    if (searchParams.get('error') === 'client-required') {
      setAuthError('Sign-in did not initialize. Reload this page and try again.');
    }
  }, [searchParams]);
  
  useEffect(() => {
    if (loading) return;

    if (user && !hasRouted.current) {
      hasRouted.current = true;
      let active = true;
      const routeUser = async () => {
        let isSuperAdmin = false;
        let secureSessionReady = false;
        try {
          if (!firebaseUser) {
            throw new Error('Authentication is unavailable.');
          }
          await firebaseUser.reload();
          const token = await firebaseUser.getIdTokenResult(true);
          isSuperAdmin = token?.claims.role === 'super_admin' || token?.claims.superAdmin === true;
          if (isSuperAdmin) {
            await logOut();
            if (active) router.replace('/admin/sign-in');
            return;
          }
          if (!firebaseUser.emailVerified) {
            try {
              const response = await fetch('/api/auth/session', { method: 'DELETE' });
              if (!response.ok) console.error('The unverified session could not be cleared.');
            } catch (error) {
              console.error('The unverified session could not be cleared.', error);
            }
            if (active) {
              router.replace(`/sign-up/verify?email=${encodeURIComponent(firebaseUser.email || '')}&send=needed`);
            }
            return;
          }
          const idToken = await firebaseUser?.getIdToken();
          if (idToken) {
            const sessionResponse = await fetch('/api/auth/session', {
              method: 'POST',
              headers: { Authorization: `Bearer ${idToken}` },
            });
            secureSessionReady = sessionResponse.ok;
          }
        } catch (error) {
          console.warn('Unable to check admin claims after sign in:', error);
        }

        if (active) {
          if (!secureSessionReady) {
            setAuthError('Your secure session could not be created. Please sign in again.');
            hasRouted.current = false;
            return;
          }
          router.replace(seller && ['approved', 'active'].includes(seller.status)
            ? '/dashboard'
            : seller ? '/seller/application-status' : '/');
        }
      };

      void routeUser();
      return () => { active = false; };
    }
  }, [user, firebaseUser, seller, loading, router, searchParams, logOut]);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: FormValues) => {
    setIsFormLoading(true);
    setAuthError('');
    try {
      await logIn(data.email, data.password);
      toast({ title: 'Logged In Successfully!' });
      // navigation handled by effect when auth state settles
    } catch (error: any) {
      if (error instanceof EmailVerificationRequiredError) {
        router.replace(`/sign-up/verify?email=${encodeURIComponent(error.email)}&send=needed`);
        return;
      }
      const message = error instanceof Error ? error.message : 'Unable to sign in. Please try again.';
      setAuthError(message);
      toast({ variant: 'destructive', title: 'Login Failed', description: message });
    } finally {
      setIsFormLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    try {
      await signInWithGoogle();
      toast({ title: "Logged In Successfully!" });
      // navigation handled by effect when auth state settles
    } catch (error: any) {
      if (error instanceof EmailVerificationRequiredError) {
        router.replace(`/sign-up/verify?email=${encodeURIComponent(error.email)}&send=needed`);
        return;
      }
      toast({
        variant: "destructive",
        title: "Google Sign-In Failed",
        description: error.code === 'auth/popup-closed-by-user' ? 'The sign-in popup was closed.' : error.message,
      });
    } finally {
      setIsGoogleLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Sign in to Agora"
      description="Shop, track your orders and manage your account."
      alternateHref="/sign-up"
      alternateLabel="Create an account"
      alternatePrompt="New to Agora?"
      browseHref="/"
    >
      {loading || isFormLoading || isGoogleLoading ? (
        <AuthFormSkeleton
          fieldCount={2}
          socialLogin
          statusText={
            loading
              ? 'Checking your secure session...'
              : isGoogleLoading
                ? 'Connecting to Google...'
                : 'Signing in securely...'
          }
        />
      ) : <Form {...form}>
        <form method="post" action="/api/auth/sign-in-fallback" noValidate onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-sm font-medium text-foreground">Email address</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder="you@example.com"
                      autoComplete="email"
                      className="h-14 rounded-xl border-border bg-card px-4 text-base text-foreground shadow-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center">
                    <FormLabel className="text-sm font-medium text-foreground">Password</FormLabel>
                    <Link
                      href={"/forgot-password" as Route}
                        className="ml-auto inline-block text-sm font-medium text-primary underline-offset-4 hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                    <FormControl>
                      <div className="relative">
                        <Input
                          {...field}
                          type={showPassword ? 'text' : 'password'}
                          placeholder="Enter your password"
                          autoComplete="current-password"
                          aria-invalid={Boolean(authError)}
                          className="h-14 rounded-xl border-border bg-card px-4 pr-12 text-base text-foreground shadow-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                        />
                        <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-primary" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                          {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                        </button>
                      </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {authError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">{authError}</p>}
            <Button type="submit" className="h-14 w-full rounded-xl bg-primary text-base font-semibold text-primary-foreground transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-primary" disabled={isFormLoading || isGoogleLoading}>
              Sign in <ArrowRight className="ml-2 size-4" />
            </Button>
            <div className="relative flex items-center">
              <div className="h-px flex-1 bg-border" />
              <span className="px-3 text-xs text-muted-foreground">or</span>
              <div className="h-px flex-1 bg-border" />
            </div>
            <Button type="button" variant="outline" className="h-14 w-full rounded-xl border-border bg-card text-base font-medium text-foreground hover:border-primary/50 hover:bg-accent hover:text-primary" onClick={handleGoogleSignIn} disabled={isFormLoading || isGoogleLoading}>
              <GoogleMark className="mr-3 size-5" />Continue with Google
            </Button>
        </form>
      </Form>}
    </AuthShell>
  );
}
