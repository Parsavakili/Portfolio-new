import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import type { ChatArtifactType } from '../../utils/chatArtifacts';
import type { LightboxImageState } from './markdownSafeMedia';
import { createMarkdownComponents } from './markdownComponents';

interface MathMarkdownProps {
  children: string;
  isRTL: boolean;
  onOpenLightbox?: (img: LightboxImageState) => void;
  onPreviewCodeSnippet?: (type: ChatArtifactType, code: string) => void;
}

const MathMarkdown: React.FC<MathMarkdownProps> = ({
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
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[rehypeKatex]}
      components={components}
    >
      {children}
    </ReactMarkdown>
  );
};

export default MathMarkdown;
