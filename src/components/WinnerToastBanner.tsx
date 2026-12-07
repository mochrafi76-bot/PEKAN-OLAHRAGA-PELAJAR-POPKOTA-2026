import { Trophy, X } from 'lucide-react';
import { WinnerNotification } from '../types/popkota';

interface WinnerToastBannerProps {
  notification: WinnerNotification | null;
  onDismiss: () => void;
  onJumpToNotifications: () => void;
}

export function WinnerToastBanner({
  notification,
  onDismiss,
  onJumpToNotifications,
}: WinnerToastBannerProps) {
  if (!notification) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 max-w-md w-[calc(100vw-2rem)] bg-slate-900 dark:bg-slate-800 text-white border border-slate-700 rounded-xl p-4 shadow-xl"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
          <Trophy className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium text-amber-300">
            Notifikasi Pemenang Otomatis · {notification.sportName}
          </div>
          <h4 className="mt-0.5 text-sm font-bold text-white truncate">
            {notification.winnerName} — {notification.winnerContingentName}
          </h4>
          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
            {notification.message}
          </p>
          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                onJumpToNotifications();
                onDismiss();
              }}
              className="text-xs font-semibold text-blue-300 hover:text-blue-200 underline underline-offset-2 whitespace-nowrap"
            >
              Lihat Riwayat Pemenang
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup notifikasi pemenang"
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
