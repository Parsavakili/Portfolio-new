import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ChatArtifactType } from '../../utils/chatArtifacts';
import type { LightboxImageState } from './markdownSafeMedia';
import { createMarkdownComponents } from './markdownComponents';

interface MarkdownRendererProps {
  children: string;
  isRTL: boolean;
  onOpenLightbox?: (img: LightboxImageState) => void;
  onPreviewCodeSnippet?: (type: ChatArtifactType, code: string) => void;
}

const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  children,
  isRTL,
  onOpenLightbox,
  onPreviewCodeSnippet,
}) => {
  const components = useMemo(
    () => createMarkdownComponents(isRTL, onOpenLightbox, onPreviewCodeSnippet),
    [isRTL, onOpenLightbox, onPreviewCodeSnippet]
  );
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {children}
    </ReactMarkdown>
  );
};

export default MarkdownRenderer;
