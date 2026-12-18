import nodemailer from 'nodemailer';
import { readServiceAccount } from '../firestoreStore';
import {
  isAllowedPublicSmtpHost,
  isAllowedPublicWebhookUrl,
  resolveAndValidateSmtpHost,
  resolveSmtpTlsOptions,
  sanitizeSmtpErrorDetail,
} from '../securityHelpers';
import { pingAiModel } from '../aiDiagnostics';
import type {
  HealthTreeMode,
  HealthTreeNode,
  HealthTreeRuntimeContext,
  HealthTreeStatus,
} from './types';
import { htMaskSecretsString } from './masking';

export function htWorstStatus(statuses: readonly HealthTreeStatus[]): HealthTreeStatus {
  const active = statuses.filter((s) => s !== 'unconfigured');
  if (active.length === 0) return 'unconfigured';
  if (active.includes('error')) return 'error';
  if (active.includes('degraded')) return 'degraded';
  if (active.includes('warning')) return 'warning';
  return 'healthy';
}

export function htModelStatusForPing(pingStatus: string, rawError?: string | null, httpStatus?: number | null, timedOut?: boolean): HealthTreeStatus {
  if (pingStatus === 'healthy') return 'healthy';
  if (pingStatus === 'slow') return 'degraded';
  if (pingStatus === 'missing_key') return 'unconfigured';
  if (
    timedOut ||
    httpStatus == null ||
    httpStatus === 402 ||
    httpStatus === 429 ||
    httpStatus === 503 ||
    /402|429|503|quota|rate limit|exhausted|credits|timeout|timed out|etimedout|econnreset|unavailable|overloaded|aborted|abort/i.test(rawError || '')
  ) {
    return 'warning';
  }
  return 'error';
}

async function htVerifySmtpTransport(opts: {
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  user?: string;
  pass?: string;
}): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const started = Date.now();
  const transporter = nodemailer.createTransport({
    host: opts.host,
    port: opts.port,
    secure: opts.secure,
    requireTLS: opts.requireTLS,
    ...(opts.user ? { auth: { user: opts.user, pass: opts.pass || '' } } : {}),
    connectionTimeout: 3500,
    greetingTimeout: 3500,
    socketTimeout: 4000,
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const verifyPromise = transporter.verify().then(
      () => ({ ok: true as const }),
      (err: unknown) => ({
        ok: false as const,
        error: sanitizeSmtpErrorDetail(err instanceof Error ? err.message : String(err), 160),
      })
    );
    const timeoutPromise = new Promise<{ ok: false; error: string }>((resolve) => {
      timer = setTimeout(() => {
        resolve({ ok: false, error: 'SMTP verify handshake exceeded 4000ms limit.' });
      }, 4000);
    });
    const res = await Promise.race([verifyPromise, timeoutPromise]);
    return {
      ok: res.ok,
      latencyMs: Math.max(0, Date.now() - started),
      ...(!res.ok ? { error: res.error } : {}),
    };
  } finally {
    if (timer) clearTimeout(timer);
    try {
      transporter.close();
    } catch {
      // Ignore close error
    }
  }
}

