import React, { useState } from 'react';
import {
  Activity,
  Code2,
  Cpu,
  Database,
  Lock,
  Maximize2,
  Minimize2,
  Server,
  Shield,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  adminStore,
  type AdminRole,
  ROLE_PERMISSIONS,
} from '../../../services/admin/adminStore';
import { ModelManagerTab } from './ModelManagerTab';
import { PromptStudioTab } from './PromptStudioTab';
import { UserTierTab } from './UserTierTab';
import { AnalyticsTab } from './AnalyticsTab';
import { SafetyAuditTab } from './SafetyAuditTab';
import { KnowledgeBaseTab } from './KnowledgeBaseTab';
import { SkillsAdminTab } from './SkillsAdminTab';
import { SystemSettingsTab } from './SystemSettingsTab';

export type AdminModuleTabId =
  | 'models'
  | 'prompt_studio'
  | 'user_tiers'
  | 'analytics'
  | 'safety'
  | 'knowledge_base'
  | 'skills'
  | 'system';

export interface AiAdminDashboardProps {
  isOpen: boolean;
  isRtl: boolean;
  onClose: () => void;
  initialTab?: AdminModuleTabId;
}

export const AiAdminDashboard: React.FC<AiAdminDashboardProps> = ({
  isOpen,
  isRtl,
  onClose,
  initialTab = 'models',
}) => {
  const [activeTab, setActiveTab] = useState<AdminModuleTabId>(initialTab);
  const [activeRole, setActiveRole] = useState<AdminRole>(() =>
    adminStore.getActiveRole()
  );
  const [isMaximized, setIsMaximized] = useState(false);

  if (!isOpen) return null;

  const permissions = ROLE_PERMISSIONS[activeRole];

  const handleRoleChange = (role: AdminRole) => {
    setActiveRole(role);
    adminStore.setActiveRole(role);
  };

  const navItems = [
    {
      id: 'models' as const,
      labelEn: 'Models & Zero-Timeout',
      labelFa: 'مدل‌ها و عدم تایم‌اوت',
      icon: Cpu,
      allowed: permissions.canManageModels,
    },
    {
      id: 'prompt_studio' as const,
      labelEn: 'Prompt Studio & Eval',
      labelFa: 'استودیو پرامپت و ارزیابی',
      icon: Code2,
      allowed: permissions.canEditPrompts,
    },
    {
      id: 'user_tiers' as const,
      labelEn: 'User Tiers & Quotas',
      labelFa: 'سطوح کاربری و سهمیه‌ها',
      icon: Users,
      allowed: permissions.canManageUsersAndTiers,
    },
    {
      id: 'analytics' as const,
      labelEn: 'Analytics & 0-Token Cost',
      labelFa: 'تحلیل مصرف و صرفه‌جویی',
      icon: Activity,
      allowed: permissions.canViewAnalytics,
    },
    {
      id: 'safety' as const,
      labelEn: 'Safety & Audit Trail',
      labelFa: 'ایمنی و ممیزی سیستم',
      icon: ShieldAlert,
      allowed: permissions.canModerateAndAudit,
    },
    {
      id: 'knowledge_base' as const,
      labelEn: 'Knowledge Base & RAG',
      labelFa: 'پایگاه دانش و ایندکس RAG',
      icon: Database,
      allowed: permissions.canManageKnowledgeBase,
    },
    {
      id: 'skills' as const,
      labelEn: 'Skills & Extensions',
      labelFa: 'مدیریت مهارت‌ها',
      icon: Sparkles,
      allowed: permissions.canManageSkills,
    },
    {
      id: 'system' as const,
      labelEn: 'System & Alerts',
      labelFa: 'تنظیمات و هشدارها',
      icon: Server,
      allowed: permissions.canChangeSystemSettings,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-md"
    >
      <div
        className={`flex flex-col rounded-3xl border border-cyan-400/30 bg-[#070D19] shadow-2xl shadow-cyan-950/40 text-slate-100 overflow-hidden transition-all duration-300 ${
          isMaximized
            ? 'w-full h-full rounded-none'
            : 'w-full max-w-6xl max-h-[92vh] h-[850px]'
        }`}
      >
        {/* Top Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-slate-950/80 px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/40 bg-gradient-to-br from-cyan-500/20 to-blue-600/30 text-cyan-300 shadow-md shadow-cyan-950/30">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <span>{isRtl ? 'پنل فرماندهی و مدیریت هوش مصنوعی پارسا' : "Parsa's AI Studio Admin Dashboard"}</span>
                <span className="rounded bg-cyan-950/80 border border-cyan-400/30 px-2 py-0.5 text-[10px] font-mono text-cyan-300">
                  8-MODULE ARCHITECTURE
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">
                {isRtl ? 'مدیریت یکپارچه ارکستراسیون، سهمیه‌ها، پایگاه دانش و امنیت سیستم' : 'Unified RBAC governance for LLM orchestration, zero-timeout policies & knowledge bases'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* RBAC Role Switcher */}
            <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/80 px-2.5 py-1 text-xs">
              <Lock className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-[10px] text-slate-400">{isRtl ? 'نقش فعلی:' : 'Role:'}</span>
              <select
                value={activeRole}
                onChange={(e) => handleRoleChange(e.target.value as AdminRole)}
                className="bg-transparent font-bold text-white text-xs outline-none cursor-pointer"
              >
                <option value="super_admin" className="bg-slate-900 text-white">Super Admin</option>
                <option value="admin" className="bg-slate-900 text-white">Admin</option>
                <option value="editor" className="bg-slate-900 text-white">Editor</option>
                <option value="moderator" className="bg-slate-900 text-white">Moderator</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setIsMaximized(!isMaximized)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white transition-colors"
            >
              {isMaximized ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Left Module Sidebar + Right Tab Content */}
        <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
          {/* Module Navigation Tabs */}
          <div className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-e border-white/10 bg-slate-950/50 p-3 overflow-y-auto space-y-1">
            <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {isRtl ? 'ماژول‌های هشت‌گانه' : 'Admin Modules'}
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isSelected = activeTab === item.id;
              const isAllowed = item.allowed;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!isAllowed}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                    !isAllowed
                      ? 'opacity-40 cursor-not-allowed text-slate-500'
                      : isSelected
                        ? 'border border-cyan-400/60 bg-gradient-to-r from-cyan-500/20 to-blue-500/15 text-white shadow-md shadow-cyan-950/20'
                        : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Icon className={`h-4 w-4 shrink-0 ${isSelected ? 'text-cyan-400' : 'text-slate-400'}`} />
                    <span className="truncate">{isRtl ? item.labelFa : item.labelEn}</span>
                  </div>
                  {!isAllowed && (
                    <span className="text-[9px] font-mono text-rose-400">RESTRICTED</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Module Tab Content Pane */}
          <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-[#070D19]/90">
            {activeTab === 'models' && <ModelManagerTab isRtl={isRtl} canEdit={permissions.canManageModels} />}
            {activeTab === 'prompt_studio' && <PromptStudioTab isRtl={isRtl} canEdit={permissions.canEditPrompts} />}
            {activeTab === 'user_tiers' && <UserTierTab isRtl={isRtl} canEdit={permissions.canManageUsersAndTiers} />}
            {activeTab === 'analytics' && <AnalyticsTab isRtl={isRtl} />}
            {activeTab === 'safety' && <SafetyAuditTab isRtl={isRtl} canEdit={permissions.canModerateAndAudit} />}
            {activeTab === 'knowledge_base' && <KnowledgeBaseTab isRtl={isRtl} canEdit={permissions.canManageKnowledgeBase} />}
            {activeTab === 'skills' && <SkillsAdminTab isRtl={isRtl} canEdit={permissions.canManageSkills} />}
            {activeTab === 'system' && <SystemSettingsTab isRtl={isRtl} canEdit={permissions.canChangeSystemSettings} />}
          </div>
        </div>
      </div>
    </div>
  );
};
