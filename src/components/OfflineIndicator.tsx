import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePortfolioI18n } from '../i18n/translations';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { isRtl } = usePortfolioI18n();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed bottom-3 end-3 z-[98] flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-full border border-amber-400/50 bg-amber-950/95 px-3.5 py-2 text-xs font-semibold text-amber-200 shadow-lg backdrop-blur-md"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
      <span>
        {isRtl
          ? 'اتصال اینترنت قطع است — نمایش نسخه آفلاین'
          : 'You are offline — showing cached content'}
      </span>
    </div>
  );
};
