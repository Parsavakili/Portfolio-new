import React, { Suspense, lazy } from 'react';
import { Loader2, Lock, X } from 'lucide-react';
import type { LightboxImageState } from '../ChatWebMediaCards';

const LazyCustomerAccountBar = lazy(() =>
  import('../CustomerAccountBar').then((m) => ({ default: m.CustomerAccountBar }))
);
const LazyProjectContextDrawer = lazy(() =>
  import('../skills/ProjectContextDrawer').then((m) => ({
    default: m.ProjectContextDrawer,
  }))
);
const LazyPrivacyMemoryModal = lazy(() =>
  import('../user/PrivacyMemoryModal').then((m) => ({
    default: m.PrivacyMemoryModal,
  }))
);
const LazyInlineCanvasDrawer = lazy(() =>
  import('../chat/InlineCanvasDrawer').then((m) => ({
    default: m.InlineCanvasDrawer,
  }))
);
const LazyWebImageLightbox = lazy(() =>
  import('../ChatWebMediaCards').then((m) => ({
    default: m.WebImageLightbox,
  }))
);

interface ChatOverlaysProps {
  isRtl: boolean;
  isAuthenticated: boolean;
  currentSessionId: string;
  authDialogRef: React.RefObject<HTMLDivElement | null>;
  authModalOpen: boolean;
  setAuthModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  projectContextDrawerOpen: boolean;
  setProjectContextDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  privacyModalOpen: boolean;
  setPrivacyModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  messageCount: number;
  savedSessionCount: number;
  hasByokKey: boolean;
  byokProviderLabel?: string;
  onExportCurrentChatJson: () => string;
  onClearCurrentChat: () => void;
  onClearAllHistory: () => void;
  onClearByokKey: () => void;
  onResetToolPrefs: () => void;
  canvasOpen: boolean;
  setCanvasOpen: React.Dispatch<React.SetStateAction<boolean>>;
  canvasContent: string;
  setCanvasContent: React.Dispatch<React.SetStateAction<string>>;
  lightboxImage: LightboxImageState | null;
  setLightboxImage: React.Dispatch<React.SetStateAction<LightboxImageState | null>>;
  onRefreshProjectContext: () => void;
}

export const ChatOverlays: React.FC<ChatOverlaysProps> = ({
  isRtl,
  isAuthenticated,
  currentSessionId,
  authDialogRef,
  authModalOpen,
  setAuthModalOpen,
  projectContextDrawerOpen,
  setProjectContextDrawerOpen,
  privacyModalOpen,
  setPrivacyModalOpen,
  messageCount,
  savedSessionCount,
  hasByokKey,
  byokProviderLabel,
  onExportCurrentChatJson,
  onClearCurrentChat,
  onClearAllHistory,
  onClearByokKey,
  onResetToolPrefs,
  canvasOpen,
  setCanvasOpen,
  canvasContent,
  setCanvasContent,
  lightboxImage,
  setLightboxImage,
  onRefreshProjectContext,
}) => {
  return (
    <>
      {authModalOpen && !isAuthenticated && (
        <div
          ref={authDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={
            isRtl ? 'ورود یا ثبت‌نام حساب کاربری' : 'Sign in or create an account'
          }
          dir={isRtl ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setAuthModalOpen(false)}
        >
          <div
            data-allow-scroll="true"
            className="magma-popover max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl p-4 text-[#EAEAEE]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-2.5">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#FF5A36]" />
                <span className="magma-display-fa text-xs font-bold text-[#F6F6F9]">
                  {isRtl
                    ? 'ورود یا ثبت‌نام برای گفتگوی نامحدود و حافظه چت'
                    : 'Sign in or register for unlimited AI chat & history'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                aria-label={isRtl ? 'بستن پنجره ورود' : 'Close sign-in modal'}
                className="magma-key-indented inline-flex h-7 w-7 items-center justify-center rounded-full"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <Suspense
              fallback={
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#A6A6B4]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#FF5A36]" />
                  <span>
                    {isRtl ? 'در حال بارگذاری فرم ورود...' : 'Loading sign-in form...'}
                  </span>
                </div>
              }
            >
              <LazyCustomerAccountBar context="blog" />
            </Suspense>
          </div>
        </div>
      )}

      {projectContextDrawerOpen && (
        <Suspense fallback={null}>
          <LazyProjectContextDrawer
            isOpen={projectContextDrawerOpen}
            sessionId={currentSessionId}
            isRtl={isRtl}
            onClose={() => setProjectContextDrawerOpen(false)}
            onContextChanged={onRefreshProjectContext}
          />
        </Suspense>
      )}

      {privacyModalOpen && (
        <Suspense fallback={null}>
          <LazyPrivacyMemoryModal
            isOpen={privacyModalOpen}
            isRtl={isRtl}
            isAuthenticated={isAuthenticated}
            messageCount={messageCount}
            savedSessionCount={savedSessionCount}
            hasByokKey={hasByokKey}
            byokProviderLabel={byokProviderLabel}
            onExportCurrentChatJson={onExportCurrentChatJson}
            onClearCurrentChat={onClearCurrentChat}
            onClearAllHistory={onClearAllHistory}
            onClearByokKey={onClearByokKey}
            onResetToolPrefs={onResetToolPrefs}
            onClose={() => setPrivacyModalOpen(false)}
          />
        </Suspense>
      )}

      {canvasOpen && (
        <Suspense fallback={null}>
          <LazyInlineCanvasDrawer
            isOpen={canvasOpen}
            initialContent={canvasContent}
            isRtl={isRtl}
            onClose={() => setCanvasOpen(false)}
            onSave={(updated) => setCanvasContent(updated)}
          />
        </Suspense>
      )}

      {lightboxImage && (
        <Suspense fallback={null}>
          <LazyWebImageLightbox
            image={lightboxImage}
            isRtl={isRtl}
            onClose={() => setLightboxImage(null)}
          />
        </Suspense>
      )}
    </>
  );
};
