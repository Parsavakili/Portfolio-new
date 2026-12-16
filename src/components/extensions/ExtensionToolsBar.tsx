import React, { useState } from 'react';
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
} from '../../services/extensions/extensionStore';
import { CustomAssistantModal } from './CustomAssistantModal';
import { OAuthConnectorsModal } from './OAuthConnectorsModal';

export interface ExtensionToolsBarProps {
  isRtl: boolean;
  onAssistantChanged?: (asst: CustomAssistantProfile | null) => void;
}

export const ExtensionToolsBar: React.FC<ExtensionToolsBarProps> = ({
  isRtl,
  onAssistantChanged,
}) => {
  const [prefs, setPrefs] = useState(() => extensionStore.getPreferences());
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
  };

  const handleTogglePractice = () => {
    const next = extensionStore.updatePreferences({
      practiceModeEnabled: !prefs.practiceModeEnabled,
    });
    setPrefs(next);
  };

  const handleToggleCitation = () => {
    const next = extensionStore.updatePreferences({
      citationVerifierEnabled: !prefs.citationVerifierEnabled,
    });
    setPrefs(next);
  };

  const handleSelectAssistant = (asst: CustomAssistantProfile) => {
    const next = extensionStore.updatePreferences({ activeAssistantId: asst.id });
    setPrefs(next);
    onAssistantChanged?.(asst);
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="flex flex-wrap items-center justify-between gap-1.5 px-3 py-1 bg-slate-950/60 border-b border-white/5 text-[11px]"
    >
      {/* Left: Assistant Selector & Educational Toggles */}
      <div className="flex flex-wrap items-center gap-1.5">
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
              ? 'border-purple-400/50 bg-purple-500/20 text-purple-200 font-semibold'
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
              ? 'border-amber-400/50 bg-amber-500/20 text-amber-200 font-semibold'
              : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
          }`}
        >
          <BookOpen className="h-3 w-3" />
          <span>{isRtl ? 'تمرین' : 'Practice'}</span>
        </button>

        {/* Citation Verifier Toggle */}
        <button
          type="button"
          onClick={handleToggleCitation}
          title={isRtl ? 'اعتبارسنجی ارجاعات و نقل‌قول‌ها' : 'One-click source citation verifier'}
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 border transition-colors ${
            prefs.citationVerifierEnabled
              ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 font-semibold'
              : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
          }`}
        >
          <CheckCircle className="h-3 w-3" />
          <span>{isRtl ? 'صحت‌سنجی منبع' : 'Citations'}</span>
        </button>
      </div>

      {/* Right: Cloud Connectors Trigger */}
      <button
        type="button"
        onClick={() => setConnectorsModalOpen(true)}
        className="inline-flex items-center gap-1 text-slate-400 hover:text-white text-[10px] rounded px-1.5 py-0.5 hover:bg-white/5 transition-colors"
      >
        <Link className="h-3 w-3" />
        <span>{isRtl ? 'اتصال به درایو/اسلک' : 'Connectors'}</span>
      </button>

      <CustomAssistantModal
        isOpen={assistantModalOpen}
        isRtl={isRtl}
        onClose={() => setAssistantModalOpen(false)}
        onSelectAssistant={handleSelectAssistant}
      />

      <OAuthConnectorsModal
        isOpen={connectorsModalOpen}
        isRtl={isRtl}
        onClose={() => setConnectorsModalOpen(false)}
      />
    </div>
  );
};
