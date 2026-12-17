import React, { Suspense, lazy } from 'react';
import { Loader2, Lock, X } from 'lucide-react';
import { useCustomerStore } from '../../store/useCustomerStore';
import type { TierActorContext } from '../../services/tiers';
import {
  WebImageLightbox,
  type LightboxImageState,
} from '../ChatWebMediaCards';
import { ProjectContextDrawer, SkillStoreModal } from '../skills';
import { InlineCanvasDrawer } from '../chat';
import { AccountModal, HelpCenterModal, PrivacyMemoryModal } from '../user';

const LazyCustomerAccountBar = lazy(() =>
  import('../CustomerAccountBar').then((m) => ({ default: m.CustomerAccountBar }))
);

interface ChatOverlaysProps {
  isRtl: boolean;
  isAuthenticated: boolean;
  userId: string;
  userTier: TierActorContext['tier'];
  currentSessionId: string;
  authDialogRef: React.RefObject<HTMLDivElement | null>;
  authModalOpen: boolean;
  setAuthModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  projectContextDrawerOpen: boolean;
  setProjectContextDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  skillStoreModalOpen: boolean;
  setSkillStoreModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  accountModalOpen: boolean;
  setAccountModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  privacyModalOpen: boolean;
  setPrivacyModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  helpModalOpen: boolean;
  setHelpModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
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
  userId,
  userTier,
  currentSessionId,
  authDialogRef,
  authModalOpen,
  setAuthModalOpen,
  projectContextDrawerOpen,
  setProjectContextDrawerOpen,
  skillStoreModalOpen,
  setSkillStoreModalOpen,
  accountModalOpen,
  setAccountModalOpen,
  privacyModalOpen,
  setPrivacyModalOpen,
  helpModalOpen,
  setHelpModalOpen,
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
      {/* Universal Guest Login / Register Modal (works across 3D, 2D, Blog, Store & Fullscreen) */}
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
      <ProjectContextDrawer
        isOpen={projectContextDrawerOpen}
        sessionId={currentSessionId}
        isRtl={isRtl}
        onClose={() => setProjectContextDrawerOpen(false)}
        onContextChanged={onRefreshProjectContext}
      />
      <SkillStoreModal
        isOpen={skillStoreModalOpen}
        isRtl={isRtl}
        onClose={() => setSkillStoreModalOpen(false)}
        onStoreChanged={onRefreshProjectContext}
      />
      <AccountModal
        isOpen={accountModalOpen}
        isRtl={isRtl}
        isAuthenticated={isAuthenticated}
        userEmail={userId}
        userTier={userTier}
        onClose={() => setAccountModalOpen(false)}
        onLoginSuccess={() => setAccountModalOpen(false)}
        onLogout={() => {
          useCustomerStore.getState().logout?.();
          setAccountModalOpen(false);
        }}
      />
      <PrivacyMemoryModal
        isOpen={privacyModalOpen}
        isRtl={isRtl}
        onClose={() => setPrivacyModalOpen(false)}
      />
      <HelpCenterModal
        isOpen={helpModalOpen}
        isRtl={isRtl}
        onClose={() => setHelpModalOpen(false)}
      />
      <InlineCanvasDrawer
        isOpen={canvasOpen}
        initialContent={canvasContent}
        isRtl={isRtl}
        onClose={() => setCanvasOpen(false)}
        onSave={(updated) => setCanvasContent(updated)}
      />
      <WebImageLightbox
        image={lightboxImage}
        isRtl={isRtl}
        onClose={() => setLightboxImage(null)}
      />
    </>
  );
};
