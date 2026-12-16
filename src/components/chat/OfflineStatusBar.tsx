import React, { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { offlineSyncEngine } from '../../services/offlineSync';

export interface OfflineStatusBarProps {
  isRtl: boolean;
  onFlushComplete?: () => void;
}

export const OfflineStatusBar: React.FC<OfflineStatusBarProps> = ({
  isRtl,
  onFlushComplete,
}) => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    offlineSyncEngine.isOnline()
  );
  const [queuedCount, setQueuedCount] = useState<number>(() =>
    offlineSyncEngine.getQueue().length
  );
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  useEffect(() => {
    const unsub = offlineSyncEngine.subscribe((status) => {
      setIsOnline(status === 'online');
      setQueuedCount(offlineSyncEngine.getQueue().length);
      if (status === 'online') {
        setIsSyncing(true);
        setTimeout(() => {
          setIsSyncing(false);
          setQueuedCount(offlineSyncEngine.getQueue().length);
          onFlushComplete?.();
        }, 1500);
      }
    });

    const interval = setInterval(() => {
      setQueuedCount(offlineSyncEngine.getQueue().length);
    }, 4000);

    return () => {
      unsub();
      clearInterval(interval);
    };
  }, [onFlushComplete]);

  if (isOnline && queuedCount === 0 && !isSyncing) {
    return null;
  }

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`px-3 py-1.5 text-xs font-semibold flex items-center justify-between border-b transition-colors ${
        !isOnline
          ? 'bg-amber-950/80 border-amber-500/30 text-amber-200'
          : 'bg-emerald-950/80 border-emerald-500/30 text-emerald-200'
      }`}
    >
      <div className="flex items-center gap-2">
        {!isOnline ? (
          <>
            <WifiOff className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span>
              {isRtl
                ? 'ارتباط اینترنت قطع است — پیام‌ها در صف ذخیره و پس از اتصال ارسال خواهند شد.'
                : 'Offline mode active — messages queued locally and will auto-send once reconnected.'}
            </span>
          </>
        ) : (
          <>
            <Wifi className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span>
              {isRtl
                ? 'اتصال اینترنت برقرار شد — در حال همگام‌سازی پیام‌های صف...'
                : 'Connection restored — syncing queued offline messages...'}
            </span>
          </>
        )}
      </div>

      {queuedCount > 0 && (
        <span className="rounded-full bg-slate-900/60 border border-white/10 px-2 py-0.5 text-[10px] font-mono">
          {queuedCount} {isRtl ? 'پیام در صف' : 'queued'}
        </span>
      )}
    </div>
  );
};
