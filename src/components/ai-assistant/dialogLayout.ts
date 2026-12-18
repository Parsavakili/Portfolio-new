import {
  CHAT_MODEL_CATALOG,
  DEFAULT_FAST_CHAT_MODEL_ID,
} from '../../services/modelConfig';
import { getOrchestrationModeUiMeta } from '../../services/orchestrationModes';

export { computeWidgetLayoutClasses, type WidgetLayoutArgs } from './launcherLayout';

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
