
import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  KeyRound,
  Lock,
  Mail,
  User,
} from 'lucide-react';

import type { UserRole, UserSession } from '../types';
import {
  loginWithBackend,
  registerWithBackend,
} from '../services/authApi';

// ==========================================
// KIDNEY IMAGE URL - CHANGE IMAGE HERE
// ==========================================

const LOGIN_KIDNEYS_IMAGE_URL =
  "/src/assets/images/kidneys_pair_transparent.png";

// ==========================================

interface LoginPageProps {
  preferredRole: UserRole | null;
  onAuthenticated: (session: UserSession) => void;
  onBackHome: () => void;
}

export function LoginPage({
  preferredRole,
  onAuthenticated,
  onBackHome,
}: LoginPageProps) {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [regRole, setRegRole] = useState<'patient' | 'doctor'>('patient');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [doctorCode, setDoctorCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      setError('Please fill in all required fields.');
      return;
    }

    if (mode === 'register') {
      if (!fullName.trim()) {
        setError('Please enter your full name.');
        return;
      }

      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }

      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }

      if (regRole === 'doctor' && !doctorCode.trim()) {
        setError(
          'Doctor Authorization ID is required for physician registration.'
        );
        return;
      }
    }

    setIsSubmitting(true);

    try {
      if (mode === 'signin') {
        const session = await loginWithBackend(
          trimmedEmail,
          password
        );
        onAuthenticated(session);
      } else {
        const session = await registerWithBackend(
          fullName.trim(),
          trimmedEmail,
          password,
          regRole,
          regRole === 'doctor' ? doctorCode.trim() : undefined
        );

        onAuthenticated(session);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Authentication failed. Please verify your credentials or Doctor ID.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass =
    'w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#F7F9FA] border border-[#D8DFE4] text-sm text-[#1A242D] placeholder:text-[#98A4AE] focus:outline-none focus:bg-white focus:border-[#1E4E68] focus:ring-2 focus:ring-[#1E4E68]/15 transition-all';

  return (
    <div className="min-h-[calc(100vh-140px)] w-full max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center px-4 sm:px-6 py-10 animate-nephro-in">

      {/* =====================================
          LEFT SIDE - KIDNEY IMAGE
      ====================================== */}

      <div className="flex flex-col items-center justify-center text-center px-2 lg:px-6">

        <img
          src={LOGIN_KIDNEYS_IMAGE_URL}
          alt="Human kidneys"
          className="w-full max-w-[300px] lg:max-w-[350px] h-auto object-contain"
        />

        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 mt-3">
          Kidneys Decoded.
        </h2>

        <p className="text-sm text-slate-500 mt-3 max-w-sm leading-relaxed">
          Clear kidney health insights for patients and
          healthcare professionals.
        </p>

      </div>

      {/* =====================================
          RIGHT SIDE - LOGIN FORM
      ====================================== */}

      <div className="w-full max-w-[420px] mx-auto">

        {/* Back button */}

        <div className="w-full mb-4">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C6873] hover:text-[#1A242D] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>
        </div>

        {/* Main Auth Card */}

        <div className="w-full bg-white border border-[#E2E7EB] rounded-2xl shadow-[0_12px_36px_-16px_rgba(15,23,42,0.08)] p-7 sm:p-8">

          {/* Brand Header */}

          <div className="text-center mb-6">

            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#EEF4F7] mb-3">

              <svg
                viewBox="0 0 32 32"
                className="w-7 h-7"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <rect
                  x="11"
                  y="2"
                  width="10"
                  height="28"
                  rx="4"
                  fill="#3A7696"
                  fillOpacity="0.9"
                />

                <rect
                  x="2"
                  y="11"
                  width="28"
                  height="10"
                  rx="4"
                  fill="#1E4E68"
                  fillOpacity="0.95"
                />

                <path
                  d="M16 9.5L17.9 14.1L22.5 16L17.9 17.9L16 22.5L14.1 17.9L9.5 16L14.1 14.1L16 9.5Z"
                  fill="#FFFFFF"
                />
              </svg>

            </div>

            <h1 className="text-2xl font-bold tracking-tight text-[#1A242D]">
              KidneySense-AI
            </h1>

            <p className="text-xs text-[#6B7782] mt-1">
              Clinical kidney health companion &amp; decision support
            </p>

          </div>

          {/* Mode Switcher Tabs */}

          <div className="grid grid-cols-2 p-1 mb-6 rounded-xl bg-[#F0F4F7] border border-[#E2E8ED]">

            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                mode === 'signin'
                  ? 'bg-white text-[#1E4E68] shadow-sm'
                  : 'text-[#6B7782] hover:text-[#1A242D]'
              }`}
            >
              Sign In
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-[#1E4E68] shadow-sm'
                  : 'text-[#6B7782] hover:text-[#1A242D]'
              }`}
            >
              Create Account
            </button>

          </div>

          {/* Section Heading */}

          <div className="mb-5">

            <h2 className="text-lg font-semibold text-[#1A242D]">
              {mode === 'signin'
                ? 'Welcome Back'
                : 'Create Your Account'}
            </h2>

            <p className="text-xs text-[#6B7782] mt-0.5">
              {mode === 'signin'
                ? 'Sign in to access your dashboard.'
                : 'Register as a patient or authorized physician.'}
            </p>

          </div>

          {/* Form */}

          <form onSubmit={handleSubmit} className="space-y-4">

            {/* Registration Fields */}

            {mode === 'register' && (
              <>

                {/* Account Type */}

                <div>

                  <label className="block text-xs font-medium text-[#3C4854] mb-1.5">
                    Account Type
                  </label>

                  <div className="grid grid-cols-2 gap-2">

                    <button
                      type="button"
                      onClick={() => setRegRole('patient')}
                      className={`h-10 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        regRole === 'patient'
                          ? 'bg-[#EEF4F7] border-[#1E4E68] text-[#1E4E68]'
                          : 'bg-white border-[#D8DFE4] text-[#6B7782]'
                      }`}
                    >
                      Patient
                    </button>

                    <button
                      type="button"
                      onClick={() => setRegRole('doctor')}
                      className={`h-10 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        regRole === 'doctor'
                          ? 'bg-[#EEF4F7] border-[#1E4E68] text-[#1E4E68]'
                          : 'bg-white border-[#D8DFE4] text-[#6B7782]'
                      }`}
                    >
                      Doctor (Authorized)
                    </button>

                  </div>

                </div>

                {/* Full Name */}

                <div>

                  <label className="block text-xs font-medium text-[#3C4854] mb-1.5">
                    Full Name
                  </label>

                  <div className="relative">

                    <User className="w-4 h-4 text-[#8A96A1] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />

                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={
                        regRole === 'doctor'
                          ? 'Dr. Name Surname'
                          : 'e.g. Sarah Jenkins'
                      }
                      autoComplete="name"
                      className={inputClass}
                    />

                  </div>

                </div>

                {/* Doctor Authorization ID */}

                {regRole === 'doctor' && (
                  <div className="p-3.5 rounded-xl bg-[#FAF4E8] border border-[#E9DEC6] space-y-2">

                    <label className="block text-xs font-semibold text-[#7A5420]">
                      Doctor Authorization ID (Clinic Key)
                    </label>

                    <div className="relative">

                      <KeyRound className="w-4 h-4 text-[#B07D34] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />

                      <input
                        type="text"
                        value={doctorCode}
                        onChange={(e) => setDoctorCode(e.target.value)}
                        placeholder="Enter clinic-provided ID"
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-white border border-[#E1D3B9] text-sm text-[#1A242D] placeholder:text-[#98A4AE] focus:outline-none focus:border-[#B07D34] transition-all"
                      />

                    </div>

                    <p className="text-[11px] text-[#8C642A] leading-relaxed">
                      Physician accounts require a valid authorization ID provided by the clinic administrator.
                    </p>

                  </div>
                )}

              </>
            )}

            {/* Email */}

            <div>

              <label className="block text-xs font-medium text-[#3C4854] mb-1.5">
                Email Address
              </label>

              <div className="relative">

                <Mail className="w-4 h-4 text-[#8A96A1] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />

                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  autoComplete="email"
                  className={inputClass}
                />

              </div>

            </div>

            {/* Password */}

            <div>

              <label className="block text-xs font-medium text-[#3C4854] mb-1.5">
                Password
              </label>

              <div className="relative">

                <Lock className="w-4 h-4 text-[#8A96A1] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />

                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'register'
                      ? 'At least 8 characters'
                      : 'Enter your password'
                  }
                  autoComplete={
                    mode === 'register'
                      ? 'new-password'
                      : 'current-password'
                  }
                  className={inputClass}
                />

              </div>

            </div>

            {/* Confirm Password */}

            {mode === 'register' && (
              <div>

                <label className="block text-xs font-medium text-[#3C4854] mb-1.5">
                  Confirm Password
                </label>

                <div className="relative">

                  <Lock className="w-4 h-4 text-[#8A96A1] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />

                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm your password"
                    autoComplete="new-password"
                    className={inputClass}
                  />

                </div>

              </div>
            )}

            {/* Error Message */}

            {error && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F7EEED] border border-[#DFCAC7] text-[#843631] text-xs">

                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />

                <p className="leading-relaxed">
                  {error}
                </p>

              </div>
            )}

            {/* Submit Button */}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-11 rounded-xl bg-[#1E4E68] hover:bg-[#163B50] text-white text-sm font-semibold tracking-wide shadow-[0_8px_20px_-8px_rgba(30,78,104,0.45)] transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >

              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Please wait...</span>
                </>
              ) : (
                <span>
                  {mode === 'signin' ? 'Sign In' : 'Create Account'}
                </span>
              )}

            </button>

          </form>

          {/* Footer Switcher */}

          <div className="text-center mt-6 pt-5 border-t border-[#EAEFF2]">

            <p className="text-xs text-[#6B7782]">

              {mode === 'signin' ? (
                <>
                  Don&apos;t have an account?{' '}

                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                    }}
                    className="font-semibold text-[#1E4E68] hover:underline cursor-pointer"
                  >
                    Create Account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}

                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setError(null);
                    }}
                    className="font-semibold text-[#1E4E68] hover:underline cursor-pointer"
                  >
                    Sign In
                  </button>
                </>
              )}

            </p>

            <p className="text-[11px] text-[#98A4AE] mt-3 leading-relaxed">
              KidneySense-AI provides clinical decision-support and screening,
              not an autonomous medical diagnosis.
            </p>

          </div>

        </div>

      </div>

    </div>
  );
}

export default LoginPage;
