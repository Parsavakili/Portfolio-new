import React from 'react';
import { parseProposalBlocks, projectContextStore } from '../../skills/projectContext';

interface MessageLivingProposalsProps {
  messageId: string;
  text: string;
  currentSessionId: string;
  isRtl: boolean;
  acceptedProposalKeys: Set<string>;
  onAcceptProposalKey: (key: string) => void;
  onRefreshProjectContext: () => void;
}

export const MessageLivingProposals: React.FC<MessageLivingProposalsProps> = ({
  messageId,
  text,
  currentSessionId,
  isRtl,
  acceptedProposalKeys,
  onAcceptProposalKey,
  onRefreshProjectContext,
}) => {
  const proposals = parseProposalBlocks(text);
  if (
    proposals.glossaryProposals.length === 0 &&
    proposals.adrProposals.length === 0
  ) {
    return null;
  }

  return (
    <div
      data-testid={`proposals-card-${messageId}`}
      className="magma-surface-raised mt-3 rounded-xl p-3 text-xs text-[#EAEAEE] space-y-2.5"
    >
      <div className="flex items-center justify-between border-b border-white/[0.08] pb-1.5 font-semibold text-[#F4F4F7]">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-[#FF5A36]" />
          {isRtl
            ? 'پیشنهادهای ثبت در زمینه پروژه (Living Context)'
            : 'Proposed Living Project Context'}
        </span>
        <span className="magma-mono text-[10px] text-[#8E8E9E]">
          {proposals.glossaryProposals.length + proposals.adrProposals.length}{' '}
          {isRtl ? 'مورد' : 'items'}
        </span>
      </div>

      {proposals.glossaryProposals.map((item, pIdx) => {
        const key = `glossary-${item.term}-${pIdx}`;
        const isAccepted = acceptedProposalKeys.has(key);
        return (
          <div
            key={key}
            className="flex items-start justify-between gap-3 rounded-lg border border-indigo-500/20 bg-indigo-900/30 p-2 text-[11px]"
          >
            <div className="flex-1 space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-indigo-500/30 px-1.5 py-0.2 text-[9px] font-mono text-indigo-200 uppercase">
                  Glossary
                </span>
                <strong className="text-white truncate">{item.term}</strong>
              </div>
              <p className="text-indigo-200/90 leading-relaxed text-[11px]">
                {item.definition}
              </p>
              {item.category && (
                <p className="text-[10px] text-indigo-300/60 italic">{item.category}</p>
              )}
            </div>
            <button
              type="button"
              disabled={isAccepted}
              onClick={() => {
                projectContextStore.addGlossaryEntry(currentSessionId, {
                  term: item.term,
                  definition: item.definition,
                  category: item.category,
                });
                onAcceptProposalKey(key);
                onRefreshProjectContext();
              }}
              className={`shrink-0 rounded-md px-2.5 py-1 text-[10px] font-medium transition-colors ${
                isAccepted
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-default'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm'
              }`}
            >
              {isAccepted
                ? isRtl
                  ? '✓ ذخیره شد'
                  : '✓ Saved'
                : isRtl
                  ? 'تأیید و ذخیره'
                  : 'Accept & Save'}
            </button>
          </div>
        );
      })}

      {proposals.adrProposals.map((adr, pIdx) => {
        const key = `adr-${adr.title}-${pIdx}`;
        const isAccepted = acceptedProposalKeys.has(key);
        return (
          <div
            key={key}
            className="flex items-start justify-between gap-3 rounded-lg border border-indigo-500/20 bg-indigo-900/30 p-2 text-[11px]"
          >
            <div className="flex-1 space-y-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-purple-500/30 px-1.5 py-0.2 text-[9px] font-mono text-purple-200 uppercase">
                  ADR
                </span>
                <strong className="text-white truncate">{adr.title}</strong>
              </div>
              <p className="text-indigo-200/90 leading-relaxed text-[11px]">
                <span className="text-indigo-300/70 font-semibold">
                  {isRtl ? 'تصمیم:' : 'Decision:'}{' '}
                </span>
                {adr.decision}
              </p>
              {adr.context && (
                <p className="text-[10px] text-indigo-300/60 leading-tight">
                  <span className="font-semibold">
                    {isRtl ? 'زمینه:' : 'Context:'}{' '}
                  </span>
                  {adr.context}
                </p>
              )}
              {adr.consequences && (
                <p className="text-[10px] text-indigo-300/60 leading-tight">
                  <span className="font-semibold">
                    {isRtl ? 'پیامدها:' : 'Consequences:'}{' '}
                  </span>
                  {adr.consequences}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={isAccepted}
              onClick={() => {
                projectContextStore.addAdrEntry(currentSessionId, {
                  title: adr.title,
                  context: adr.context,
                  decision: adr.decision,
                  consequences: adr.consequences,
                  status: adr.status ?? 'accepted',
                });
                onAcceptProposalKey(key);
                onRefreshProjectContext();
              }}
              className={`shrink-0 rounded-md px-2.5 py-1 text-[10px] font-medium transition-colors ${
                isAccepted
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-default'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm'
              }`}
            >
              {isAccepted
                ? isRtl
                  ? '✓ ذخیره شد'
                  : '✓ Saved'
                : isRtl
                  ? 'تأیید و ذخیره'
                  : 'Accept & Save'}
            </button>
          </div>
        );
      })}
    </div>
  );
};
