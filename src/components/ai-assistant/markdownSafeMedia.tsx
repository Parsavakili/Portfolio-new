import React, { useState } from 'react';

export interface LightboxImageState {
  url: string;
  alt: string;
  sourceUrl?: string;
  sourceTitle?: string;
}

/**
 * Validates that an external link uses strictly http: or https:.
 */
export function isSafeWebHref(raw: string | undefined): raw is string {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Validates that an external image URL uses https: (CSP img-src compliant)
 * or root-relative `/...` while blocking data/javascript/svg URIs.
 */
export function isSafeWebImageUrl(raw: string | undefined): raw is string {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return false;
    if (/\.svg(?:$|\?)/i.test(u.pathname + u.search)) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Safe inline Markdown image renderer for react-markdown.
 * Uses no-referrer to bypass hotlink blocks and silently hides on load error
 * so broken external images never disrupt the chat stream.
 */
export const SafeMarkdownImage: React.FC<{
  src?: string;
  alt?: string;
  onOpenLightbox?: (img: LightboxImageState) => void;
}> = ({ src, alt, onOpenLightbox }) => {
  const [failed, setFailed] = useState(false);
  if (failed || !isSafeWebImageUrl(src)) return null;

  const caption = (alt || '').trim();
  return (
    <figure className="my-2.5 overflow-hidden rounded-xl border border-[#3E4451]/80 bg-[#161B22]">
      <button
        type="button"
        onClick={() =>
          onOpenLightbox?.({
            url: src,
            alt: caption,
          })
        }
        className="block w-full cursor-zoom-in overflow-hidden bg-black/30 text-center"
      >
        <img
          src={src}
          alt={caption}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="mx-auto max-h-60 w-full object-contain transition-transform duration-200 hover:scale-[1.01]"
        />
      </button>
      {caption && (
        <figcaption className="border-t border-white/10 px-2.5 py-1.5 text-[11px] text-slate-400">
          {caption}
        </figcaption>
      )}
    </figure>
  );
};
