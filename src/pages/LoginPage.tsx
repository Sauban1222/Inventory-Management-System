import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { NexStockLogo } from '../components/brand/NexStockLogo';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import warehouseVisual from '../assets/images/auth_warehouse_visual_1796529477958.jpg';

const loginSchema = z.object({
  email: z.string().email('Enter a valid business email address.'),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters long.'),
});

const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(120, 'Full name is too long.'),
    email: z.string().email('Enter a valid work email address.'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long.')
      .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
      .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
      .regex(/[0-9]/, 'Password must include at least one number.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type LoginFormValues = z.infer<typeof loginSchema>;
type RegisterFormValues = z.infer<typeof registerSchema>;

export function LoginPage() {
  const {
    firebaseUser,
    profile,
    authError,
    pendingVerificationEmail,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    checkEmailVerified,
    requestPasswordReset,
    signOut,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from
      ?.pathname || '/';

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const registerForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const watchedRegPassword = registerForm.watch('password') || '';
  const passwordChecks = [
    { label: '8+ characters', met: watchedRegPassword.length >= 8 },
    { label: 'Uppercase letter', met: /[A-Z]/.test(watchedRegPassword) },
    { label: 'Lowercase letter', met: /[a-z]/.test(watchedRegPassword) },
    { label: 'Number (0-9)', met: /[0-9]/.test(watchedRegPassword) },
  ];

  if (firebaseUser && profile) {
    return <Navigate to={fromPath} replace />;
  }

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle(rememberMe);
      toast.success('Signed in to NexStock');
      navigate(fromPath, { replace: true });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google sign-in was cancelled.';
      setFormError(msg);
      toast.error('Unable to sign in with Google');
    } finally {
      setGoogleLoading(false);
    }
  };

  const onEmailLoginSubmit = async (values: LoginFormValues) => {
    setFormError(null);
    try {
      await signInWithEmail(values.email, values.password, rememberMe);
      toast.success('Signed in to NexStock');
      navigate(fromPath, { replace: true });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/operation-not-allowed')) {
        setFormError(
          'Email/password authentication is not enabled on this Firebase project yet. Use Continue with Google above, or enable Email/Password in Firebase Console > Authentication > Sign-in method.'
        );
      } else if (
        raw.includes('auth/invalid-credential') ||
        raw.includes('auth/wrong-password') ||
        raw.includes('auth/user-not-found')
      ) {
        setFormError('Invalid email or password. Please verify your credentials.');
      } else {
        setFormError(raw);
      }
    }
  };

  const onEmailRegisterSubmit = async (values: RegisterFormValues) => {
    setFormError(null);
    try {
      await registerWithEmail(
        values.fullName,
        values.email,
        values.password,
        rememberMe
      );
      toast.success('Account created. Verification email sent to your inbox.');
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/operation-not-allowed')) {
        setFormError(
          'Email/password registration is not enabled on this Firebase project yet. Use Continue with Google above, or enable Email/Password in Firebase Console > Authentication > Sign-in method.'
        );
      } else if (raw.includes('auth/email-already-in-use')) {
        setFormError('An account with this email already exists. Switch to Sign In.');
      } else if (raw.includes('auth/weak-password')) {
        setFormError('Password is too weak. Follow the password requirements below.');
      } else {
        setFormError(raw);
      }
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) {
      toast.error('Enter your account email address.');
      return;
    }
    setResetLoading(true);
    try {
      await requestPasswordReset(resetEmail);
      toast.success('Password reset instructions sent if the account exists.');
      setResetModalOpen(false);
      setResetEmail('');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Could not send reset email.'
      );
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 grid lg:grid-cols-12">
      {/* Left Brand & Architectural Visual Column */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#14213D] overflow-hidden flex-col justify-between p-10">
        <img
          src={warehouseVisual}
          alt="NexStock automated inventory fulfillment facility"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0b1325] via-[#14213D]/75 to-[#14213D]/60"
        />

        <div className="relative z-10">
          <NexStockLogo inverted />
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <div className="space-y-3">
            <h1 className="text-3xl font-semibold text-white tracking-tight leading-tight text-balance">
              Centralized control over inventory, procurement, and revenue.
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              Manage multi-category stock levels, supplier purchase orders,
              customer invoicing, and role-governed operations from one unified
              workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 pt-4 border-t border-white/15 text-xs text-slate-200">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
              <span>
                Atomic stock ledger tracking every inbound and outbound movement
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
              <span>
                Role-based access control across Super Admin, Manager, and Staff
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
              <span>
                Real-time valuation, PDF invoicing, and auditable financial reports
              </span>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-300">
          NexStock Enterprise Operations Platform
        </div>
      </div>

      {/* Right Authentication Form Column */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden">
            <NexStockLogo />
          </div>

          {pendingVerificationEmail ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
              <div className="space-y-1.5">
                <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Verify your email address
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  We sent a verification link to{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-200">
                    {pendingVerificationEmail}
                  </span>
                  . Open the link in your inbox, then click below to continue into NexStock.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Button
                  variant="primary"
                  size="lg"
                  loading={verifyLoading}
                  onClick={async () => {
                    setVerifyLoading(true);
                    try {
                      const ok = await checkEmailVerified();
                      if (ok) {
                        toast.success('Email verified. Signing you in...');
                        navigate(fromPath, { replace: true });
                      } else {
                        toast.info('Email not verified yet. Please check your inbox.');
                      }
                    } finally {
                      setVerifyLoading(false);
                    }
                  }}
                >
                  I Have Verified — Continue
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  loading={resendLoading}
                  onClick={async () => {
                    setResendLoading(true);
                    try {
                      await resendVerificationEmail();
                      toast.success('Verification email resent');
                    } catch (err) {
                      toast.error(
                        err instanceof Error ? err.message : 'Unable to resend email.'
                      );
                    } finally {
                      setResendLoading(false);
                    }
                  }}
                >
                  Resend Verification Email
                </Button>
                <Button variant="ghost" size="sm" onClick={() => signOut()}>
                  Use Another Account
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div>
                <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
                  {authMode === 'login'
                    ? 'Sign in to NexStock'
                    : 'Create your NexStock account'}
                </h2>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  {authMode === 'login'
                    ? 'Access your organization’s inventory, orders, and analytics.'
                    : 'Register with strong password protection to join your workspace.'}
                </p>
              </div>

              {(authError || formError) && (
                <div
                  role="alert"
                  className="p-3.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 leading-relaxed"
                >
                  {authError || formError}
                </div>
              )}

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-5">
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setFormError(null);
                    }}
                    className={`py-1.5 text-xs font-medium rounded transition-colors ${
                      authMode === 'login'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('register');
                      setFormError(null);
                    }}
                    className={`py-1.5 text-xs font-medium rounded transition-colors ${
                      authMode === 'register'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  loading={googleLoading}
                  onClick={handleGoogleSignIn}
                  className="w-full"
                >
                  <svg
                    className="w-4 h-4 shrink-0"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </Button>

                <div className="relative flex items-center">
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                  <span className="px-3 text-xs text-slate-400">
                    {authMode === 'login'
                      ? 'or sign in with email'
                      : 'or register with email'}
                  </span>
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                </div>

                {authMode === 'login' ? (
                  <form
                    onSubmit={loginForm.handleSubmit(onEmailLoginSubmit)}
                    className="space-y-4"
                  >
                    <Input
                      label="Work Email"
                      type="email"
                      autoComplete="email"
                      placeholder="name@company.com"
                      required
                      leftIcon={<Mail className="w-4 h-4" />}
                      error={loginForm.formState.errors.email?.message}
                      {...loginForm.register('email')}
                    />

                    <Input
                      label="Password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      required
                      leftIcon={<Lock className="w-4 h-4" />}
                      error={loginForm.formState.errors.password?.message}
                      rightElement={
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={
                            showPassword ? 'Hide password' : 'Show password'
                          }
                          className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      }
                      {...loginForm.register('password')}
                    />

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span>Keep me signed in</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => setResetModalOpen(true)}
                        className="font-medium text-[#2563EB] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      loading={loginForm.formState.isSubmitting}
                      className="w-full"
                    >
                      Sign In
                    </Button>
                  </form>
                ) : (
                  <form
                    onSubmit={registerForm.handleSubmit(onEmailRegisterSubmit)}
                    className="space-y-3.5"
                  >
                    <Input
                      label="Full Name"
                      type="text"
                      autoComplete="name"
                      placeholder="e.g., Jordan Patel"
                      required
                      leftIcon={<User className="w-4 h-4" />}
                      error={registerForm.formState.errors.fullName?.message}
                      {...registerForm.register('fullName')}
                    />

                    <Input
                      label="Work Email"
                      type="email"
                      autoComplete="email"
                      placeholder="name@company.com"
                      required
                      leftIcon={<Mail className="w-4 h-4" />}
                      error={registerForm.formState.errors.email?.message}
                      {...registerForm.register('email')}
                    />

                    <Input
                      label="Password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Create a strong password"
                      required
                      leftIcon={<Lock className="w-4 h-4" />}
                      error={registerForm.formState.errors.password?.message}
                      rightElement={
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={
                            showPassword ? 'Hide password' : 'Show password'
                          }
                          className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      }
                      {...registerForm.register('password')}
                    />

                    <div className="grid grid-cols-2 gap-1.5 p-2.5 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      {passwordChecks.map((rule) => (
                        <div
                          key={rule.label}
                          className={`flex items-center gap-1.5 text-[11px] ${
                            rule.met
                              ? 'text-[#16A34A] font-medium'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              rule.met ? 'text-[#16A34A]' : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                          <span>{rule.label}</span>
                        </div>
                      ))}
                    </div>

                    <Input
                      label="Confirm Password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Re-enter password"
                      required
                      leftIcon={<Lock className="w-4 h-4" />}
                      error={
                        registerForm.formState.errors.confirmPassword?.message
                      }
                      {...registerForm.register('confirmPassword')}
                    />

                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      loading={registerForm.formState.isSubmitting}
                      className="w-full"
                    >
                      Create Account
                    </Button>
                  </form>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Password Reset Modal */}
      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Reset Password"
        description="Enter your registered email address to receive a password reset link."
        maxWidth="sm"
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <Input
            label="Account Email"
            type="email"
            required
            placeholder="name@company.com"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
          />
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setResetModalOpen(false)}
              disabled={resetLoading}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={resetLoading}>
              Send Reset Link
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
