import React, { useState } from 'react';
import {
  Bell,
  Download,
  HardDrive,
  Languages,
  Server,
} from 'lucide-react';
import {
  adminStore,
  type SystemAlertRule,
} from '../../../services/admin/adminStore';

interface SystemSettingsTabProps {
  isRtl: boolean;
  canEdit: boolean;
}

export const SystemSettingsTab: React.FC<SystemSettingsTabProps> = ({
  isRtl,
  canEdit,
}) => {
  const [alerts, setAlerts] = useState<SystemAlertRule[]>(() => adminStore.getCurrentConfig().systemAlerts);
  const [env] = useState<'Development' | 'Staging' | 'Production'>('Production');
  const [defaultLanguage] = useState<'fa' | 'en'>('fa');
  const [notice, setNotice] = useState<string | null>(null);

  const handleToggleAlert = (id: string) => {
    if (!canEdit) return;
    const updated = alerts.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a));
    setAlerts(updated);
    adminStore.saveConfig({ systemAlerts: updated }, 'Admin', 'Updated system alert rules');
  };

  const handleExportAuditTrail = () => {
    const logs = adminStore.getAuditLogs();
    const dataStr =
      'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(logs, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `parsa_ai_audit_trail_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();

    setNotice(isRtl ? 'فایل گزارش ممیزی امنیتی دانلود شد.' : 'Security audit trail exported as JSON.');
    setTimeout(() => setNotice(null), 3000);
  };

  return (
    <div className="space-y-6 text-slate-200">
      {/* Environment & Data Residency Indicator */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
              <Server className="h-4 w-4 text-cyan-400" />
              {isRtl ? 'محیط استقرار سیستم' : 'Active Deployment Env'}
            </span>
            <span className="rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-mono font-bold">
              {env}
            </span>
          </div>
          <div className="text-sm font-bold text-white">Google Cloud Europe / AIS Dev</div>
          <div className="text-[11px] text-slate-400">
            {isRtl ? 'پورت ۳۰۰۰ و سرور بلادرنگ Express + Vite' : 'Port 3000 • Zero-Timeout Express + Vite proxy'}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
              <Languages className="h-4 w-4 text-purple-400" />
              {isRtl ? 'زبان پیش‌فرض دستیار' : 'Localization Default'}
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-purple-300">
              {defaultLanguage === 'fa' ? 'فارسی (RTL)' : 'English (LTR)'}
            </span>
          </div>
          <div className="text-sm font-bold text-white">
            {isRtl ? 'فارسی راست‌چین (وزیرمتن)' : 'Persian RTL (Vazirmatn)'}
          </div>
          <div className="text-[11px] text-slate-400">
            {isRtl ? 'تشخیص خودکار جهت متن و زبان در ورودی' : 'Auto-detect direction on prompt entry'}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
              <HardDrive className="h-4 w-4 text-emerald-400" />
              {isRtl ? 'حاکمیت داده (Data Residency)' : 'Data Residency Policy'}
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
              EU-WEST
            </span>
          </div>
          <div className="text-sm font-bold text-white">Isolated Tenant Storage</div>
          <div className="text-[11px] text-slate-400">
            {isRtl ? 'عدم استفاده از چت‌ها برای آموزش مدل‌ها' : 'Zero model training on user conversation data'}
          </div>
        </div>
      </div>

      {/* Real-time Alert Notification Rules */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-cyan-400" />
              <span>{isRtl ? 'قوانین هشدارهای سیستمی و اعلان خطای بلادرنگ' : 'System Alerts & Webhook Thresholds'}</span>
            </h3>
            <p className="text-xs text-slate-400">
              {isRtl
                ? 'ارسال هشدار به ایمیل یا وبهوک در زمان افزایش نرخ خطا، تأخیر یا هزینه.'
                : 'Triggers automated alerts when error rates or spend breach SLAs.'}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {alerts.map((al) => (
            <div
              key={al.id}
              className="flex items-center justify-between rounded-xl border border-white/5 bg-slate-950/60 p-3.5 text-xs"
            >
              <div className="space-y-1">
                <div className="font-semibold text-white">{al.name}</div>
                <div className="text-[10px] text-slate-400 font-mono">
                  Metric: <span className="text-cyan-300">{al.metric}</span> • Threshold: <span className="text-amber-300">{al.threshold}</span>
                  {al.targetEmail && ` • Email: ${al.targetEmail}`}
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <span className="text-[10px] font-mono text-slate-400">
                  {al.enabled ? 'ACTIVE' : 'MUTED'}
                </span>
                <input
                  type="checkbox"
                  aria-label={isRtl ? `فعال‌سازی هشدار ${al.name}` : `Enable ${al.name} alert`}
                  disabled={!canEdit}
                  checked={al.enabled}
                  onChange={() => handleToggleAlert(al.id)}
                  className="h-4 w-4 rounded accent-cyan-500"
                />
              </label>
            </div>
          ))}
        </div>
      </div>

      {/* Enterprise Security Export */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900/50 p-5">
        <div>
          <h4 className="text-xs font-bold text-white flex items-center gap-2">
            <Download className="h-4 w-4 text-cyan-400" />
            <span>{isRtl ? 'خروجی کامل ممیزی امنیتی و انطباق (Access Audit Trail)' : 'Export Enterprise Compliance Audit Trail'}</span>
          </h4>
          <p className="text-xs text-slate-400 mt-0.5">
            {isRtl ? 'دریافت تمام لاگ‌های ثبت تغییرات ادمین در فرمت ساخت‌یافته JSON.' : 'Download complete audit log history for compliance and regulatory review.'}
          </p>
        </div>

        {notice && (
          <span className="text-xs font-semibold text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-3 py-1.5 rounded-xl">
            {notice}
          </span>
        )}

        <button
          type="button"
          onClick={handleExportAuditTrail}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{isRtl ? 'دانلود لاگ ممیزی (JSON)' : 'Download Audit JSON'}</span>
        </button>
      </div>
    </div>
  );
};
