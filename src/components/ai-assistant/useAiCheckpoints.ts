import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChatSession,
  clearUserSessions,
  createNewSession,
  generateSessionTitle,
  loadUserSessions,
  saveUserSessions,
  sortSessionsByRecent,
} from '../../utils/chatHistoryStorage';
import { buildOrchestrationResumeTargets } from '../../services/runtime/orchestrationResume';
import {
  isGuestQuotaUsedInBrowser,
  markGuestQuotaUsedInBrowser,
} from '../../utils/deviceFingerprint';
import { fetchGuestQuotaStatus } from './aiApiClient';
import type {
  ChatAuthSnapshot,
  ChatMessage,
  OrchestrationJobTarget,
} from './types';
import type { PendingChatAttachment } from '../../utils/chatAttachmentUtils';

interface UseAiCheckpointsArgs {
  aiChatOpen: boolean;
  isMaximized: boolean;
  isAuthenticated: boolean;
  userId: string;
  authToken: string | null;
  welcomeMessage: string;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  setPendingAttachments: React.Dispatch<React.SetStateAction<PendingChatAttachment[]>>;
  setUploadError: React.Dispatch<React.SetStateAction<string | null>>;
  setExpandedPromptIds: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setActiveArtifact: (artifact: null) => void;
  setAuthModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setHistoryDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  attachmentPayloadsRef: React.MutableRefObject<Map<string, PendingChatAttachment[]>>;
  cancelEditingMessage: () => void;
  cancelRecording: () => void;
}

