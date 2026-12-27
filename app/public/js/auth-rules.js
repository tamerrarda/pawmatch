// Rules of the login and sign-up forms. The browser (auth-form.js) and the
// server (src/routes/auth.js) both import this file, so they always agree.

export const PASSWORD_RULES = [
  { id: 'length', text: 'En az 8 karakter', test: (v) => [...v].length >= 8 },
  { id: 'letter', text: 'En az bir harf', test: (v) => /\p{L}/u.test(v) },
  { id: 'digit', text: 'En az bir rakam', test: (v) => /\d/.test(v) },
];

// The form of an e-mail address that is checked, stored and looked up.
export function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase();
}

// bcrypt ignores everything after 72 bytes, so a longer password would also
// match with a different ending.
function tooLong(password) {
  return new TextEncoder().encode(password).length > 72 ? 'Şifre çok uzun.' : '';
}

function required(value, label, maxLength) {
  if (!value.trim()) return `${label} alanı zorunludur.`;
  if (maxLength && value.trim().length > maxLength) return `${label} en fazla ${maxLength} karakter olabilir.`;
  return '';
}

function email(value) {
  const address = normalizeEmail(value);
  // Every domain label must be non-empty: a@b..org is refused.
  return required(address, 'E-posta', 120)
    || (/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(address) ? '' : 'Geçerli bir e-posta adresi girin (ornek@eposta.com).');
}

function newPassword(value) {
  if (!value) return 'Şifre alanı zorunludur.';
  if (PASSWORD_RULES.some((rule) => !rule.test(value))) return 'Şifre aşağıdaki kuralların hepsine uymalıdır.';
  return tooLong(value);
}

// Form -> field name -> (value, all values) => error message, or '' when valid.
// Login only checks the bcrypt length limit: PASSWORD_RULES apply to new passwords.
export const FORMS = {
  login: {
    email,
    password: (value) => (value ? tooLong(value) : 'Şifre alanı zorunludur.'),
  },
  register: {
    full_name: (value) => required(value, 'Ad soyad', 80),
    email,
    password: newPassword,
    password_repeat: (value, all) => {
      if (!value) return 'Şifreyi tekrar girin.';
      return value === all.password ? '' : 'Şifreler aynı değil.';
    },
  },
};

// Returns { field: message } with only the invalid fields.
export function validate(form, values) {
  const errors = {};
  for (const [name, check] of Object.entries(FORMS[form])) {
    const message = check(String(values[name] ?? ''), values);
    if (message) errors[name] = message;
  }
  return errors;
}
