const HT_SECRET_ENV_KEYS = [
  'GEMINI_API_KEY',
  'NVIDIA_API_KEY',
  'CHATBOTHELPER_API_KEY',
  'ORCAROUTER_API_KEY',
  'CLOUDFLARE_API_TOKEN',
  'CLOUDFLARE_ACCOUNT_ID',
  'GITHUB_MODELS_TOKEN',
  'GITHUB_TOKEN',
  'MISTRAL_API_KEY',
  'OPENROUTER_API_KEY',
  'CEREBRAS_API_KEY',
  'SAMBANOVA_API_KEY',
  'GROQ_API_KEY',
  'SESSION_SECRET',
  'FIREBASE_SERVICE_ACCOUNT_JSON',
  'FIREBASE_SERVICE_ACCOUNT_JSON_BASE64',
  'ADMIN_USERNAME',
  'ADMIN_PASSWORD',
  'SMTP_PASS',
  'EMAIL_HOST_PASSWORD',
  'GMAIL_APP_PASSWORD',
  'RESEND_API_KEY',
  'TELEGRAM_BOT_TOKEN',
  'ORDER_WEBHOOK_URL',
  'SETTINGS_MASTER_KEY',
] as const;

const HT_SENSITIVE_FIELD_RE =
  /^(?:password|pass|secret|privateKey|private_key|apiKey|api_key|authorization|authHeader|smtpPass|gmailAppPassword|resendApiKey|telegramBotToken|webhookUrl|serviceAccount|rawKey|cfToken|cloudflareApiToken|cloudflareAccountId|accountId|githubToken)$/i;

export function htMaskSecretsString(input: unknown): string {
  if (input === null || input === undefined) return '';
  let masked = String(input)
    .replace(
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
      '[REDACTED_PRIVATE_KEY]'
    )
    .replace(/Bearer\s+[^\s,;"']+/gi, 'Bearer [REDACTED]')
    .replace(/\/accounts\/[a-zA-Z0-9_-]{8,64}\//gi, '/accounts/[REDACTED_ACCOUNT]/')
    .replace(/nvapi-[A-Za-z0-9_-]{8,}/gi, '[REDACTED_NVIDIA_KEY]')
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_GOOGLE_KEY]')
    .replace(/sk-(?:or-v1-)?[A-Za-z0-9_-]{12,}/gi, '[REDACTED_PROVIDER_KEY]')
    .replace(/\bre_[A-Za-z0-9_-]{12,}\b/g, '[REDACTED_RESEND_KEY]')
    .replace(/\b\d{7,12}:[A-Za-z0-9_-]{24,}\b/g, '[REDACTED_BOT_TOKEN]')
    .replace(
      /([?&](?:key|token|secret|password|pass|apiKey|api_key|auth)=)[^&\s"']+/gi,
      '$1[REDACTED]'
    )
    .replace(
      /\b(api[_-]?key|password|secret|token|authorization)\s*[:=]\s*["']?[^\s,;'"}\]]+/gi,
      '$1=[REDACTED]'
    );

  for (const envName of HT_SECRET_ENV_KEYS) {
    const val = String(process.env[envName] || '').trim();
    if (val.length >= 6 && masked.includes(val)) {
      masked = masked.split(val).join(`[REDACTED_${envName}]`);
    }
  }

  return masked;
}

export function htMaskSecretsDeep<T>(value: T, depth = 0): T {
  if (depth > 14 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return htMaskSecretsString(value) as unknown as T;
  }
  if (typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => htMaskSecretsDeep(item, depth + 1)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (HT_SENSITIVE_FIELD_RE.test(k) && typeof v === 'string' && v.length > 0) {
      out[k] = '[REDACTED]';
      continue;
    }
    out[k] = htMaskSecretsDeep(v, depth + 1);
  }
  return out as T;
}
