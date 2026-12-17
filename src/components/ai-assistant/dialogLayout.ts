import {
  CHAT_MODEL_CATALOG,
  DEFAULT_FAST_CHAT_MODEL_ID,
} from '../../services/modelConfig';
import { getOrchestrationModeUiMeta } from '../../services/orchestrationModes';

export interface WidgetLayoutArgs {
  posChoice: string | undefined;
  viewMode: string;
  freeOrbit: boolean;
  aiShowInNavbar: boolean;
  panelOpen: boolean;
  isRtl: boolean;
}

export function computeWidgetLayoutClasses({
  posChoice: rawPosChoice,
  viewMode,
  freeOrbit,
  aiShowInNavbar,
  panelOpen,
  isRtl,
}: WidgetLayoutArgs) {
  const posChoice = rawPosChoice || 'auto';

  const launcherPosClass =
    posChoice === 'left'
      ? viewMode === '3D' && freeOrbit
        ? 'bottom-44 left-3.5 sm:bottom-48 sm:left-5'
        : viewMode === '3D'
          ? 'bottom-[4.5rem] left-3.5 xl:bottom-5 xl:left-5'
          : 'bottom-[max(1rem,env(safe-area-inset-bottom))] left-3.5 sm:bottom-5 sm:left-5'
      : posChoice === 'right'
        ? viewMode === '3D'
          ? 'bottom-[4.5rem] right-3.5 xl:bottom-5 xl:right-5'
          : 'bottom-[max(1rem,env(safe-area-inset-bottom))] right-3.5 sm:bottom-5 sm:right-5'
        : viewMode === '3D'
          ? freeOrbit
            ? 'bottom-44 left-3.5 sm:bottom-48 sm:left-5'
            : 'bottom-[4.5rem] end-3.5 xl:bottom-5 xl:left-5 xl:right-auto'
          : 'bottom-[max(1rem,env(safe-area-inset-bottom))] end-3.5 sm:bottom-5 sm:end-5';

  const launcherVisibilityClass =
    viewMode === '3D'
      ? aiShowInNavbar
        ? 'hidden xl:inline-flex'
        : panelOpen
          ? 'hidden md:inline-flex'
          : 'inline-flex'
      : 'inline-flex';

  const dialogPosClass =
    posChoice === 'left'
      ? viewMode === '3D'
        ? 'md:bottom-16 md:left-5'
        : 'md:bottom-5 md:left-5'
      : posChoice === 'right'
        ? viewMode === '3D'
          ? 'md:bottom-16 md:right-5'
          : 'md:bottom-5 md:right-5'
        : viewMode === '3D'
          ? 'md:bottom-16 md:left-5'
          : 'md:bottom-5 md:end-5';

  const dialogAnchoredLeft =
    posChoice === 'left' || (posChoice === 'auto' && (viewMode === '3D' || isRtl));

  return {
    launcherPosClass,
    launcherVisibilityClass,
    dialogPosClass,
    dialogAnchoredLeft,
  };
}

export function clampDialogSize(width: number, height: number) {
  const maxWidth = Math.max(320, Math.min(960, window.innerWidth - 32));
  const maxHeight = Math.max(320, window.innerHeight - 32);
  return {
    width: Math.round(Math.min(maxWidth, Math.max(320, width))),
    height: Math.round(Math.min(maxHeight, Math.max(Math.min(360, maxHeight), height))),
  };
}

export function resolveModelDisplayMeta(
  selectedModel: string,
  siteAiModel: string,
  isRtl: boolean
) {
  const resolvedId = selectedModel === 'auto' ? siteAiModel : selectedModel;
  const activeModelMeta =
    CHAT_MODEL_CATALOG.find((m) => m.id === resolvedId) ?? CHAT_MODEL_CATALOG[0];
  const activeOrchMeta = getOrchestrationModeUiMeta(activeModelMeta.id);
  const isFastDirectActive =
    selectedModel === DEFAULT_FAST_CHAT_MODEL_ID ||
    (selectedModel === 'auto' && resolvedId === DEFAULT_FAST_CHAT_MODEL_ID);
  const activeModelDisplayShortLabel = isFastDirectActive
    ? isRtl
      ? 'حالت سریع · MAGMAI'
      : 'Fast Direct · MAGMAI'
    : activeOrchMeta
      ? isRtl
        ? activeOrchMeta.shortLabelFa
        : activeOrchMeta.shortLabelEn
      : activeModelMeta.shortLabel;

  return {
    activeModelMeta,
    activeOrchMeta,
    isFastDirectActive,
    activeModelDisplayShortLabel,
  };
}
