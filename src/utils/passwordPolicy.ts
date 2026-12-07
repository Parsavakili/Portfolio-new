export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 32;
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;

const COMMON_WEAK_SUBSTRINGS = [
  'password',
  'qwerty',
  '123456',
  'admin123',
  'letmein',
  'welcome',
];

export interface PasswordChecks {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
  notWeakPattern: boolean;
}

export interface PasswordStrengthResult {
  checks: PasswordChecks;
  passedCount: number;
  score: 0 | 1 | 2 | 3 | 4;
  tier: 'empty' | 'weak' | 'fair' | 'good' | 'strong';
  isValid: boolean;
}

export function isValidUsername(username: string): boolean {
  return USERNAME_RE.test(username.trim());
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function evaluatePasswordStrength(
  password: string,
  username = ''
): PasswordStrengthResult {
  if (!password) {
    return {
      checks: {
        minLength: false,
        hasUpper: false,
        hasLower: false,
        hasNumber: false,
        hasSymbol: false,
        notWeakPattern: false,
      },
      passedCount: 0,
      score: 0,
      tier: 'empty',
      isValid: false,
    };
  }

  const lower = password.toLowerCase();
  const normalizedUser = normalizeUsername(username);
  const containsUsername =
    normalizedUser.length >= 3 && lower.includes(normalizedUser);
  const containsCommonWeak = COMMON_WEAK_SUBSTRINGS.some((sub) =>
    lower.includes(sub)
  );
  const onlyWhitespace = password.trim().length === 0;

  const checks: PasswordChecks = {
    minLength:
      password.length >= PASSWORD_MIN_LENGTH &&
      password.length <= PASSWORD_MAX_LENGTH,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSymbol: /[^A-Za-z0-9\s]/.test(password),
    notWeakPattern: !onlyWhitespace && !containsUsername && !containsCommonWeak,
  };

  const coreChecks = [
    checks.minLength,
    checks.hasUpper,
    checks.hasLower,
    checks.hasNumber,
    checks.hasSymbol,
  ];
  const passedCount = coreChecks.filter(Boolean).length;

  const isValid = passedCount === 5 && checks.notWeakPattern;

  let score: 0 | 1 | 2 | 3 | 4 = 1;
  let tier: PasswordStrengthResult['tier'] = 'weak';

  if (isValid && password.length >= 14) {
    score = 4;
    tier = 'strong';
  } else if (isValid) {
    score = 4;
    tier = 'strong';
  } else if (passedCount >= 4 && checks.notWeakPattern) {
    score = 3;
    tier = 'good';
  } else if (passedCount >= 3) {
    score = 2;
    tier = 'fair';
  } else {
    score = 1;
    tier = 'weak';
  }

  return {
    checks,
    passedCount,
    score,
    tier,
    isValid,
  };
}
