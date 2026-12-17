import React from 'react';
import { Brain, Upload } from 'lucide-react';
import { ArtifactWorkbenchPane } from './ArtifactPreviewPanel';
import { ChatHeader } from './ai-assistant/ChatHeader';
import { HistoryDrawer } from './ai-assistant/HistoryDrawer';
import { ChatMessageList } from './ai-assistant/ChatMessageList';
import { ChatComposer } from './ai-assistant/ChatComposer';
import { ChatOverlays } from './ai-assistant/ChatOverlays';
import { useAiWidgetController } from './ai-assistant/useAiWidgetController';

export { normalizePersianMarkdown } from './ai-assistant/markdownComponents';

export const AiAssistantWidget: React.FC<{ hideLauncher?: boolean }> = ({
  hideLauncher = false,
}) => {
  const ctrl = useAiWidgetController();
  const {
    isRtl,
    siteSettings,
    viewMode,
    aiChatOpen,
    setAiChatOpen,
    isAuthenticated,
    userId,
    assistantName,
    messages,
    isMaximized,
    setIsMaximized,
    dialogSize,
    setDialogSize,
    isDesktopViewport,
    activeArtifact,
    setActiveArtifact,
    artifactTab,
    setArtifactTab,
    voice,
    checkpoints,
    chatStream,
    spiderActor,
    layout,
    modelDisplay,
  } = ctrl;

  if (!siteSettings.aiEnabled) {
    return null;
  }

  // Sculptural Low-Power OLED Obsidian shell (zero continuous blur/GPU overhead)
  const surfaceClass = 'magma-shell';

  return (
    <>
      {!hideLauncher && !aiChatOpen && siteSettings.aiShowFloatingLauncher && (
        <button
          type="button"
          onClick={() => setAiChatOpen(true)}
          data-testid="ai-assistant-launcher"
          dir={isRtl ? 'rtl' : 'ltr'}
          aria-label={isRtl ? `باز کردن ${assistantName}` : `Open ${assistantName}`}
          title={assistantName}
          className={`magma-launcher-3d fixed z-30 ${layout.launcherVisibilityClass} h-[34px] w-[34px] !min-h-0 items-center justify-center gap-2 rounded-full p-0 text-xs font-bold text-[#F4F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36] focus-visible:ring-offset-2 focus-visible:ring-offset-[#07070A] lg:h-10 lg:w-auto lg:px-3 ${layout.launcherPosClass}`}
        >
          <Brain className="h-4 w-4 shrink-0 text-[#FF5A36]" aria-hidden="true" />
          <span
            className={`hidden max-w-[160px] truncate lg:inline ${
              isRtl ? 'magma-display-fa text-[13px]' : 'magma-tech-en text-[13px]'
            }`}
          >
            {assistantName}
          </span>
        </button>
      )}

      {aiChatOpen && (
        <div
          ref={ctrl.chatDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal={isMaximized ? 'true' : 'false'}
          aria-label={assistantName}
          data-testid="ai-assistant-dialog"
          dir={isRtl ? 'rtl' : 'ltr'}
          style={
            isMaximized
              ? undefined
              : dialogSize && isDesktopViewport
                ? {
                    width: `${dialogSize.width}px`,
                    height: `${dialogSize.height}px`,
                    maxWidth: 'calc(100vw - 2rem)',
                    maxHeight: 'calc(100dvh - 2rem)',
                  }
                : undefined
          }
          onDragOver={(e) => {
            if (e.dataTransfer?.types?.includes('Files')) {
              e.preventDefault();
              voice.setIsDraggingFile(true);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              voice.setIsDraggingFile(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            voice.setIsDraggingFile(false);
            if (e.dataTransfer?.files?.length) {
              void voice.handleAddFiles(e.dataTransfer.files);
            }
          }}
          className={`fixed flex flex-col overflow-hidden bg-[#07070A] text-[#EAEAEE] transition-opacity duration-150 ${
            isMaximized
              ? 'inset-0 z-[70] h-[100dvh] w-screen rounded-none'
              : activeArtifact
                ? `inset-0 z-[70] h-[100dvh] w-screen rounded-none md:inset-auto md:z-40 ${viewMode === '3D' ? 'md:h-[min(640px,calc(100dvh-6.5rem))]' : 'md:h-[min(680px,calc(100dvh-4.5rem))]'} md:w-[min(960px,calc(100vw-2rem))] md:rounded-[22px] ${surfaceClass} ${layout.dialogPosClass}`
                : `inset-0 z-[70] h-[100dvh] w-screen rounded-none md:inset-auto md:z-40 ${viewMode === '3D' ? 'md:h-[min(580px,calc(100dvh-7rem))]' : 'md:h-[min(610px,calc(100dvh-4.5rem))]'} md:w-[min(440px,calc(100vw-2rem))] md:rounded-[22px] ${surfaceClass} ${layout.dialogPosClass}`
          }`}
        >
          {voice.isDraggingFile && (
            <div className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-[#FF5A36]/75 bg-[#07070A]/95 text-[#F4F4F7]">
              <Upload className="h-8 w-8 text-[#FF5A36]" />
              <p className="magma-display-fa text-sm font-bold">
                {isRtl ? 'عکس یا فایل متنی را اینجا رها کنید' : 'Drop an image or text file here'}
              </p>
              <p className="magma-mono text-[11px] text-[#8E8E9E]">
                PNG, JPG, WEBP, GIF, TXT, MD, JSON, CODE
              </p>
            </div>
          )}

          <ChatHeader
            assistantName={assistantName}
            isRtl={isRtl}
            isMaximized={isMaximized}
            setIsMaximized={setIsMaximized}
            isDesktopViewport={isDesktopViewport}
            dialogAnchoredLeft={layout.dialogAnchoredLeft}
            historyDrawerOpen={ctrl.historyDrawerOpen}
            setHistoryDrawerOpen={ctrl.setHistoryDrawerOpen}
            hasMessagesToClear={messages.length > 1}
            onClearChat={checkpoints.handleClearChat}
            onCloseChat={ctrl.handleCloseChat}
            onResizePointerDown={ctrl.handleChatResizePointerDown}
            onResizeKeyDown={ctrl.handleChatResizeKeyDown}
            onResizeClick={() => {
              if (ctrl.resizeWasDraggedRef.current) {
                ctrl.resizeWasDraggedRef.current = false;
                return;
              }
              setDialogSize(null);
            }}
            modelMenuRef={ctrl.modelMenuRef}
            modelMenuOpen={ctrl.modelMenuOpen}
            setModelMenuOpen={ctrl.setModelMenuOpen}
            selectedModel={ctrl.selectedModel}
            siteAiModel={siteSettings.aiModel}
            isFastDirectActive={modelDisplay.isFastDirectActive}
            activeModelDisplayShortLabel={modelDisplay.activeModelDisplayShortLabel}
            activeOrchMeta={modelDisplay.activeOrchMeta}
            loading={chatStream.loading}
            actorTier={spiderActor.tier}
            extensionPreferences={ctrl.extensionPreferences}
            onSyncExtensionPreferences={ctrl.syncExtensionPreferences}
            onSelectChatModel={ctrl.handleSelectChatModel}
            onOpenGuestAuthModal={ctrl.openGuestAuthModal}
          />

          <div dir="rtl" className="relative flex flex-1 overflow-hidden">
            <HistoryDrawer
              isRtl={isRtl}
              isMaximized={isMaximized}
              isAuthenticated={isAuthenticated}
              historyDrawerOpen={ctrl.historyDrawerOpen}
              setHistoryDrawerOpen={ctrl.setHistoryDrawerOpen}
              sessions={checkpoints.sessions}
              activeSessionId={checkpoints.activeSessionId}
              confirmClearAll={checkpoints.confirmClearAll}
              setConfirmClearAll={checkpoints.setConfirmClearAll}
              onNewChat={checkpoints.handleNewChat}
              onSelectSession={checkpoints.handleSelectSession}
              onDeleteSession={checkpoints.handleDeleteSession}
              onClearAllHistory={checkpoints.handleClearAllHistory}
              onOpenGuestAuthModal={ctrl.openGuestAuthModal}
            />

            <div
              dir={isRtl ? 'rtl' : 'ltr'}
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#07070A] md:min-w-[320px]"
            >
              <div
                className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${
                  isMaximized
                    ? activeArtifact
                      ? 'mx-auto w-full max-w-2xl'
                      : 'mx-auto w-full max-w-4xl'
                    : 'w-full'
                }`}
              >
                <ChatMessageList
                  isRtl={isRtl}
                  isAuthenticated={isAuthenticated}
                  guestLimitReached={checkpoints.guestLimitReached}
                  onOpenGuestAuthModal={ctrl.openGuestAuthModal}
                  messagesScrollRef={ctrl.messagesScrollRef}
                  endRef={ctrl.endRef}
                  shouldAutoScrollRef={ctrl.shouldAutoScrollRef}
                  lastScrollTopRef={ctrl.lastScrollTopRef}
                  isProgrammaticScrollRef={ctrl.isProgrammaticScrollRef}
                  messages={messages}
                  loading={chatStream.loading}
                  loadingStep={chatStream.loadingStep}
                  orchestratingSpecialists={chatStream.orchestratingSpecialists}
                  scrapingDomains={chatStream.scrapingDomains}
                  quotaCooldownSec={chatStream.quotaCooldownSec}
                  setQuotaCooldownSec={chatStream.setQuotaCooldownSec}
                  editingMessageId={ctrl.editingMessageId}
                  editingDraft={ctrl.editingDraft}
                  setEditingDraft={ctrl.setEditingDraft}
                  editTextareaRef={ctrl.editTextareaRef}
                  attachmentPayloadsRef={voice.attachmentPayloadsRef}
                  maxPromptLength={ctrl.maxPromptLength}
                  accentHex={ctrl.accentHex}
                  accentTextOnSolid={ctrl.accentTextOnSolid}
                  inspectRefinedPrompt={ctrl.inspectRefinedPrompt}
                  expandedPromptIds={ctrl.expandedPromptIds}
                  toggleRefinedPromptTab={ctrl.toggleRefinedPromptTab}
                  activeArtifact={activeArtifact}
                  academicConfig={ctrl.academicConfig}
                  exportingDocKey={ctrl.exportingDocKey}
                  copiedId={ctrl.copiedId}
                  currentSessionId={ctrl.currentSessionId}
                  acceptedProposalKeys={ctrl.acceptedProposalKeys}
                  onAcceptProposalKey={(key) =>
                    ctrl.setAcceptedProposalKeys((prev) => new Set(prev).add(key))
                  }
                  onRefreshProjectContext={ctrl.refreshProjectContext}
                  aiShowIntentBadge={siteSettings.aiShowIntentBadge}
                  aiShowStarterPrompts={siteSettings.aiShowStarterPrompts}
                  starterPrompts={ctrl.starterPrompts}
                  input={ctrl.input}
                  intentLabels={ctrl.intentLabels}
                  uploadError={voice.uploadError}
                  setUploadError={voice.setUploadError}
                  pendingAttachments={voice.pendingAttachments}
                  onRemovePendingAttachment={voice.handleRemovePendingAttachment}
                  onSetLightboxImage={ctrl.setLightboxImage}
                  onPreviewCodeSnippet={ctrl.handlePreviewCodeSnippet}
                  onOpenArtifact={ctrl.handleOpenArtifact}
                  onStopActiveOrchestration={chatStream.handleStopActiveOrchestration}
                  onResolveAgentConfirmation={chatStream.handleResolveAgentConfirmation}
                  onResumeOrchestrationJob={chatStream.handleResumeOrchestrationJob}
                  onStartEditingMessage={ctrl.startEditingMessage}
                  onCancelEditingMessage={ctrl.cancelEditingMessage}
                  onSaveEditedMessage={chatStream.handleSaveEditedMessage}
                  onRetryErrorMessage={chatStream.handleRetryErrorMessage}
                  onExportMessageAsDocument={ctrl.handleExportMessageAsDocument}
                  onCopy={ctrl.handleCopy}
                  onOpenCanvas={(text) => {
                    ctrl.setCanvasContent(text);
                    ctrl.setCanvasOpen(true);
                  }}
                  onSendStarterPrompt={(prompt) => void chatStream.sendMessage(prompt)}
                />

                <ChatComposer
                  isRtl={isRtl}
                  isMaximized={isMaximized}
                  isDesktopViewport={isDesktopViewport}
                  loading={chatStream.loading}
                  quotaCooldownSec={chatStream.quotaCooldownSec}
                  guestLimitReached={checkpoints.guestLimitReached}
                  onOpenGuestAuthModal={ctrl.openGuestAuthModal}
                  input={ctrl.input}
                  inputRef={ctrl.inputRef}
                  fileInputRef={voice.fileInputRef}
                  maxPromptLength={ctrl.maxPromptLength}
                  composerPlaceholder={ctrl.composerPlaceholder}
                  onInputChange={ctrl.handleInputChange}
                  onInputKeyDown={ctrl.handleInputKeyDown}
                  onAddFiles={voice.handleAddFiles}
                  pendingAttachments={voice.pendingAttachments}
                  slashMenuOpen={ctrl.slashMenuOpen}
                  setSlashMenuOpen={ctrl.setSlashMenuOpen}
                  slashFilter={ctrl.slashFilter}
                  slashSelectedIndex={ctrl.slashSelectedIndex}
                  setSlashSelectedIndex={ctrl.setSlashSelectedIndex}
                  onSelectSlashMenuItem={ctrl.handleSelectSlashMenuItem}
                  isRecording={voice.isRecording}
                  recordingTimeSec={voice.recordingTimeSec}
                  audioLevels={voice.audioLevels}
                  onStartRecording={voice.startRecording}
                  onStopRecording={voice.stopRecording}
                  onCancelRecording={voice.cancelRecording}
                  onSendMessage={chatStream.sendMessage}
                  onStopActiveOrchestration={chatStream.handleStopActiveOrchestration}
                  selectedModel={ctrl.selectedModel}
                  siteAiModel={siteSettings.aiModel}
                  academicConfig={ctrl.academicConfig}
                  setAcademicConfig={ctrl.setAcademicConfig}
                  spiderPopoverRef={ctrl.spiderPopoverRef}
                  spiderPopoverOpen={ctrl.spiderPopoverOpen}
                  setSpiderPopoverOpen={ctrl.setSpiderPopoverOpen}
                  spiderProgress={ctrl.spiderProgress}
                  onStartSpiderCrawl={ctrl.startSpiderCrawl}
                  onPauseSpiderCrawl={() => ctrl.spiderControllerRef.current?.pause()}
                  onResumeSpiderCrawl={() => ctrl.spiderControllerRef.current?.resume()}
                  onStopSpiderCrawl={() => ctrl.spiderControllerRef.current?.stop()}
                  onDismissSpiderCrawl={() => {
                    ctrl.spiderControllerRef.current?.stop();
                    ctrl.setSpiderProgress(null);
                  }}
                  toolsMenuRef={ctrl.toolsMenuRef}
                  toolsMenuOpen={ctrl.toolsMenuOpen}
                  setToolsMenuOpen={ctrl.setToolsMenuOpen}
                  toolsPopoverTab={ctrl.toolsPopoverTab}
                  setToolsPopoverTab={ctrl.setToolsPopoverTab}
                  webScrapeEnabled={ctrl.webScrapeEnabled}
                  setWebScrapeEnabled={ctrl.setWebScrapeEnabled}
                  artifactModeEnabled={ctrl.artifactModeEnabled}
                  setArtifactModeEnabled={ctrl.setArtifactModeEnabled}
                  inspectRefinedPrompt={ctrl.inspectRefinedPrompt}
                  setInspectRefinedPrompt={ctrl.setInspectRefinedPrompt}
                  documentFormat={ctrl.documentFormat}
                  setDocumentFormat={ctrl.setDocumentFormat}
                  activeCuoptSkills={ctrl.activeCuoptSkills}
                  setActiveCuoptSkills={ctrl.setActiveCuoptSkills}
                  onToggleCuoptSkill={ctrl.toggleCuoptSkill}
                  activeSkill={ctrl.activeSkill}
                  setActiveSkill={ctrl.setActiveSkill}
                  autoDisciplinesEnabled={ctrl.autoDisciplinesEnabled}
                  onToggleAutoDisciplines={ctrl.toggleAutoDisciplines}
                  currentSessionId={ctrl.currentSessionId}
                  projectContextCount={{
                    glossary: ctrl.projectContextData.glossary.length,
                    adrs: ctrl.projectContextData.adrs.length,
                  }}
                  projectContextEnabled={ctrl.projectContextData.enabled}
                  onRefreshProjectContext={ctrl.refreshProjectContext}
                  extensionPreferences={ctrl.extensionPreferences}
                  onSyncExtensionPreferences={ctrl.syncExtensionPreferences}
                  onUpdateExtensionPreferences={ctrl.updateExtensionPreferences}
                  onOpenProjectContext={() => ctrl.setProjectContextDrawerOpen(true)}
                  onOpenSkillStore={() => ctrl.setSkillStoreModalOpen(true)}
                  onOpenAccountModal={() => ctrl.setAccountModalOpen(true)}
                  onOpenPrivacyModal={() => ctrl.setPrivacyModalOpen(true)}
                  onOpenHelpModal={() => ctrl.setHelpModalOpen(true)}
                />
              </div>
            </div>

            {activeArtifact && (
              <div
                className={
                  isMaximized
                    ? 'absolute inset-0 z-30 flex flex-col bg-[#0A0A0E] md:relative md:inset-auto md:z-auto md:w-[50%] md:min-w-[380px] md:max-w-[740px] md:shrink-0 md:border-r md:border-white/[0.08]'
                    : 'absolute inset-0 z-30 flex flex-col bg-[#0A0A0E] md:relative md:inset-auto md:z-auto md:w-[53%] md:min-w-[360px] md:shrink-0 md:border-r md:border-white/[0.08]'
                }
              >
                <ArtifactWorkbenchPane
                  artifact={activeArtifact}
                  activeTab={artifactTab}
                  onTabChange={setArtifactTab}
                  onClose={() => setActiveArtifact(null)}
                  isRtl={isRtl}
                  isMaximized={isMaximized}
                  onToggleMaximize={() => setIsMaximized((prev) => !prev)}
                />
              </div>
            )}
          </div>
        </div>
      )}

      <ChatOverlays
        isRtl={isRtl}
        isAuthenticated={isAuthenticated}
        userId={userId}
        userTier={spiderActor.tier}
        currentSessionId={ctrl.currentSessionId}
        authDialogRef={ctrl.authDialogRef}
        authModalOpen={ctrl.authModalOpen}
        setAuthModalOpen={ctrl.setAuthModalOpen}
        projectContextDrawerOpen={ctrl.projectContextDrawerOpen}
        setProjectContextDrawerOpen={ctrl.setProjectContextDrawerOpen}
        skillStoreModalOpen={ctrl.skillStoreModalOpen}
        setSkillStoreModalOpen={ctrl.setSkillStoreModalOpen}
        accountModalOpen={ctrl.accountModalOpen}
        setAccountModalOpen={ctrl.setAccountModalOpen}
        privacyModalOpen={ctrl.privacyModalOpen}
        setPrivacyModalOpen={ctrl.setPrivacyModalOpen}
        helpModalOpen={ctrl.helpModalOpen}
        setHelpModalOpen={ctrl.setHelpModalOpen}
        canvasOpen={ctrl.canvasOpen}
        setCanvasOpen={ctrl.setCanvasOpen}
        canvasContent={ctrl.canvasContent}
        setCanvasContent={ctrl.setCanvasContent}
        lightboxImage={ctrl.lightboxImage}
        setLightboxImage={ctrl.setLightboxImage}
        onRefreshProjectContext={ctrl.refreshProjectContext}
      />
    </>
  );
};
