import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  validatePasswordResetDraft,
  validateSignInDraft,
  validateSignUpDraft,
} from '../domain/authValidation';

export type AuthModalTab = 'login' | 'register';
type AuthMode = 'login' | 'register' | 'reset';

interface AuthModalProps {
  open: boolean;
  initialTab?: AuthModalTab;
  onClose: () => void;
  onSignInGoogle: () => Promise<unknown>;
  onSignInEmail: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; needsVerification?: boolean }>;
  onRegisterEmail: (
    displayName: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; needsVerification?: boolean }>;
  onSendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
}

export function AuthModal({
  open,
  initialTab = 'login',
  onClose,
  onSignInGoogle,
  onSignInEmail,
  onRegisterEmail,
  onSendPasswordReset,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>(initialTab);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialTab);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting && !googleBusy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, submitting, googleBusy, onClose]);

  if (!open) return null;

  const isBusy = submitting || googleBusy;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setSuccessMsg(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (mode === 'login') {
      const validated = validateSignInDraft({ email, password });
      if (!validated.ok) {
        setErrorMsg(validated.error);
        return;
      }
      setSubmitting(true);
      try {
        const res = await onSignInEmail(validated.data.email, validated.data.password);
        if (!res.ok) {
          setErrorMsg(res.error || 'Không thể đăng nhập. Vui lòng thử lại.');
          return;
        }
        onClose();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'register') {
      const validated = validateSignUpDraft({
        displayName,
        email,
        password,
        confirmPassword,
      });
      if (!validated.ok) {
        setErrorMsg(validated.error);
        return;
      }
      setSubmitting(true);
      try {
        const res = await onRegisterEmail(
          validated.data.displayName,
          validated.data.email,
          validated.data.password
        );
        if (!res.ok) {
          setErrorMsg(res.error || 'Không thể đăng ký tài khoản. Vui lòng thử lại.');
          return;
        }
        onClose();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const validated = validatePasswordResetDraft(email);
    if (!validated.ok) {
      setErrorMsg(validated.error);
      return;
    }
    setSubmitting(true);
    try {
      const res = await onSendPasswordReset(validated.data.email);
      if (!res.ok) {
        setErrorMsg(res.error || 'Không thể gửi email đặt lại mật khẩu.');
        return;
      }
      setSuccessMsg(
        `Đã gửi liên kết đặt lại mật khẩu tới ${validated.data.email}. Vui lòng kiểm tra hộp thư (kể cả mục Spam/Junk).`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setGoogleBusy(true);
    try {
      const result = await onSignInGoogle();
      if (result) {
        onClose();
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        data-testid="auth-modal"
        className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 id="auth-modal-title" className="text-base font-semibold text-slate-900">
              {mode === 'login'
                ? 'Đăng nhập hệ thống FEC'
                : mode === 'register'
                  ? 'Đăng ký tài khoản mới'
                  : 'Đặt lại mật khẩu'}
            </h2>
            <p className="text-xs text-slate-500">
              Hỗ trợ email công ty, Yahoo, Outlook, Gmail hoặc tài khoản Google.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Đóng hộp thoại đăng nhập"
            className="p-1.5 -mr-1.5 -mt-1 text-slate-400 hover:text-slate-700 rounded-md transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        {mode !== 'reset' && (
          <div className="px-6 pt-4">
            <div
              role="tablist"
              aria-label="Chọn hình thức xác thực"
              className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                role="tab"
                data-testid="auth-tab-login"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                role="tab"
                data-testid="auth-tab-register"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'register'
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Đăng ký email
              </button>
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="px-6 py-4 space-y-3.5">
          {errorMsg && (
            <div
              role="alert"
              data-testid="auth-error"
              className="p-3 bg-rose-50 border border-rose-200 rounded-md flex items-start gap-2 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              data-testid="auth-success"
              className="p-3 bg-teal-50 border border-teal-200 rounded-md flex items-start gap-2 text-xs text-teal-900"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-teal-700" />
              <span className="leading-relaxed">{successMsg}</span>
            </div>
          )}

          {mode === 'register' && (
            <div className="space-y-1">
              <label htmlFor="auth-display-name" className="block text-xs font-medium text-slate-700">
                Họ và tên cán bộ
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-display-name"
                  type="text"
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Minh Anh"
                  disabled={isBusy}
                  className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-50"
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700">
              Email (Yahoo, email công ty, Gmail...)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ten@congty.vn hoặc ten@yahoo.com"
                disabled={isBusy}
                className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-50"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700">
                  Mật khẩu
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    data-testid="auth-forgot-btn"
                    onClick={() => switchMode('reset')}
                    className="text-[11px] font-medium text-teal-700 hover:text-teal-800 hover:underline"
                  >
                    Quên mật khẩu?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  disabled={isBusy}
                  className="w-full pl-9 pr-9 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="p-1 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {mode === 'register' && (
            <div className="space-y-1">
              <label
                htmlFor="auth-confirm-password"
                className="block text-xs font-medium text-slate-700"
              >
                Xác nhận mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu"
                  disabled={isBusy}
                  className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-50"
                />
              </div>
              <p className="text-[11px] text-slate-500 pt-0.5 leading-relaxed">
                Sau khi đăng ký, hệ thống gửi email xác minh để mở khóa đồng bộ Cloud và quyền hạn theo
                phân công.
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={isBusy}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === 'login'
              ? 'Đăng nhập bằng email'
              : mode === 'register'
                ? 'Tạo tài khoản mới'
                : 'Gửi email đặt lại mật khẩu'}
          </button>

          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Quay lại đăng nhập
            </button>
          )}
        </form>

        {/* Google Divider & Action */}
        <div className="px-6 pb-5 pt-1 space-y-3">
          <div className="relative flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <span className="relative px-2.5 bg-white text-[11px] font-medium text-slate-400">
              Hoặc tiếp tục với Google
            </span>
          </div>

          <button
            type="button"
            data-testid="auth-google-btn"
            disabled={isBusy}
            onClick={() => void handleGoogleSignIn()}
            className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:border-teal-700 hover:bg-slate-50 rounded-md transition-colors disabled:opacity-60"
          >
            {googleBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            )}
            Đăng nhập bằng Google
          </button>
          <p className="text-[11px] text-center text-slate-400">
            Tính năng đồng bộ Google Sheets yêu cầu cấp quyền từ tài khoản Google.
          </p>
        </div>
      </div>
    </div>
  );
}