export async function htProbeVercelServerBranch(
  mode: HealthTreeMode,
  ctx: HealthTreeRuntimeContext,
  targetNodeId?: string
): Promise<HealthTreeNode> {
  const isVercelEnv = Boolean(process.env.VERCEL || process.env.VERCEL_REGION);
  const auth = ctx.getAuthSummary();
  const counts = ctx.getStoreCounts();
  const rssMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;

  const runtimeNode: HealthTreeNode = {
    id: 'vercel-runtime',
    labelEn: isVercelEnv ? 'Vercel Serverless Runtime' : 'Primary API Runtime',
    labelFa: isVercelEnv ? 'زمان‌اجرای سرورلس Vercel' : 'زمان‌اجرای اصلی API',
    branch: 'vercel',
    status: 'healthy',
    latencyMs: 0,
    summaryEn: isVercelEnv
      ? `Running on Vercel (${process.env.VERCEL_REGION || 'auto'}), RSS ${rssMb} MiB.`
      : `Node ${process.version} primary API online (${rssMb} MiB RSS).`,
    summaryFa: isVercelEnv
      ? `فعال روی سرورلس Vercel (${process.env.VERCEL_REGION || 'auto'})، حافظه ${rssMb} مگابایت.`
      : `سرور اصلی Node ${process.version} فعال است (${rssMb} مگابایت).`,
    metrics: {
      nodeVersion: process.version,
      vercelRegion: process.env.VERCEL_REGION || null,
      fluidEnabled: Boolean(process.env.VERCEL_FLUID || process.env.VERCEL),
      rssMb,
      maxBodyMb: 3.5,
    },
  };

  const authWarn = !auth.hasAdminAccount && !auth.envCredentialsConfigured;
  const authNode: HealthTreeNode = {
    id: 'vercel-auth',
    labelEn: 'Admin Auth & Sessions',
    labelFa: 'احراز هویت مدیر و نشست‌ها',
    branch: 'vercel',
    status: authWarn
      ? 'warning'
      : auth.sessionSecretMode === 'ephemeral'
        ? 'warning'
        : 'healthy',
    latencyMs: 0,
    summaryEn: authWarn
      ? 'Admin account not yet claimed and ADMIN_USERNAME/ADMIN_PASSWORD not set.'
      : `Sessions signed via ${auth.sessionSecretMode} secret; admin auth active.`,
    summaryFa: authWarn
      ? 'حساب مدیر هنوز تنظیم نشده و متغیرهای ADMIN_USERNAME/ADMIN_PASSWORD هم خالی هستند.'
      : `نشست‌ها با کلید ${auth.sessionSecretMode} امضا می‌شوند و ورود مدیر فعال است.`,
    metrics: {
      hasAdminAccount: auth.hasAdminAccount,
      envCredentialsConfigured: auth.envCredentialsConfigured,
      googleClientIdConfigured: auth.googleClientIdConfigured,
      sessionSecretMode: auth.sessionSecretMode,
    },
    ...(auth.sessionSecretMode === 'ephemeral'
      ? {
          causeEn: 'SESSION_SECRET is ephemeral; admin tokens reset after cold restarts.',
          causeFa: 'کلید SESSION_SECRET موقت است؛ با ریستارت سرور، نشست‌ها منقضی می‌شوند.',
          fixStepsEn: [
            'Set SESSION_SECRET in Vercel & Render Environment Variables, or enable Firestore.',
          ],
          fixStepsFa: [
            'متغیر SESSION_SECRET را در تنظیمات محیطی Vercel و Render ثبت کنید یا Firestore را متصل کنید.',
          ],
        }
      : {}),
  };

  const hasGeminiKey = Boolean((process.env.GEMINI_API_KEY || '').trim());
  let geminiStatus: HealthTreeStatus = hasGeminiKey ? 'healthy' : 'error';
  let geminiLatency: number | null = null;
  let geminiCauseEn: string | undefined;
  let geminiCauseFa: string | undefined;
  const shouldPingGemini =
    hasGeminiKey && (mode === 'deep' || targetNodeId === 'vercel-gemini-light');

  if (shouldPingGemini) {
    const ping = await pingAiModel('gemini-3.5-flash-lite', 'gemini:server');
    geminiLatency = ping.totalMs;
    if (ping.status === 'failed' || ping.status === 'missing_key') {
      geminiStatus = ping.status === 'missing_key' ? 'unconfigured' : 'error';
      geminiCauseEn = ping.rawError || 'Gemini live ping failed.';
      geminiCauseFa = 'تست زنده مدل Gemini با خطا مواجه شد.';
    } else if (ping.status === 'slow') {
      geminiStatus = 'degraded';
    }
  }

  const geminiNode: HealthTreeNode = {
    id: 'vercel-gemini-light',
    labelEn: 'Vercel Direct Gemini Path',
    labelFa: 'مسیر مستقیم Gemini روی Vercel',
    branch: 'vercel',
    status: geminiStatus,
    latencyMs: geminiLatency,
    summaryEn: !hasGeminiKey
      ? 'GEMINI_API_KEY is missing in this runtime environment.'
      : shouldPingGemini
        ? `Live ping ${geminiStatus} (${geminiLatency ?? 0}ms).`
        : 'GEMINI_API_KEY configured for fast Vercel direct path & failover.',
    summaryFa: !hasGeminiKey
      ? 'کلید GEMINI_API_KEY در این سرور تنظیم نشده است.'
      : shouldPingGemini
        ? `پاسخ تست زنده: ${geminiStatus} (${geminiLatency ?? 0} میلی‌ثانیه).`
        : 'کلید GEMINI_API_KEY برای مسیر سریع Vercel و بازیابی اضطراری آماده است.',
    metrics: {
      geminiKeyConfigured: hasGeminiKey,
      deepVerified: shouldPingGemini,
    },
    ...(geminiCauseEn
      ? { causeEn: htMaskSecretsString(geminiCauseEn), causeFa: geminiCauseFa }
      : {}),
    ...(!hasGeminiKey
      ? {
          causeEn: 'GEMINI_API_KEY environment variable is empty.',
          causeFa: 'متغیر محیطی GEMINI_API_KEY خالی است.',
          fixStepsEn: ['Add GEMINI_API_KEY to Vercel and Render environment variables.'],
          fixStepsFa: ['کلید GEMINI_API_KEY را در Vercel و Render وارد کنید.'],
        }
      : {}),
  };

  const shopBlogNode: HealthTreeNode = {
    id: 'vercel-shop-blog',
    labelEn: 'Shop, CMS & Blog APIs',
    labelFa: 'API فروشگاه، محتوا و وبلاگ',
    branch: 'vercel',
    status: 'healthy',
    latencyMs: 0,
    summaryEn: `${counts.shopProducts} products, ${counts.shopOrders} orders, ${counts.blogPosts} blog posts active.`,
    summaryFa: `${counts.shopProducts} محصول، ${counts.shopOrders} سفارش و ${counts.blogPosts} مقاله وبلاگ فعال است.`,
    metrics: {
      shopProducts: counts.shopProducts,
      shopOrders: counts.shopOrders,
      shopCoupons: counts.shopCoupons,
      blogPosts: counts.blogPosts,
      cmsItems: counts.cmsItems,
    },
  };

  const children = [runtimeNode, authNode, geminiNode, shopBlogNode];
  return {
    id: 'vercel-branch',
    labelEn: 'Vercel Frontend & Direct APIs',
    labelFa: 'فرانت‌اند و APIهای مستقیم Vercel',
    branch: 'vercel',
    status: htWorstStatus(children.map((c) => c.status)),
    latencyMs: geminiLatency ?? 0,
    summaryEn: `${children.filter((c) => c.status === 'healthy').length}/${children.length} core checks healthy.`,
    summaryFa: `${children.filter((c) => c.status === 'healthy').length} از ${children.length} بخش اصلی سالم است.`,
    children,
  };
}

