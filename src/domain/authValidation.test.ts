import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidAuthEmail,
  mapFirebaseAuthErrorVi,
  normalizeAuthEmail,
  validatePasswordResetDraft,
  validateSignInDraft,
  validateSignUpDraft,
} from './authValidation';

test('accepts Yahoo, company domains, Outlook, and Gmail addresses', () => {
  assert.equal(isValidAuthEmail('nhanvien@yahoo.com'), true);
  assert.equal(isValidAuthEmail('qa.manager@yahoo.com.vn'), true);
  assert.equal(isValidAuthEmail('ktv.minhanh@fec-lab.vn'), true);
  assert.equal(isValidAuthEmail('lab+qc@sub.company.co'), true);
  assert.equal(isValidAuthEmail('  User@Company.COM  '), true);
  assert.equal(normalizeAuthEmail('  User@Company.COM  '), 'user@company.com');
});

test('rejects invalid or malformed email addresses', () => {
  assert.equal(isValidAuthEmail(''), false);
  assert.equal(isValidAuthEmail('not-an-email'), false);
  assert.equal(isValidAuthEmail('user@domain'), false);
  assert.equal(isValidAuthEmail('user@domain.'), false);
  assert.equal(isValidAuthEmail('user..name@yahoo.com'), false);
  assert.equal(isValidAuthEmail('user name@company.vn'), false);
});

test('validateSignInDraft checks email format and minimum password length', () => {
  const badEmail = validateSignInDraft({ email: 'abc', password: 'secret' });
  assert.equal(badEmail.ok, false);

  const shortPw = validateSignInDraft({ email: 'ktv@yahoo.com', password: '123' });
  assert.equal(shortPw.ok, false);

  const ok = validateSignInDraft({ email: '  KTV@FEC-LAB.VN ', password: 'password123' });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.data.email, 'ktv@fec-lab.vn');
    assert.equal(ok.data.password, 'password123');
  }
});

test('validateSignUpDraft validates display name, email, password, and confirmation', () => {
  const badName = validateSignUpDraft({
    displayName: 'A',
    email: 'ktv@congty.vn',
    password: 'password123',
    confirmPassword: 'password123',
  });
  assert.equal(badName.ok, false);

  const mismatch = validateSignUpDraft({
    displayName: 'Nguyễn Minh Anh',
    email: 'ktv@congty.vn',
    password: 'password123',
    confirmPassword: 'password456',
  });
  assert.equal(mismatch.ok, false);

  const ok = validateSignUpDraft({
    displayName: '  Nguyễn   Minh Anh  ',
    email: 'MinhAnh@Yahoo.com',
    password: 'password123',
    confirmPassword: 'password123',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.data.displayName, 'Nguyễn Minh Anh');
    assert.equal(ok.data.email, 'minhanh@yahoo.com');
  }
});

test('validatePasswordResetDraft normalizes company and Yahoo emails', () => {
  const bad = validatePasswordResetDraft('sai-email');
  assert.equal(bad.ok, false);

  const ok = validatePasswordResetDraft(' Lab@Yahoo.com.vn ');
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.data.email, 'lab@yahoo.com.vn');
  }
});

test('mapFirebaseAuthErrorVi returns helpful Vietnamese messages for common Firebase codes', () => {
  assert.match(
    mapFirebaseAuthErrorVi({ code: 'auth/operation-not-allowed' }),
    /Firebase Console/i
  );
  assert.match(
    mapFirebaseAuthErrorVi({ code: 'auth/email-already-in-use' }),
    /đã được đăng ký/i
  );
  assert.match(
    mapFirebaseAuthErrorVi({ code: 'auth/invalid-credential' }),
    /chưa chính xác/i
  );
  assert.match(
    mapFirebaseAuthErrorVi(new Error('Firebase: Error (auth/weak-password).')),
    /quá yếu/i
  );
  assert.match(
    mapFirebaseAuthErrorVi({ code: 'auth/admin-restricted-operation' }),
    /Enable create/i
  );
  assert.match(
    mapFirebaseAuthErrorVi({ code: 'auth/unauthorized-domain' }),
    /Authorized domains/i
  );
});
