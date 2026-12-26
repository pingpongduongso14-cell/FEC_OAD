export interface AuthValidationResult<T> {
  ok: true;
  data: T;
}

export interface AuthValidationFailure {
  ok: false;
  error: string;
}

export type AuthValidationOutcome<T> = AuthValidationResult<T> | AuthValidationFailure;

export const AUTH_MIN_PASSWORD_LENGTH = 6;
export const AUTH_MAX_EMAIL_LENGTH = 120;
export const AUTH_MAX_DISPLAY_NAME_LENGTH = 120;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeAuthEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidAuthEmail(email: string): boolean {
  const normalized = normalizeAuthEmail(email);
  if (!normalized || normalized.length > AUTH_MAX_EMAIL_LENGTH) return false;
  if (normalized.includes('..')) return false;
  return EMAIL_PATTERN.test(normalized);
}

export function sanitizeDisplayName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, AUTH_MAX_DISPLAY_NAME_LENGTH);
}

export function validateSignInDraft(draft: {
  email: string;
  password: string;
}): AuthValidationOutcome<{ email: string; password: string }> {
  const email = normalizeAuthEmail(draft.email);
  if (!isValidAuthEmail(email)) {
    return {
      ok: false,
      error: 'Vui lòng nhập email hợp lệ (ví dụ: ten@congty.vn, ten@yahoo.com hoặc gmail).',
    };
  }
  if (!draft.password || draft.password.length < AUTH_MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Mật khẩu phải có tối thiểu ${AUTH_MIN_PASSWORD_LENGTH} ký tự.`,
    };
  }
  return { ok: true, data: { email, password: draft.password } };
}

export function validateSignUpDraft(draft: {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): AuthValidationOutcome<{ displayName: string; email: string; password: string }> {
  const displayName = sanitizeDisplayName(draft.displayName);
  if (displayName.length < 2) {
    return {
      ok: false,
      error: 'Vui lòng nhập họ và tên tối thiểu 2 ký tự.',
    };
  }
  const email = normalizeAuthEmail(draft.email);
  if (!isValidAuthEmail(email)) {
    return {
      ok: false,
      error: 'Email không hợp lệ. Hỗ trợ Yahoo, Outlook, email công ty và Gmail.',
    };
  }
  if (!draft.password || draft.password.length < AUTH_MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Mật khẩu đăng ký phải có tối thiểu ${AUTH_MIN_PASSWORD_LENGTH} ký tự.`,
    };
  }
  if (draft.password !== draft.confirmPassword) {
    return {
      ok: false,
      error: 'Mật khẩu xác nhận chưa khớp. Vui lòng kiểm tra lại.',
    };
  }
  return { ok: true, data: { displayName, email, password: draft.password } };
}

export function validatePasswordResetDraft(
  rawEmail: string
): AuthValidationOutcome<{ email: string }> {
  const email = normalizeAuthEmail(rawEmail);
  if (!isValidAuthEmail(email)) {
    return {
      ok: false,
      error: 'Vui lòng nhập địa chỉ email đã đăng ký (Yahoo, email công ty hoặc Gmail).',
    };
  }
  return { ok: true, data: { email } };
}

function extractFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  if (error instanceof Error) {
    const match = error.message.match(/auth\/[a-z0-9-]+/i);
    if (match) return match[0].toLowerCase();
  }
  return '';
}

export function mapFirebaseAuthErrorVi(error: unknown): string {
  const code = extractFirebaseErrorCode(error);
  switch (code) {
    case 'auth/invalid-email':
      return 'Địa chỉ email không đúng định dạng. Vui lòng kiểm tra lại.';
    case 'auth/user-disabled':
      return 'Tài khoản này đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên phòng TN.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email hoặc mật khẩu chưa chính xác. Nếu chưa có tài khoản, hãy chuyển sang mục Đăng ký.';
    case 'auth/email-already-in-use':
      return 'Email này đã được đăng ký trước đó. Hãy đăng nhập hoặc chọn Quên mật khẩu.';
    case 'auth/weak-password':
      return `Mật khẩu quá yếu. Vui lòng chọn mật khẩu từ ${AUTH_MIN_PASSWORD_LENGTH} ký tự trở lên.`;
    case 'auth/operation-not-allowed':
      return 'Phương thức đăng nhập bằng Email/Mật khẩu chưa được bật trên Firebase Console. Quản trị viên cần vào Authentication → Sign-in method → Email/Password và bật Enabled.';
    case 'auth/admin-restricted-operation':
      return 'Chức năng tự đăng ký tài khoản email đang tạm khóa trên Firebase Console. Quản trị viên cần vào Authentication → Settings → User actions và bật "Enable create (sign-up)".';
    case 'auth/unauthorized-domain':
      return 'Tên miền hiện tại chưa được cấp phép trong Firebase Authentication (Settings → Authorized domains). Vui lòng liên hệ quản trị viên.';
    case 'auth/missing-password':
      return `Vui lòng nhập mật khẩu (tối thiểu ${AUTH_MIN_PASSWORD_LENGTH} ký tự).`;
    case 'auth/requires-recent-login':
      return 'Vì lý do bảo mật, vui lòng đăng nhập lại trước khi thực hiện thao tác này.';
    case 'auth/too-many-requests':
      return 'Bạn đã thử quá nhiều lần liên tiếp. Vui lòng đợi vài phút rồi thử lại.';
    case 'auth/network-request-failed':
      return 'Không thể kết nối máy chủ xác thực. Vui lòng kiểm tra mạng Internet và thử lại.';
    case 'auth/popup-closed-by-user':
      return 'Cửa sổ đăng nhập Google đã được đóng trước khi hoàn tất.';
    case 'auth/cancelled-popup-request':
      return 'Yêu cầu đăng nhập trước đó đã bị hủy do mở cửa sổ mới.';
    case 'auth/popup-blocked':
      return 'Trình duyệt đã chặn cửa sổ bật lên (pop-up). Vui lòng cho phép pop-up và thử lại.';
    case 'auth/account-exists-with-different-credential':
      return 'Email này đã gắn với phương thức đăng nhập khác (ví dụ Google). Hãy đăng nhập bằng phương thức ban đầu.';
    default:
      return error instanceof Error && error.message
        ? `Không thể xác thực tài khoản (${error.message}).`
        : 'Không thể hoàn tất xác thực tài khoản. Vui lòng thử lại.';
  }
}
