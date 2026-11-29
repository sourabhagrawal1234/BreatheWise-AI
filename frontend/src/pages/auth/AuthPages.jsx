import React, { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, ShieldAlert, UserX, CheckCircle2 } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { usePageTitle, ErrorBanner } from '../../components/common/UI.jsx';

const registerFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name is required'),
    email: z.string().trim().email('Valid email is required'),
    password: z
      .string()
      .min(8, 'Minimum 8 characters')
      .regex(/[A-Z]/, 'Include an uppercase letter')
      .regex(/[a-z]/, 'Include a lowercase letter')
      .regex(/[0-9]/, 'Include a number'),
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: 'Please accept Terms and Privacy Policy' }),
    }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

// PAGE 19 — Register (/register)
export function RegisterPage() {
  usePageTitle('Create Account');
  const { register: registerUser } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(registerFormSchema) });

  const pwdVal = watch('password') || '';
  const strengthChecks = [
    { label: '8+ chars', ok: pwdVal.length >= 8 },
    { label: 'Uppercase', ok: /[A-Z]/.test(pwdVal) },
    { label: 'Lowercase', ok: /[a-z]/.test(pwdVal) },
    { label: 'Number', ok: /[0-9]/.test(pwdVal) },
  ];

  const onSubmit = async (values) => {
    setError('');
    try {
      await registerUser(values);
      addToast('Welcome to BreatheWise AI!', 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-teal-100 shadow-[0_14px_40px_rgba(15,41,66,0.08)] p-6 sm:p-8 space-y-5">
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F8A7B]">
          BREATHEWISE ACCOUNT
        </div>
        <h1 className="text-2xl font-extrabold text-[#0F2942] mt-0.5">Create your account</h1>
        <p className="text-xs text-slate-500 mt-1">
          Save locations and receive guidance shaped around your preferences.
        </p>
      </div>
      <ErrorBanner message={error} />
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label htmlFor="reg-name" className="bw-label">Full Name</label>
          <input
            id="reg-name"
            {...register('name')}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'reg-name-error' : undefined}
            className="bw-input"
            placeholder="Aarav Sharma"
          />
          {errors.name && <p id="reg-name-error" className="text-xs text-rose-600 mt-1">{errors.name.message}</p>}
        </div>
        <div>
          <label htmlFor="reg-email" className="bw-label">Email Address</label>
          <input
            id="reg-email"
            {...register('email')}
            type="email"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'reg-email-error' : undefined}
            className="bw-input"
            placeholder="you@example.com"
          />
          {errors.email && <p id="reg-email-error" className="text-xs text-rose-600 mt-1">{errors.email.message}</p>}
        </div>
        <div>
          <label htmlFor="reg-password" className="bw-label">Password</label>
          <div className="relative">
            <input
              id="reg-password"
              {...register('password')}
              type={showPwd ? 'text' : 'password'}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'reg-password-error' : undefined}
              className="bw-input pr-10"
              placeholder="Create a strong password"
            />
            <button
              type="button"
              onClick={() => setShowPwd(!showPwd)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              aria-label="Toggle password visibility"
            >
              {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {strengthChecks.map((c) => (
              <span
                key={c.label}
                className={`text-[11px] px-2 py-0.5 rounded-full border ${
                  c.ok
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}
              >
                {c.label}
              </span>
            ))}
          </div>
          {errors.password && <p id="reg-password-error" className="text-xs text-rose-600 mt-1">{errors.password.message}</p>}
        </div>
        <div>
          <label htmlFor="reg-confirm-password" className="bw-label">Confirm Password</label>
          <input
            id="reg-confirm-password"
            {...register('confirmPassword')}
            type={showPwd ? 'text' : 'password'}
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={errors.confirmPassword ? 'reg-confirm-error' : undefined}
            className="bw-input"
            placeholder="Re-enter password"
          />
          {errors.confirmPassword && (
            <p id="reg-confirm-error" className="text-xs text-rose-600 mt-1">{errors.confirmPassword.message}</p>
          )}
        </div>
        <label className="flex items-start gap-2 text-xs text-slate-600">
          <input type="checkbox" {...register('acceptTerms')} className="mt-0.5 rounded border-slate-300" />
          <span>
            I accept the{' '}
            <Link to="/terms" className="text-teal-700 font-semibold hover:underline">
              Terms & Conditions
            </Link>{' '}
            and{' '}
            <Link to="/privacy-policy" className="text-teal-700 font-semibold hover:underline">
              Privacy Policy
            </Link>
            .
          </span>
        </label>
        {errors.acceptTerms && (
          <p className="text-xs text-rose-600">{errors.acceptTerms.message}</p>
        )}
        <button type="submit" disabled={isSubmitting} className="bw-btn-primary w-full">
          {isSubmitting ? 'Creating account...' : 'Create Account'}
        </button>
      </form>
      <div className="text-center text-xs text-slate-600">
        Already have an account?{' '}
        <Link to="/login" className="text-teal-700 font-semibold hover:underline">
          Sign in
        </Link>
      </div>
    </div>
  );
}

// PAGE 20 — Login (/login)
export function LoginPage() {
  usePageTitle('Sign In');
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login({ email, password, rememberMe });
      if (user.role === 'admin') navigate('/admin/dashboard');
      else if (user.role === 'staff') navigate('/staff/dashboard');
      else navigate('/dashboard');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-teal-100 shadow-[0_14px_40px_rgba(15,41,66,0.08)] p-6 sm:p-8 space-y-5">
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F8A7B]">
          BREATHEWISE ACCOUNT
        </div>
        <h1 className="text-2xl font-extrabold text-[#0F2942] mt-0.5">Welcome back</h1>
        <p className="text-xs text-slate-500 mt-1">Sign in to access your BreatheWise AI workspace.</p>
      </div>
      <ErrorBanner message={error} />
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="bw-label">Email</label>
          <input
            id="login-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="bw-input"
            placeholder="you@example.com"
          />
        </div>
        <div>
          <label htmlFor="login-password" className="bw-label">Password</label>
          <div className="relative">
            <input
              id="login-password"
              type={showPwd ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="bw-input pr-10"
              placeholder="Enter password"
            />
            <button
              type="button"
              onClick={() => setShowPwd(!showPwd)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              aria-label="Show or hide password"
            >
              {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between text-xs">
          <label className="flex items-center gap-2 text-slate-600">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-slate-300"
            />
            Remember me (30 days)
          </label>
          <Link to="/forgot-password" className="text-teal-700 font-semibold hover:underline">
            Forgot password?
          </Link>
        </div>
        <button type="submit" disabled={submitting} className="bw-btn-primary w-full">
          {submitting ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
      <div className="text-center text-xs text-slate-600">
        New to BreatheWise AI?{' '}
        <Link to="/register" className="text-teal-700 font-semibold hover:underline">
          Create an account
        </Link>
      </div>
    </div>
  );
}

// PAGE 21 — Forgot Password (/forgot-password)
export function ForgotPasswordPage() {
  usePageTitle('Forgot Password');
  const [email, setEmail] = useState('');
  const [doneMsg, setDoneMsg] = useState('');
  const [devToken, setDevToken] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setDoneMsg(res.data.message);
      if (res.data.devResetToken) setDevToken(res.data.devResetToken);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-teal-100 shadow-[0_14px_40px_rgba(15,41,66,0.08)] p-6 sm:p-8 space-y-5">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Reset your password</h1>
      <p className="text-xs text-slate-600">
        Enter your email address. If an account exists, a single-use reset link will be issued.
      </p>
      <ErrorBanner message={error} />
      {doneMsg && (
        <div className="rounded-xl bg-teal-50 border border-teal-200 p-3.5 text-xs text-teal-900 space-y-2">
          <p>{doneMsg}</p>
          {devToken && (
            <Link to={`/reset-password/${devToken}`} className="font-bold underline block">
              [Dev Reset Link] Click here to reset password
            </Link>
          )}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="bw-input"
          placeholder="you@example.com"
        />
        <button type="submit" disabled={submitting} className="bw-btn-primary w-full">
          {submitting ? 'Processing...' : 'Request Reset Link'}
        </button>
      </form>
      <Link to="/login" className="block text-center text-xs font-semibold text-teal-700 hover:underline">
        Back to Sign In
      </Link>
    </div>
  );
}

// PAGE 22 — Reset Password (/reset-password/:token)
export function ResetPasswordPage() {
  usePageTitle('Set New Password');
  const { token } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/auth/reset-password', { token, password, confirmPassword });
      addToast('Password reset successfully', 'success');
      navigate('/login');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-teal-100 shadow-[0_14px_40px_rgba(15,41,66,0.08)] p-6 sm:p-8 space-y-5">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Choose a new password</h1>
      <ErrorBanner message={error} />
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="reset-password" className="bw-label">New Password</label>
          <input
            id="reset-password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="bw-input"
            placeholder="8+ chars, upper, lower, number"
          />
        </div>
        <div>
          <label htmlFor="reset-confirm-password" className="bw-label">Confirm New Password</label>
          <input
            id="reset-confirm-password"
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="bw-input"
          />
        </div>
        <button type="submit" disabled={submitting} className="bw-btn-primary w-full">
          {submitting ? 'Updating...' : 'Update Password'}
        </button>
      </form>
    </div>
  );
}

// PAGE 23 — Email Verification (/verify-email)
export function VerifyEmailPage() {
  usePageTitle('Email Verification');
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await api.post('/auth/verify-email', { token });
      setStatus(res.data.message);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-teal-100 shadow-[0_14px_40px_rgba(15,41,66,0.08)] p-6 sm:p-8 space-y-4">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Email Verification</h1>
      <p className="text-xs text-slate-600">
        Public air quality monitoring remains open without verification. Enter a verification token
        below if you received one.
      </p>
      <ErrorBanner message={error} />
      {status && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {status}
        </div>
      )}
      <form onSubmit={handleVerify} className="space-y-3">
        <input
          type="text"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          className="bw-input"
          placeholder="Verification token"
          required
        />
        <button type="submit" className="bw-btn-primary w-full">
          Verify Email
        </button>
      </form>
    </div>
  );
}

// PAGE 24 — Unauthorized (/403)
export function ForbiddenPage() {
  usePageTitle('Access Denied');
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
      <div className="mx-auto h-12 w-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <h1 className="text-2xl font-bold text-navy-900">403 — Access Denied</h1>
      <p className="text-sm text-slate-600">
        Your current account does not have permission to view this page.
      </p>
      <div className="flex justify-center gap-3">
        <Link to="/" className="bw-btn-secondary">
          Return Home
        </Link>
        <Link to="/dashboard" className="bw-btn-primary">
          Go to Dashboard
        </Link>
      </div>
    </div>
  );
}

// PAGE 25 — Account Deactivated (/account-disabled)
export function AccountDisabledPage() {
  usePageTitle('Account Deactivated');
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
      <div className="mx-auto h-12 w-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center">
        <UserX className="h-6 w-6" />
      </div>
      <h1 className="text-2xl font-bold text-navy-900">Account Deactivated</h1>
      <p className="text-sm text-slate-600">
        This account has been deactivated. Public air quality information remains accessible, or you
        can reach support for assistance.
      </p>
      <div className="flex justify-center gap-3">
        <Link to="/contact" className="bw-btn-primary">
          Contact Support
        </Link>
        <Link to="/air-quality" className="bw-btn-secondary">
          View Public AQI
        </Link>
      </div>
    </div>
  );
}
