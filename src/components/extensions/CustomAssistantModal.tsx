import React, { useState } from 'react';
import { useAccessibleDialog } from '../../utils/useAccessibleDialog';
import { Bot, X } from 'lucide-react';
import {
  extensionStore,
  type CustomAssistantProfile,
} from '../../services/extensions/extensionStore';

export interface CustomAssistantModalProps {
  isOpen: boolean;
  isRtl: boolean;
  onClose: () => void;
  onSelectAssistant: (assistant: CustomAssistantProfile) => void;
}

export const CustomAssistantModal: React.FC<CustomAssistantModalProps> = ({
  isOpen,
  isRtl,
  onClose,
  onSelectAssistant,
}) => {
  const [assistants, setAssistants] = useState<CustomAssistantProfile[]>(() =>
    extensionStore.getAssistants()
  );
  const [showCreate, setShowCreate] = useState(false);
  const [nameEn, setNameEn] = useState('');
  const [nameFa, setNameFa] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [selectedModel, setSelectedModel] = useState('nemotron-ultra-550b');
  const dialogRef = useAccessibleDialog(isOpen, onClose);

  if (!isOpen) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameEn.trim() || !systemPrompt.trim()) return;
    const newAsst: CustomAssistantProfile = {
      id: `asst_${Date.now().toString(36)}`,
      name: nameEn.trim(),
      nameFa: nameFa.trim() || nameEn.trim(),
      avatarIcon: 'Bot',
      systemPrompt: systemPrompt.trim(),
      defaultModelId: selectedModel,
      temperature: 0.2,
      tags: ['Custom'],
    };
    extensionStore.saveAssistant(newAsst);
    setAssistants(extensionStore.getAssistants());
    setShowCreate(false);
    setNameEn('');
    setNameFa('');
    setSystemPrompt('');
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      data-testid="extension-tools-modal"
      aria-label={isRtl ? 'دستیارهای تخصصی سفارشی' : 'Custom Personal Assistants'}
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md"
    >
      <div className="w-full max-w-xl rounded-3xl border border-cyan-400/30 bg-[#0B1220] p-5 shadow-2xl text-slate-100 space-y-4 max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-cyan-400" />
            <h3 className="text-xs font-bold text-white">
              {isRtl ? 'دستیارهای تخصصی سفارشی (Custom Personal Assistants)' : 'Custom Personal Assistants'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isRtl ? 'بستن دستیارهای سفارشی' : 'Close custom assistants'}
            className="rounded-lg p-1 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-3">
          {!showCreate ? (
            <>
              <div className="flex justify-between items-center">
                <span className="text-[11px] text-slate-400">
                  {isRtl ? 'انتخاب دستیار با پرامپت و مهارت‌های از پیش تنظیم‌شده:' : 'Select a personalized assistant:'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-semibold px-2.5 py-1"
                >
                  + {isRtl ? 'دستیار جدید' : 'New Assistant'}
                </button>
              </div>

              <div className="space-y-2">
                {assistants.map((asst) => (
                  <div
                    key={asst.id}
                    onClick={() => {
                      onSelectAssistant(asst);
                      onClose();
                    }}
                    className="p-3 rounded-2xl border border-white/10 bg-slate-900/50 hover:border-cyan-400/50 hover:bg-cyan-950/20 transition-all cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Bot className="h-4 w-4 text-cyan-400" />
                        <span className="font-semibold text-white text-xs">
                          {isRtl ? asst.nameFa : asst.name}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-cyan-300 bg-slate-800 px-2 py-0.5 rounded">
                        {asst.defaultModelId}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 line-clamp-2 italic">
                      "{asst.systemPrompt}"
                    </p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label htmlFor="custom-assistant-name-en" className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Name (English)
                </label>
                <input
                  id="custom-assistant-name-en"
                  type="text"
                  required
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="e.g. Physics & Quantum Solver"
                  className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-1.5 text-white"
                />
              </div>
              <div>
                <label htmlFor="custom-assistant-name-fa" className="text-[11px] font-semibold text-slate-300 block mb-1">
                  نام فارسی
                </label>
                <input
                  id="custom-assistant-name-fa"
                  type="text"
                  value={nameFa}
                  onChange={(e) => setNameFa(e.target.value)}
                  placeholder="مثال: متخصص فیزیک و محاسبات کوانتومی"
                  className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-1.5 text-white"
                />
              </div>
              <div>
                <label htmlFor="custom-assistant-system-prompt" className="text-[11px] font-semibold text-slate-300 block mb-1">
                  {isRtl ? 'دستورالعمل سیستمی و تخصص دستیار' : 'Custom System Instruction'}
                </label>
                <textarea
                  id="custom-assistant-system-prompt"
                  rows={4}
                  required
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  placeholder="Define role, tone, and domain expertise..."
                  className="w-full rounded-xl border border-white/10 bg-slate-950 p-2.5 text-white font-mono"
                />
              </div>

              <div>
                <label htmlFor="custom-assistant-default-model" className="text-[11px] font-semibold text-slate-300 block mb-1">
                  {isRtl ? 'مدل هوش مصنوعی پیش‌فرض' : 'Default AI Model'}
                </label>
                <select
                  id="custom-assistant-default-model"
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-1.5 text-xs text-white focus:outline-none"
                >
                  <option value="nemotron-ultra-550b">Nemotron Ultra 550B (Deep Reasoning)</option>
                  <option value="kimi-k3-pro">Kimi K3.1 Pro (Long Context / Code)</option>
                  <option value="glm-5-flash">GLM 5.3 Flash (High-Speed)</option>
                  <option value="gemini-2.5-pro">Gemini 2.5 Pro (Multimodal)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-white/10 px-3 py-1 text-slate-400"
                >
                  {isRtl ? 'انصراف' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-cyan-600 hover:bg-cyan-500 font-semibold text-white px-3.5 py-1"
                >
                  {isRtl ? 'ذخیره دستیار' : 'Create Assistant'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
