import React from 'react';
import {
  AdminDesktopSidebar,
  AdminMobileNavigation,
} from './admin/panel/AdminNavigationShell';
import {
  AdminPanelHeader,
  AdminSignInModal,
  AdminStatusBanners,
  AdminStickyFooter,
  AdminUnsavedCloseDialog,
} from './admin/panel/AdminPanelChrome';
import { AdminTabRegistry } from './admin/panel/AdminTabRegistry';
import { useAdminPanelController } from './admin/panel/useAdminPanelController';

export const AdminPanelModal: React.FC = () => {
  const ctrl = useAdminPanelController();

  if (!ctrl.isAdmin) {
    return (
      <AdminSignInModal
        signInDialogRef={ctrl.signInDialogRef}
        isFa={ctrl.isFa}
        isRtl={ctrl.isRtl}
        authReady={ctrl.authReady}
        authChecking={ctrl.authChecking}
        errorMessage={ctrl.errorMessage}
        onClearError={ctrl.clearError}
        onClose={ctrl.handleClose}
      />
    );
  }

  const projectHideCandidates = ctrl.data.projects.map((p) => ({
    id: p.id,
    titleEn: p.title,
    titleFa: p.title,
  }));

  return (
    <div
      ref={ctrl.adminDialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={ctrl.isFa ? 'پنل مدیریت' : 'Admin Console'}
      data-allow-scroll="true"
      dir={ctrl.isRtl ? 'rtl' : 'ltr'}
      onClick={ctrl.requestClose}
      className="pwa-modal-safe-y fixed inset-0 z-50 flex items-center justify-center overflow-hidden overscroll-contain bg-black/75 px-2 backdrop-blur-sm sm:px-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lg-panel-readable relative flex h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl text-slate-100 sm:h-[92dvh]"
      >
        <AdminPanelHeader
          isFa={ctrl.isFa}
          activeGroupMeta={ctrl.activeGroupMeta}
          activeTabMeta={ctrl.activeTabMeta}
          hasUnsavedChanges={ctrl.hasUnsavedChanges}
          adminIdentity={ctrl.adminIdentity}
          authMethod={ctrl.authMethod}
          authBusy={ctrl.authBusy}
          errorMessage={ctrl.errorMessage}
          onSignOut={ctrl.signOutAdmin}
          onRequestClose={ctrl.requestClose}
          onClearError={ctrl.clearError}
        />

        <AdminMobileNavigation
          isFa={ctrl.isFa}
          tab={ctrl.tab}
          activeTabMeta={ctrl.activeTabMeta}
          tabGroups={ctrl.tabGroups}
          hasUnsavedChanges={ctrl.hasUnsavedChanges}
          mobileNavOpen={ctrl.mobileNavOpen}
          setMobileNavOpen={ctrl.setMobileNavOpen}
          tabHasDirtyChanges={ctrl.tabHasDirtyChanges}
          onSelectTab={ctrl.selectTab}
        />

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <AdminDesktopSidebar
            isFa={ctrl.isFa}
            tab={ctrl.tab}
            tabGroups={ctrl.tabGroups}
            sidebarTabsRef={ctrl.sidebarTabsRef}
            settingsSearch={ctrl.settingsSearch}
            setSettingsSearch={ctrl.setSettingsSearch}
            settingsSearchResults={ctrl.settingsSearchResults}
            tabHasDirtyChanges={ctrl.tabHasDirtyChanges}
            onSelectTab={ctrl.selectTab}
          />

          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div
              ref={ctrl.mainScrollRef}
              data-allow-scroll="true"
              className="min-w-0 flex-1 overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom] p-4 sm:p-6"
            >
              <AdminStatusBanners
                isFa={ctrl.isFa}
                savedNotice={ctrl.savedNotice}
                onDismissSavedNotice={() => ctrl.setSavedNotice(null)}
                draftChanges={ctrl.draftChanges}
                showAdjustmentsBanner={ctrl.showAdjustmentsBanner}
                lastAdjustments={ctrl.lastAdjustments}
                onDismissAdjustments={ctrl.dismissAdjustmentsBanner}
              />

              <AdminTabRegistry
                tab={ctrl.tab}
                isFa={ctrl.isFa}
                draft={ctrl.draft}
                setDraft={ctrl.setDraft}
                updateField={ctrl.updateField}
                persistSingleSetting={ctrl.persistSingleSetting}
                applySettingsBatch={ctrl.applySettingsBatch}
                persistSliderOnRelease={ctrl.persistSliderOnRelease}
                stepSlider={ctrl.stepSlider}
                resetSlider={ctrl.resetSlider}
                projectHideCandidates={projectHideCandidates}
                authNotice={ctrl.authNotice}
                adminIdentity={ctrl.adminIdentity}
                authMethod={ctrl.authMethod}
                adminUsername={ctrl.adminUsername}
                needsSetup={ctrl.needsSetup}
                envOverrideActive={ctrl.envOverrideActive}
                authBusy={ctrl.authBusy}
                saveBusy={ctrl.saveBusy}
                cmsBusy={ctrl.cmsBusy}
                hasRemoteOverrides={ctrl.hasRemoteOverrides}
                cmsCount={Object.keys(ctrl.cmsItemsMap).length}
                confirmResetSettings={ctrl.confirmResetSettings}
                setConfirmResetSettings={ctrl.setConfirmResetSettings}
                confirmResetCms={ctrl.confirmResetCms}
                setConfirmResetCms={ctrl.setConfirmResetCms}
                clearError={ctrl.clearError}
                clearAuthNotice={ctrl.clearAuthNotice}
                setSavedNotice={ctrl.setSavedNotice}
                setupManualAdmin={ctrl.setupManualAdmin}
                updateManualCredentials={ctrl.updateManualCredentials}
                onExportBackup={ctrl.handleExportBackup}
                onImportFile={ctrl.handleImportFile}
                onResetSettings={ctrl.resetSettingsToDefaults}
                onResetCms={ctrl.resetAllCmsItems}
              />
            </div>

            {(ctrl.isSettingsTab || ctrl.hasUnsavedChanges) && (
              <AdminStickyFooter
                isFa={ctrl.isFa}
                tab={ctrl.tab}
                hasUnsavedChanges={ctrl.hasUnsavedChanges}
                lastSavedAt={ctrl.lastSavedAt}
                saveBusy={ctrl.saveBusy}
                onResetTab={ctrl.resetActiveTabToDefaults}
                onDiscard={ctrl.discardDraft}
                onSave={ctrl.handleSaveSettings}
              />
            )}
          </div>
        </div>

        {ctrl.confirmCloseOpen && (
          <AdminUnsavedCloseDialog
            confirmCloseDialogRef={ctrl.confirmCloseDialogRef}
            isFa={ctrl.isFa}
            saveBusy={ctrl.saveBusy}
            onKeepEditing={() => ctrl.setConfirmCloseOpen(false)}
            onDiscardAndClose={ctrl.handleClose}
            onSaveAndClose={ctrl.saveAndClose}
          />
        )}
      </div>
    </div>
  );
};