export function useAiCheckpoints({
  aiChatOpen,
  isMaximized,
  isAuthenticated,
  userId,
  authToken,
  welcomeMessage,
  setMessages,
  setInput,
  setPendingAttachments,
  setUploadError,
  setExpandedPromptIds,
  setActiveArtifact,
  setAuthModalOpen,
  setHistoryDrawerOpen,
  attachmentPayloadsRef,
  cancelEditingMessage,
  cancelRecording,
}: UseAiCheckpointsArgs) {
  const [activeSessionId, setActiveSessionId] = useState<string>('guest-session');
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [guestRemaining, setGuestRemaining] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    return isGuestQuotaUsedInBrowser() ? 0 : 1;
  });

  const activeSessionIdRef = useRef<string>(activeSessionId);
  activeSessionIdRef.current = activeSessionId;

  const authStateRef = useRef<ChatAuthSnapshot>({
    isAuthenticated,
    userId,
    authToken,
  });
  authStateRef.current = { isAuthenticated, userId, authToken };

  const orchestrationJobPromptsRef = useRef<Record<string, OrchestrationJobTarget>>({});

  const guestLimitReached = !isAuthenticated && guestRemaining <= 0;

  const isCompactHistoryViewport = useCallback(
    () => !isMaximized || (typeof window !== 'undefined' && window.innerWidth < 768),
    [isMaximized]
  );

  // Sync guest 1-question quota with server truth and persistent browser storage
  useEffect(() => {
    if (isAuthenticated) {
      setGuestRemaining(1);
      return;
    }
    if (isGuestQuotaUsedInBrowser()) {
      setGuestRemaining(0);
    }
    if (!aiChatOpen) return;
    let cancelled = false;
    fetchGuestQuotaStatus(authToken)
      .then((data) => {
        if (cancelled || !data) return;
        if (data.unlimited) {
          setGuestRemaining(1);
        } else if (typeof data.guestRemaining === 'number') {
          const nextRemaining = Math.max(0, data.guestRemaining);
          setGuestRemaining(nextRemaining);
          if (nextRemaining <= 0) {
            markGuestQuotaUsedInBrowser();
          }
        }
      })
      .catch(() => {
        // Keep current in-memory state if quota check fails transiently
      });
    return () => {
      cancelled = true;
    };
  }, [aiChatOpen, isAuthenticated, authToken]);

  // Explicitly persist a session's messages for authenticated users only
  const persistSessionMessages = useCallback(
    (
      targetSessionId: string,
      nextMessages: ChatMessage[],
      touchTimestamp: boolean,
      expectedUserId?: string
    ) => {
      const currentAuth = authStateRef.current;
      if (!currentAuth.isAuthenticated || !currentAuth.userId) return;
      if (expectedUserId && currentAuth.userId !== expectedUserId) return;

      const activeUserId = currentAuth.userId;
      const now = Date.now();
      const firstUserMsg = nextMessages.find((m) => m.role === 'user');
      const derivedTitle = firstUserMsg
        ? generateSessionTitle(firstUserMsg.text)
        : 'گفتگوی جدید';

      setSessions((prev) => {
        const exists = prev.some((s) => s.id === targetSessionId);
        const updated = exists
          ? prev.map((s) =>
              s.id === targetSessionId
                ? {
                    ...s,
                    title: firstUserMsg ? derivedTitle : s.title,
                    updatedAt: touchTimestamp ? now : s.updatedAt,
                    messages: nextMessages,
                  }
                : s
            )
          : [
              {
                id: targetSessionId,
                title: derivedTitle,
                createdAt: now,
                updatedAt: now,
                messages: nextMessages,
              },
              ...prev,
            ];
        const sorted = sortSessionsByRecent(updated);
        saveUserSessions(activeUserId, sorted);
        return sorted;
      });
    },
    []
  );

  // Load or initialize sessions strictly based on auth state
  useEffect(() => {
    cancelEditingMessage();
    setActiveArtifact(null);
    attachmentPayloadsRef.current.clear();
    if (isAuthenticated && userId) {
      setAuthModalOpen(false);
      const saved = loadUserSessions(userId);
      if (saved.length > 0) {
        const normalized = saved.map((s) =>
          s.messages.length > 0
            ? s
            : {
                ...s,
                messages: [
                  { id: 'welcome', role: 'assistant' as const, text: welcomeMessage },
                ],
              }
        );
        setSessions(normalized);
        setActiveSessionId(normalized[0].id);
        Object.assign(
          orchestrationJobPromptsRef.current,
          buildOrchestrationResumeTargets(normalized[0].messages)
        );
        setMessages(normalized[0].messages);
      } else {
        const fresh = createNewSession(welcomeMessage);
        setSessions([fresh]);
        setActiveSessionId(fresh.id);
        setMessages(fresh.messages);
      }
    } else {
      cancelRecording();
      setInput('');
      setPendingAttachments([]);
      setUploadError(null);
      setExpandedPromptIds({});
      setSessions([]);
      setActiveSessionId('guest-session');
      setConfirmClearAll(false);
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          text: welcomeMessage,
        },
      ]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, userId]);

  const resetGuestEphemeralState = useCallback(
    (refreshQuota = false) => {
      setInput('');
      setPendingAttachments([]);
      attachmentPayloadsRef.current.clear();
      setSessions([]);
      setActiveSessionId('guest-session');
      if (refreshQuota && isGuestQuotaUsedInBrowser()) {
        setGuestRemaining(0);
      }
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          text: welcomeMessage,
        },
      ]);
    },
    [attachmentPayloadsRef, setInput, setMessages, setPendingAttachments, welcomeMessage]
  );

  const handleNewChat = useCallback(() => {
    setConfirmClearAll(false);
    setPendingAttachments([]);
    setUploadError(null);
    setActiveArtifact(null);
    cancelEditingMessage();
    if (isAuthenticated && userId) {
      const fresh = createNewSession(welcomeMessage);
      setSessions((prev) => {
        const nextSessions = sortSessionsByRecent([fresh, ...prev]);
        saveUserSessions(userId, nextSessions);
        return nextSessions;
      });
      setActiveSessionId(fresh.id);
      setMessages(fresh.messages);
    } else {
      resetGuestEphemeralState(true);
    }
    if (isCompactHistoryViewport()) {
      setHistoryDrawerOpen(false);
    }
  }, [
    cancelEditingMessage,
    isAuthenticated,
    isCompactHistoryViewport,
    resetGuestEphemeralState,
    setActiveArtifact,
    setHistoryDrawerOpen,
    setMessages,
    setPendingAttachments,
    setUploadError,
    userId,
    welcomeMessage,
  ]);

  const handleSelectSession = useCallback(
    (sessionId: string) => {
      const target = sessions.find((s) => s.id === sessionId);
      if (target) {
        setActiveSessionId(target.id);
        Object.assign(
          orchestrationJobPromptsRef.current,
          buildOrchestrationResumeTargets(target.messages)
        );
        setMessages(target.messages);
        setConfirmClearAll(false);
        setActiveArtifact(null);
        cancelEditingMessage();
      }
      if (isCompactHistoryViewport()) {
        setHistoryDrawerOpen(false);
      }
    },
    [
      cancelEditingMessage,
      isCompactHistoryViewport,
      sessions,
      setActiveArtifact,
      setHistoryDrawerOpen,
      setMessages,
    ]
  );

  const handleDeleteSession = useCallback(
    (sessionId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      if (!isAuthenticated || !userId) return;
      setConfirmClearAll(false);
      if (activeSessionId === sessionId) {
        cancelEditingMessage();
        setActiveArtifact(null);
      }
      const remaining = sessions.filter((s) => s.id !== sessionId);
      if (remaining.length === 0) {
        clearUserSessions(userId);
        const fresh = createNewSession(welcomeMessage);
        setSessions([fresh]);
        setActiveSessionId(fresh.id);
        setMessages(fresh.messages);
      } else {
        const sorted = sortSessionsByRecent(remaining);
        setSessions(sorted);
        saveUserSessions(userId, sorted);
        if (activeSessionId === sessionId) {
          setActiveSessionId(sorted[0].id);
          setMessages(sorted[0].messages);
        }
      }
    },
    [
      activeSessionId,
      cancelEditingMessage,
      isAuthenticated,
      sessions,
      setActiveArtifact,
      setMessages,
      userId,
      welcomeMessage,
    ]
  );

  const handleClearAllHistory = useCallback(() => {
    if (!isAuthenticated || !userId) return;
    clearUserSessions(userId);
    attachmentPayloadsRef.current.clear();
    cancelEditingMessage();
    setActiveArtifact(null);
    const fresh = createNewSession(welcomeMessage);
    setSessions([fresh]);
    setActiveSessionId(fresh.id);
    setMessages(fresh.messages);
    setConfirmClearAll(false);
    if (isCompactHistoryViewport()) {
      setHistoryDrawerOpen(false);
    }
  }, [
    attachmentPayloadsRef,
    cancelEditingMessage,
    isAuthenticated,
    isCompactHistoryViewport,
    setActiveArtifact,
    setHistoryDrawerOpen,
    setMessages,
    userId,
    welcomeMessage,
  ]);

  const handleClearChat = useCallback(() => {
    cancelEditingMessage();
    attachmentPayloadsRef.current.clear();
    const resetMessages: ChatMessage[] = [
      {
        id: 'welcome',
        role: 'assistant',
        text: welcomeMessage,
      },
    ];
    setMessages(resetMessages);
    if (isAuthenticated && userId) {
      const targetId = activeSessionIdRef.current;
      setSessions((prev) => {
        const updated = prev.map((s) =>
          s.id === targetId
            ? {
                ...s,
                title: 'گفتگوی جدید',
                updatedAt: Date.now(),
                messages: resetMessages,
              }
            : s
        );
        const sorted = sortSessionsByRecent(updated);
        saveUserSessions(userId, sorted);
        return sorted;
      });
    } else if (isGuestQuotaUsedInBrowser()) {
      setGuestRemaining(0);
    }
  }, [
    attachmentPayloadsRef,
    cancelEditingMessage,
    isAuthenticated,
    setMessages,
    userId,
    welcomeMessage,
  ]);

  return {
    activeSessionId,
    activeSessionIdRef,
    authStateRef,
    orchestrationJobPromptsRef,
    sessions,
    confirmClearAll,
    setConfirmClearAll,
    guestRemaining,
    setGuestRemaining,
    guestLimitReached,
    persistSessionMessages,
    resetGuestEphemeralState,
    handleNewChat,
    handleSelectSession,
    handleDeleteSession,
    handleClearAllHistory,
    handleClearChat,
  };
}
