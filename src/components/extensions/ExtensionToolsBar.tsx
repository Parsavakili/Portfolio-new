import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Bot,
  CheckCircle,
  GraduationCap,
  Link,
} from 'lucide-react';
import {
  extensionStore,
  type CustomAssistantProfile,
  type ExtensionPreferences,
} from '../../services/extensions/extensionStore';
import { CustomAssistantModal } from './CustomAssistantModal';
import { OAuthConnectorsModal } from './OAuthConnectorsModal';

export interface ExtensionToolsBarProps {
  isRtl: boolean;
  variant?: 'all' | 'modes' | 'settings';
  layout?: 'default' | 'quick-grid';
  preferences?: ExtensionPreferences;
  onAssistantChanged?: (asst: CustomAssistantProfile | null) => void;
  onPreferencesChange?: (preferences: ExtensionPreferences) => void;
}

export const ExtensionToolsBar: React.FC<ExtensionToolsBarProps> = ({
  isRtl,
  variant = 'all',
  layout = 'default',
  preferences,
  onAssistantChanged,
  onPreferencesChange,
}) => {
  const showModes = variant !== 'settings';
  const showSettings = variant !== 'modes';
  const [prefs, setPrefs] = useState(() => preferences ?? extensionStore.getPreferences());
  useEffect(() => {
    if (preferences) setPrefs(preferences);
  }, [preferences]);
  const [assistants] = useState(() => extensionStore.getAssistants());
  const [assistantModalOpen, setAssistantModalOpen] = useState(false);
  const [connectorsModalOpen, setConnectorsModalOpen] = useState(false);

  const activeAssistant =
    assistants.find((a) => a.id === prefs.activeAssistantId) || null;

  const handleToggleTutor = () => {
    const next = extensionStore.updatePreferences({
      tutorModeEnabled: !prefs.tutorModeEnabled,
    });
    setPrefs(next);
    onPreferencesChange?.(next);
  };

  const handleTogglePractice = () => {
    const next = extensionStore.updatePreferences({
      practiceModeEnabled: !prefs.practiceModeEnabled,
    });
    setPrefs(next);
    onPreferencesChange?.(next);
  };

  const handleToggleCitation = () => {
    const next = extensionStore.updatePreferences({
      citationVerifierEnabled: !prefs.citationVerifierEnabled,
    });
    setPrefs(next);
    onPreferencesChange?.(next);
  };

  const handleSelectAssistant = (asst: CustomAssistantProfile) => {
    const next = extensionStore.updatePreferences({ activeAssistantId: asst.id });
    setPrefs(next);
    onPreferencesChange?.(next);
    onAssistantChanged?.(asst);
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`${layout === 'quick-grid' ? 'grid grid-cols-2 gap-2 text-[11px]' : 'flex flex-wrap items-center justify-between gap-1.5 text-[11px]'} ${variant === 'all' ? 'px-3 py-1 bg-slate-950/60 border-b border-white/5' : ''}`}
    >
      {/* Left: Assistant Selector & Educational Toggles */}
      <div className={layout === 'quick-grid' ? 'contents' : 'flex flex-wrap items-center gap-1.5'}>
        {showModes && (
          <>
        {/* Custom Assistant trigger */}
        <button
          type="button"
          onClick={() => setAssistantModalOpen(true)}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 border transition-colors ${
            activeAssistant
              ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200 font-semibold'
              : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
          }`}
        >
          <Bot className="h-3 w-3 text-cyan-400" />
          <span>{activeAssistant ? (isRtl ? activeAssistant.nameFa : activeAssistant.name) : (isRtl ? 'دستیار سفارشی' : 'Assistant')}</span>
        </button>

        {/* Tutor Mode Toggle */}
        <button
          type="button"
          onClick={handleToggleTutor}
          title={isRtl ? 'حالت تدریس سقراطی مرحله‌به‌مرحله' : 'Socratic step-by-step guidance'}
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 border transition-colors ${
            prefs.tutorModeEnabled
              ? 'border-cyan-400/45 bg-cyan-500/12 text-cyan-200 font-semibold'
              : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
          }`}
        >
          <GraduationCap className="h-3 w-3" />
          <span>{isRtl ? 'تدریس سقراطی' : 'Tutor'}</span>
        </button>

        {/* Practice Mode Toggle */}
        <button
          type="button"
          onClick={handleTogglePractice}
          title={isRtl ? 'حالت تمرین با بازخورد اصلاحی' : 'Corrective feedback & quiz evaluation'}
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 border transition-colors ${
            prefs.practiceModeEnabled
              ? 'border-cyan-400/45 bg-cyan-500/12 text-cyan-200 font-semibold'
              : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
          }`}
        >
          <BookOpen className="h-3 w-3" />
          <span>{isRtl ? 'تمرین' : 'Practice'}</span>
        </button>

          </>
        )}

        {showSettings && (
          <>
        {/* Citation Verifier Toggle */}
        <button
          type="button"
          onClick={handleToggleCitation}
          title={isRtl ? 'اعتبارسنجی ارجاعات و نقل‌قول‌ها' : 'One-click source citation verifier'}
          className={`inline-flex items-center gap-1 border transition-colors ${layout === 'quick-grid' ? 'min-h-10 w-full justify-center rounded-xl px-2 py-2 text-[11px]' : 'rounded-lg px-2 py-0.5'} ${
            prefs.citationVerifierEnabled
              ? 'border-cyan-400/45 bg-cyan-500/12 text-cyan-200 font-semibold'
              : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
          }`}
        >
          <CheckCircle className="h-3 w-3" />
          <span>{isRtl ? 'صحت‌سنجی منبع' : 'Citations'}</span>
        </button>
          </>
        )}
      </div>

      {/* Right: Cloud Connectors Trigger */}
      {showSettings && (
      <button
        type="button"
        onClick={() => setConnectorsModalOpen(true)}
        className={`inline-flex items-center gap-1 transition-colors ${layout === 'quick-grid' ? 'min-h-10 w-full justify-center rounded-xl border border-white/10 bg-white/5 px-2 py-2 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white' : 'rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-white/5 hover:text-white'}`}
      >
        <Link className="h-3 w-3" />
        <span>{isRtl ? 'اتصال به درایو/اسلک' : 'Connectors'}</span>
      </button>
      )}

      {typeof document !== 'undefined' && createPortal(
        <CustomAssistantModal
          isOpen={assistantModalOpen}
          isRtl={isRtl}
          onClose={() => setAssistantModalOpen(false)}
          onSelectAssistant={handleSelectAssistant}
        />,
        document.body
      )}

      {typeof document !== 'undefined' && createPortal(
        <OAuthConnectorsModal
          isOpen={connectorsModalOpen}
          isRtl={isRtl}
          onClose={() => setConnectorsModalOpen(false)}
        />,
        document.body
      )}
    </div>
  );
};
