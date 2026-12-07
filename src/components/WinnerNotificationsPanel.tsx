import { useMemo, useState } from 'react';
import { Bell, BellRing, CheckCheck, Trophy, Volume2, VolumeX } from 'lucide-react';
import { NotificationMedalType, WinnerNotification } from '../types/popkota';

interface WinnerNotificationsPanelProps {
  notifications: WinnerNotification[];
  unreadIds: Set<string>;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onMarkAllRead: () => void;
  onPreviewToast: (notif: WinnerNotification) => void;
}

const MEDAL_LABELS: Record<NotificationMedalType, string> = {
  gold: 'Medali Emas',
  silver: 'Medali Perak',
  bronze: 'Medali Perunggu',
  match_win: 'Pemenang Laga',
};

export function WinnerNotificationsPanel({
  notifications,
  unreadIds,
  soundEnabled,
  onToggleSound,
  onMarkAllRead,
  onPreviewToast,
}: WinnerNotificationsPanelProps) {
  const [filterType, setFilterType] = useState<'all' | NotificationMedalType>('all');
  const [browserPerm, setBrowserPerm] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  const filtered = useMemo(() => {
    if (filterType === 'all') return notifications;
    return notifications.filter((n) => n.medalType === filterType);
  }, [notifications, filterType]);

  const requestPushPermission = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setBrowserPerm(result);
    } catch {
      // Ignore permission dialog denial in restricted frames
    }
  };

  return (
    <section id="notifikasi" className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Siaran Pemenang Otomatis
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Notifikasi Pemenang Pertandingan
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Setiap pertandingan yang selesai akan otomatis mengirimkan pengumuman pemenang secara real-time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleSound}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-blue-600" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" />
            )}
            <span>{soundEnabled ? 'Suara Aktif' : 'Suara Nonaktif'}</span>
          </button>

          {browserPerm !== 'unsupported' && browserPerm !== 'granted' && (
            <button
              type="button"
              onClick={() => void requestPushPermission()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/70 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <BellRing className="w-4 h-4" />
              <span>Aktifkan Push Browser</span>
            </button>
          )}

          {unreadIds.size > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-700 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <CheckCheck className="w-4 h-4" />
              <span>Tandai Semua Dibaca ({unreadIds.size})</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700 w-fit overflow-x-auto">
        {(
          [
            { key: 'all', label: 'Semua' },
            { key: 'gold', label: 'Emas' },
            { key: 'silver', label: 'Perak' },
            { key: 'bronze', label: 'Perunggu' },
            { key: 'match_win', label: 'Babak Laga' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilterType(tab.key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
              filterType === tab.key
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <Bell className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
            Belum ada notifikasi pemenang
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Notifikasi akan muncul otomatis saat panitia menyelesaikan pertandingan.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((notif) => {
            const isUnread = unreadIds.has(notif.id);
            return (
              <div
                key={notif.id}
                className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  isUnread ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-amber-700 dark:text-amber-400">
                      {MEDAL_LABELS[notif.medalType]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{notif.sportName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{notif.eventNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>{notif.stage}</span>
                    {isUnread && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-blue-700 dark:text-blue-400">
                          Baru
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {notif.winnerName} ({notif.winnerContingentName})
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {notif.message}
                  </p>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Skor Akhir
                    </div>
                    <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-slate-100">
                      {notif.scoreSummary}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPreviewToast(notif)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Trophy className="w-3.5 h-3.5 text-amber-600" />
                    <span>Tampilkan</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