export async function htProbeDatabaseBranch(
  mode: HealthTreeMode,
  ctx: HealthTreeRuntimeContext,
  targetNodeId?: string
): Promise<HealthTreeNode> {
  const backend = ctx.storageBackend();
  const ephemeral = ctx.storageIsEphemeral();
  const reason = ctx.firestoreUnavailableReason();
  const counts = ctx.getStoreCounts();
  const sa = readServiceAccount();
  const saProjectId =
    typeof sa?.project_id === 'string'
      ? sa.project_id
      : typeof sa?.projectId === 'string'
        ? sa.projectId
        : null;

  const saNode: HealthTreeNode = {
    id: 'db-firebase-sa',
    labelEn: 'Firebase Service Account',
    labelFa: 'گواهی سرویس فایربیس',
    branch: 'database',
    status: sa ? 'healthy' : 'warning',
    latencyMs: 0,
    summaryEn: sa
      ? `Valid credentials for project "${saProjectId ?? 'configured'}".`
      : 'FIREBASE_SERVICE_ACCOUNT_JSON(_BASE64) is not configured in this environment.',
    summaryFa: sa
      ? `گواهی معتبر برای پروژه «${saProjectId ?? 'configured'}» بارگذاری شد.`
      : 'گواهی سرویس فایربیس در این محیط تنظیم نشده است.',
    metrics: {
      configured: Boolean(sa),
      projectId: saProjectId,
    },
    ...(!sa
      ? {
          causeEn: reason
            ? `Firestore disabled (${reason}).`
            : 'Missing FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_SERVICE_ACCOUNT_JSON_BASE64.',
          causeFa: 'متغیر گواهی سرویس فایربیس وجود ندارد یا نامعتبر است.',
          fixStepsEn: [
            'Set FIREBASE_SERVICE_ACCOUNT_JSON_BASE64 in Vercel Environment Variables.',
          ],
          fixStepsFa: [
            'متغیر FIREBASE_SERVICE_ACCOUNT_JSON_BASE64 را در تنظیمات Vercel اضافه کنید.',
          ],
        }
      : {}),
  };

  let pingStatus: HealthTreeStatus = backend === 'firestore' ? 'healthy' : ephemeral ? 'error' : 'warning';
  let pingLatency: number | null = null;
  let pingError: string | undefined;

  if (backend === 'firestore' && (mode === 'deep' || !targetNodeId || targetNodeId === 'db-firestore-ping')) {
    const ping = await ctx.testFirestorePing();
    pingLatency = ping.latencyMs;
    if (!ping.ok) {
      pingStatus = 'error';
      pingError = ping.error || 'Firestore read probe failed.';
    }
  }

  const storageNode: HealthTreeNode = {
    id: 'db-firestore-ping',
    labelEn: 'Firestore Persistence & Ping',
    labelFa: 'ذخیره‌سازی Firestore و پینگ زنده',
    branch: 'database',
    status: pingStatus,
    latencyMs: pingLatency,
    summaryEn:
      backend === 'firestore'
        ? pingError
          ? `Firestore ping error: ${pingError}`
          : `Active backend: firestore${pingLatency !== null ? ` (${pingLatency}ms read)` : ''}.`
        : ephemeral
          ? `EPHEMERAL storage (${backend}); changes will be wiped on serverless restarts!`
          : `Local storage backend active: ${backend}.`,
    summaryFa:
      backend === 'firestore'
        ? pingError
          ? `خطا در پینگ Firestore: ${pingError}`
          : `دیتابیس ابری Firestore فعال است${pingLatency !== null ? ` (${pingLatency}ms)` : ''}.`
        : ephemeral
          ? `ذخیره‌سازی موقت (${backend})! تغییرات پس از ریستارت سرورلس پاک می‌شوند.`
          : `ذخیره‌سازی محلی (${backend}) فعال است.`,
    metrics: {
      backend,
      ephemeral,
      unavailableReason: reason,
    },
    ...(pingError || ephemeral
      ? {
          causeEn: pingError || `Firestore unavailable (${reason ?? 'unknown'}).`,
          causeFa: pingError
            ? 'ارتباط مستقیم با Firestore برقرار نشد.'
            : `ذخیره‌سازی روی /tmp موقت است (${reason ?? 'no-credentials'}).`,
          fixStepsEn: [
            'Verify Firebase project billing/IAM permissions and FIREBASE_SERVICE_ACCOUNT_JSON_BASE64.',
          ],
          fixStepsFa: [
            'دسترسی IAM و مقدار FIREBASE_SERVICE_ACCOUNT_JSON_BASE64 را بررسی کنید.',
          ],
        }
      : {}),
  };

  const collectionsNode: HealthTreeNode = {
    id: 'db-collections-audit',
    labelEn: 'Collections Record Audit',
    labelFa: 'آمار کالکشن‌های دیتابیس',
    branch: 'database',
    status: 'healthy',
    latencyMs: 0,
    summaryEn: `Settings: ${counts.hasSiteSettings ? 'custom' : 'defaults'} | CMS: ${counts.cmsItems} | Orders: ${counts.shopOrders} | Customers: ${counts.shopCustomers}.`,
    summaryFa: `تنظیمات: ${counts.hasSiteSettings ? 'سفارشی' : 'پیش‌فرض'} | آیتم‌های CMS: ${counts.cmsItems} | سفارش‌ها: ${counts.shopOrders} | مشتریان: ${counts.shopCustomers}.`,
    metrics: {
      hasSiteSettings: counts.hasSiteSettings,
      settingsUpdatedAt: counts.settingsUpdatedAt,
      cmsItems: counts.cmsItems,
      shopProducts: counts.shopProducts,
      shopOrders: counts.shopOrders,
      blogPosts: counts.blogPosts,
      blogComments: counts.blogComments,
      guestbookEntries: counts.guestbookEntries,
      contactMessages: counts.contactMessages,
      shopCustomers: counts.shopCustomers,
      shopCoupons: counts.shopCoupons,
    },
  };

  const children = [saNode, storageNode, collectionsNode];
  return {
    id: 'database-branch',
    labelEn: 'Database & Firebase Firestore',
    labelFa: 'دیتابیس و Firebase Firestore',
    branch: 'database',
    status: htWorstStatus(children.map((c) => c.status)),
    latencyMs: pingLatency ?? 0,
    summaryEn: `Backend: ${backend}${pingLatency !== null ? ` (${pingLatency}ms)` : ''}.`,
    summaryFa: `بک‌اند فعال: ${backend}${pingLatency !== null ? ` (${pingLatency}ms)` : ''}.`,
    children,
  };
}

