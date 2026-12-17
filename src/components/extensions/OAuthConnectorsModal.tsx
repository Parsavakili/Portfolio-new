import React, { useState } from 'react';
import { useAccessibleDialog } from '../../utils/useAccessibleDialog';
import {
  Calendar,
  FolderSync,
  HardDrive,
  Link,
  MessageSquare,
  X,
} from 'lucide-react';
import {
  extensionStore,
  type OAuthConnectorSlot,
} from '../../services/extensions/extensionStore';

export interface OAuthConnectorsModalProps {
  isOpen: boolean;
  isRtl: boolean;
  onClose: () => void;
}

export const OAuthConnectorsModal: React.FC<OAuthConnectorsModalProps> = ({
  isOpen,
  isRtl,
  onClose,
}) => {
  const [connectors, setConnectors] = useState<OAuthConnectorSlot[]>(() =>
    extensionStore.getConnectors()
  );
  const [notice, setNotice] = useState<string | null>(null);
  const dialogRef = useAccessibleDialog(isOpen, onClose);

  if (!isOpen) return null;

  const handleToggle = (id: string, current: boolean) => {
    extensionStore.toggleConnector(id, !current);
    setConnectors(extensionStore.getConnectors());
    setNotice(
      isRtl
        ? !current
          ? 'اتصال به سرویس ابری با موفقیت برقرار شد.'
          : 'اتصال سرویس قطع گردید.'
        : !current
          ? 'Connected to service successfully.'
          : 'Disconnected from service.'
    );
    setTimeout(() => setNotice(null), 3000);
  };

  const getIcon = (id: string) => {
    switch (id) {
      case 'google_drive':
        return <HardDrive className="h-5 w-5 text-blue-400" />;
      case 'slack':
        return <MessageSquare className="h-5 w-5 text-emerald-400" />;
      case 'google_calendar':
        return <Calendar className="h-5 w-5 text-amber-400" />;
      default:
        return <FolderSync className="h-5 w-5 text-purple-400" />;
    }
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      data-testid="extension-tools-modal"
      aria-label={isRtl ? 'درگاه‌های اتصال به سرویس‌های ابری' : 'Cloud App Connectors'}
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md"
    >
      <div className="w-full max-w-lg rounded-3xl border border-cyan-400/30 bg-[#0B1220] p-5 shadow-2xl text-slate-100 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Link className="h-4 w-4 text-cyan-400" />
            <h3 className="text-xs font-bold text-white">
              {isRtl ? 'درگاه‌های اتصال به سرویس‌های ابری (OAuth Connectors)' : 'Cloud App Connectors (OAuth Slots)'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isRtl ? 'بستن اتصال‌ها' : 'Close connectors'}
            className="rounded-lg p-1 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {notice && (
          <div className="bg-emerald-950/80 border border-emerald-500/30 p-2 text-xs font-semibold text-emerald-300 rounded-xl">
            {notice}
          </div>
        )}

        <div className="space-y-3 text-xs">
          {connectors.map((conn) => (
            <div
              key={conn.id}
              className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/50 p-3.5"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 border border-white/10">
                  {getIcon(conn.id)}
                </div>
                <div>
                  <div className="font-bold text-white">{conn.name}</div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {conn.provider} • {conn.scopes.join(', ')}
                  </div>
                  {conn.connected && conn.connectedAccount && (
                    <div className="text-[10px] text-emerald-400 font-mono mt-0.5">
                      ✓ Connected as {conn.connectedAccount}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleToggle(conn.id, conn.connected)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  conn.connected
                    ? 'border border-rose-500/40 bg-rose-600/20 text-rose-300 hover:bg-rose-600/40'
                    : 'border border-cyan-400/50 bg-cyan-600 text-white hover:bg-cyan-500 shadow-sm'
                }`}
              >
                {conn.connected ? (isRtl ? 'قطع اتصال' : 'Disconnect') : (isRtl ? 'اتصال' : 'Connect')}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