export async function htProbeCommsBranch(
  mode: HealthTreeMode,
  ctx: HealthTreeRuntimeContext,
  targetNodeId?: string
): Promise<HealthTreeNode> {
  const cfg = ctx.getNotificationSummary();

  // Strictly NON-SENDING SMTP / Gmail verification (effective config + optional transporter.verify())
  let smtpStatus: HealthTreeStatus = 'unconfigured';
  let smtpLatency: number | null = null;
  let smtpVerifyDetail: string | undefined;
  let smtpVerifiedOk: boolean | null = null;

  const hasEmailChannel = cfg.gmailConfigured || cfg.smtpConfigured;
  if (hasEmailChannel) {
    smtpStatus = 'healthy';
    if (cfg.smtpMissingPassword || cfg.decryptionWarnings.gmail || cfg.decryptionWarnings.smtp) {
      smtpStatus = 'error';
      smtpVerifyDetail = cfg.smtpMissingPassword
        ? 'SMTP username is configured without a password.'
        : 'Encrypted mail credentials failed to decrypt under current SESSION_SECRET.';
    } else if (cfg.smtpResendHost || cfg.smtpWebmailFromMismatch) {
      smtpStatus = 'warning';
      smtpVerifyDetail = cfg.smtpResendHost
        ? 'Custom SMTP host points to Resend; prefer dedicated Resend API integration.'
        : 'Custom SMTP sender domain does not match webmail login account.';
    } else if (mode === 'deep' || targetNodeId === 'comms-smtp-gmail') {
      if (cfg.gmailConfigured) {
        const verify = await htVerifySmtpTransport({
          host: 'smtp.gmail.com',
          port: 465,
          secure: true,
          requireTLS: false,
          user: cfg.gmailUser,
          pass: cfg.gmailAppPassword,
        });
        smtpLatency = verify.latencyMs;
        smtpVerifiedOk = verify.ok;
        if (!verify.ok) {
          smtpStatus = 'error';
          smtpVerifyDetail = verify.error || 'Gmail SMTP verify() failed.';
        }
      } else if (cfg.smtpConfigured) {
        if (!isAllowedPublicSmtpHost(cfg.smtpHost)) {
          smtpStatus = 'error';
          smtpVerifyDetail = 'SMTP host blocked by SSRF policy.';
        } else {
          const checked = await resolveAndValidateSmtpHost(cfg.smtpHost);
          if (!checked.ok) {
            smtpStatus = 'error';
            smtpVerifyDetail = 'SMTP host DNS check failed or points to private IP.';
          } else {
            const tls = resolveSmtpTlsOptions(cfg.smtpPort, cfg.smtpSecure);
            const verify = await htVerifySmtpTransport({
              host: checked.host,
              port: cfg.smtpPort,
              secure: tls.secure,
              requireTLS: tls.requireTLS,
              user: cfg.smtpUser || undefined,
              pass: cfg.smtpPass || undefined,
            });
            smtpLatency = verify.latencyMs;
            smtpVerifiedOk = verify.ok;
            if (!verify.ok) {
              smtpStatus = 'error';
              smtpVerifyDetail = verify.error || 'Custom SMTP verify() failed.';
            }
          }
        }
      }
    }
  }

  const smtpNode: HealthTreeNode = {
    id: 'comms-smtp-gmail',
    labelEn: 'Email SMTP / Gmail (Non-Sending)',
    labelFa: 'ایمیل SMTP و جیمیل (بدون ارسال ایمیل)',
    branch: 'comms',
    status: smtpStatus,
    latencyMs: smtpLatency,
    summaryEn: !hasEmailChannel
      ? 'No Gmail App Password or Custom SMTP configured.'
      : smtpVerifyDetail
        ? smtpVerifyDetail
        : smtpVerifiedOk
          ? `SMTP handshake verified in ${smtpLatency}ms (0 emails sent).`
          : `Primary order: ${cfg.providerOrder.join(' -> ')} (ready, 0 emails sent).`,
    summaryFa: !hasEmailChannel
      ? 'تنظیمات جیمیل یا سرور SMTP وارد نشده است.'
      : smtpVerifyDetail
        ? htMaskSecretsString(smtpVerifyDetail)
        : smtpVerifiedOk
          ? `اتصال SMTP در ${smtpLatency} میلی‌ثانیه تایید شد (بدون ارسال ایمیل).`
          : `اولویت ارسال: ${cfg.providerOrder.join(' -> ')} (آماده، بدون ارسال تست).`,
    metrics: {
      gmailConfigured: cfg.gmailConfigured,
      smtpConfigured: cfg.smtpConfigured,
      smtpHost: cfg.smtpHost || null,
      smtpPort: cfg.smtpConfigured ? cfg.smtpPort : null,
      verifiedWithoutSending: Boolean(smtpVerifiedOk),
    },
    ...(smtpVerifyDetail
      ? {
          causeEn: htMaskSecretsString(smtpVerifyDetail),
          causeFa: 'تنظیمات یا دست‌تکانی احراز هویت SMTP با خطا مواجه شد.',
          fixStepsEn: [
            'Check Gmail App Password (16 characters, 2FA required) or SMTP host/port/TLS credentials in Admin Notifications.',
          ],
          fixStepsFa: [
            'رمز App Password جیمیل یا اطلاعات هاست/پورت SMTP را در بخش اعلان‌های پنل مدیریت بررسی کنید.',
          ],
        }
      : {}),
  };

  const resendNode: HealthTreeNode = {
    id: 'comms-resend-api',
    labelEn: 'Resend Transactional Fallback',
    labelFa: 'سرویس پشتیبان ایمیل Resend',
    branch: 'comms',
    status: cfg.decryptionWarnings.resend
      ? 'error'
      : cfg.resendConfigured
        ? 'healthy'
        : 'unconfigured',
    latencyMs: 0,
    summaryEn: cfg.decryptionWarnings.resend
      ? 'Stored RESEND_API_KEY could not be decrypted.'
      : cfg.resendConfigured
        ? 'Resend API key configured as fallback mail channel.'
        : 'Resend API key not configured (optional if Gmail/SMTP is active).',
    summaryFa: cfg.decryptionWarnings.resend
      ? 'کلید ذخیره‌شده Resend رمزگشایی نشد.'
      : cfg.resendConfigured
        ? 'کلید Resend برای ارسال ایمیل پشتیبان فعال است.'
        : 'کلید Resend تنظیم نشده است (در صورت فعال بودن جیمیل/SMTP اختیاری است).',
    metrics: {
      resendConfigured: cfg.resendConfigured,
      notifyEmailConfigured: cfg.notifyEmailConfigured,
    },
  };

  const webhookOk = !cfg.webhookConfigured || isAllowedPublicWebhookUrl(cfg.webhookUrl);
  const tgWebhookNode: HealthTreeNode = {
    id: 'comms-telegram-webhook',
    labelEn: 'Telegram Bot & Webhooks',
    labelFa: 'ربات تلگرام و وب‌هوک‌ها',
    branch: 'comms',
    status:
      cfg.decryptionWarnings.telegram || !webhookOk
        ? 'error'
        : cfg.telegramConfigured || cfg.webhookConfigured
          ? 'healthy'
          : 'unconfigured',
    latencyMs: 0,
    summaryEn: !webhookOk
      ? 'Configured webhook URL rejected by SSRF guard.'
      : cfg.telegramConfigured || cfg.webhookConfigured
        ? `Telegram: ${cfg.telegramConfigured ? 'ready' : 'off'} | Webhook: ${cfg.webhookConfigured ? 'ready' : 'off'}.`
        : 'Telegram & Webhook channels not configured (optional).',
    summaryFa: !webhookOk
      ? 'آدرس وب‌هوک توسط گارد امنیتی SSRF مسدود شد.'
      : cfg.telegramConfigured || cfg.webhookConfigured
        ? `تلگرام: ${cfg.telegramConfigured ? 'فعال' : 'خاموش'} | وب‌هوک: ${cfg.webhookConfigured ? 'فعال' : 'خاموش'}.`
        : 'کانال‌های تلگرام و وب‌هوک تنظیم نشده‌اند (اختیاری).',
    metrics: {
      telegramConfigured: cfg.telegramConfigured,
      webhookConfigured: cfg.webhookConfigured,
      webhookPolicyValid: webhookOk,
    },
  };

  const children = [smtpNode, resendNode, tgWebhookNode];
  const activeStatuses = children
    .map((c) => c.status)
    .filter((s) => s !== 'unconfigured');
  const branchStatus: HealthTreeStatus =
    activeStatuses.length > 0 ? htWorstStatus(activeStatuses) : 'unconfigured';

  return {
    id: 'comms-branch',
    labelEn: 'Notifications, SMTP & Webhooks',
    labelFa: 'اعلان‌ها، ایمیل SMTP و وب‌هوک',
    branch: 'comms',
    status: branchStatus,
    latencyMs: smtpLatency ?? 0,
    summaryEn: hasEmailChannel || cfg.resendConfigured ? 'Transactional mail ready (0 emails sent).' : 'No mail channel configured.',
    summaryFa: hasEmailChannel || cfg.resendConfigured ? 'کانال ایمیل آماده است (بدون ارسال تست).' : 'کانال ایمیلی تنظیم نشده است.',
    children,
  };
}
