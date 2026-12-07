import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Play,
  Plus,
  Radio,
  Trash2,
  Trophy,
} from 'lucide-react';
import {
  MatchItem,
  MatchStatus,
  MedalType,
  Sport,
} from '../types/popkota';

interface LiveMatchesSectionProps {
  matches: MatchItem[];
  sports: Sport[];
  isAdmin: boolean;
  onApiRequest: <T = unknown>(
    url: string,
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    body?: unknown,
  ) => Promise<T>;
  onOpenNewMatch?: () => void;
}

const STATUS_TABS: Array<{ key: 'all' | MatchStatus; label: string }> = [
  { key: 'all', label: 'Semua' },
  { key: 'scheduled', label: 'Menunggu' },
  { key: 'live', label: 'Berlangsung' },
  { key: 'finished', label: 'Selesai' },
];

function formatMatchDateShort(dateStr?: string): string {
  if (!dateStr) return '';
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  } catch {
    return dateStr;
  }
}

export function LiveMatchesSection({
  matches,
  sports,
  isAdmin,
  onApiRequest,
  onOpenNewMatch,
}: LiveMatchesSectionProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | MatchStatus>('all');
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [busyMatchId, setBusyMatchId] = useState<string | null>(null);
  const [finalizingMatch, setFinalizingMatch] = useState<MatchItem | null>(null);
  const [winnerSide, setWinnerSide] = useState<'A' | 'B'>('A');
  const [medalAwarded, setMedalAwarded] = useState<MedalType>('gold');
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const uniqueDates = useMemo(() => {
    const set = new Set<string>();
    matches.forEach((m) => {
      if (m.matchDate) set.add(m.matchDate);
    });
    return Array.from(set).sort();
  }, [matches]);

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (sportFilter !== 'all' && m.sportId !== sportFilter) return false;
      if (dateFilter !== 'all' && m.matchDate !== dateFilter) return false;
      return true;
    });
  }, [matches, statusFilter, sportFilter, dateFilter]);

  const handleScoreBump = async (match: MatchItem, side: 'A' | 'B', delta: number) => {
    setBusyMatchId(match.id);
    setActionFeedback(null);
    try {
      const nextA = side === 'A' ? Math.max(0, match.scoreA + delta) : match.scoreA;
      const nextB = side === 'B' ? Math.max(0, match.scoreB + delta) : match.scoreB;
      await onApiRequest(`/api/matches/${match.id}`, 'PATCH', {
        scoreA: nextA,
        scoreB: nextB,
        status: match.status === 'finished' ? 'finished' : 'live',
      });
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Gagal memperbarui skor.');
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleStartLive = async (match: MatchItem) => {
    setBusyMatchId(match.id);
    setActionFeedback(null);
    try {
      await onApiRequest(`/api/matches/${match.id}`, 'PATCH', {
        scoreA: match.scoreA,
        scoreB: match.scoreB,
        status: 'live',
      });
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Gagal memulai pertandingan.');
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    setBusyMatchId(matchId);
    setActionFeedback(null);
    try {
      await onApiRequest(`/api/matches/${matchId}`, 'DELETE');
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Gagal menghapus laga.');
    } finally {
      setBusyMatchId(null);
    }
  };

  const openFinalizeDialog = (match: MatchItem) => {
    setFinalizingMatch(match);
    setWinnerSide(match.scoreA >= match.scoreB ? 'A' : 'B');
    setMedalAwarded(match.stage === 'Final' ? 'gold' : 'none');
  };

  const handleConfirmFinalize = async () => {
    if (!finalizingMatch) return;
    setBusyMatchId(finalizingMatch.id);
    setActionFeedback(null);
    try {
      await onApiRequest(`/api/matches/${finalizingMatch.id}/finalize`, 'POST', {
        scoreA: finalizingMatch.scoreA,
        scoreB: finalizingMatch.scoreB,
        winnerSide,
        medalAwarded,
      });
      setFinalizingMatch(null);
    } catch (err) {
      setActionFeedback(
        err instanceof Error ? err.message : 'Gagal menyelesaikan pertandingan.',
      );
    } finally {
      setBusyMatchId(null);
    }
  };

  return (
    <section id="pertandingan" className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Skor &amp; Jadwal Langsung
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Hasil Pertandingan Real-Time
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Pantau skor langsung di setiap arena dan umumkan pemenang secara otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700 overflow-x-auto">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                  statusFilter === tab.key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {uniqueDates.length > 0 && (
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter tanggal pertandingan"
              className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[40px]"
            >
              <option value="all">Semua Tanggal</option>
              {uniqueDates.map((d) => (
                <option key={d} value={d}>
                  {formatMatchDateShort(d)}
                </option>
              ))}
            </select>
          )}

          <select
            value={sportFilter}
            onChange={(e) => setSportFilter(e.target.value)}
            aria-label="Filter cabang olahraga"
            className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[40px]"
          >
            <option value="all">Semua Cabang Olahraga</option>
            {sports.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          {isAdmin && onOpenNewMatch && (
            <button
              type="button"
              onClick={onOpenNewMatch}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 dark:bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-slate-800 dark:hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>Atur Jadwal</span>
            </button>
          )}
        </div>
      </div>

      {actionFeedback && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {actionFeedback}
        </div>
      )}

      {filteredMatches.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <Trophy className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
            Tidak ada pertandingan pada filter ini
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Pilih status atau cabang olahraga lain untuk melihat jadwal dan hasil laga.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredMatches.map((match) => {
            const isBusy = busyMatchId === match.id;
            const isLive = match.status === 'live';
            const isFinished = match.status === 'finished';

            return (
              <article
                key={match.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {match.sportName}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{match.eventNumber}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{match.stage}</span>
                    </div>

                    {isLive ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600 dark:text-red-400 shrink-0">
                        <Radio className="w-3.5 h-3.5 animate-pulse" />
                        <span>BERLANGSUNG</span>
                      </span>
                    ) : isFinished ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Selesai</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Menunggu</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-4 space-y-3">
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p
                          className={`text-base font-semibold truncate ${
                            isFinished && match.winnerSide === 'A'
                              ? 'text-blue-700 dark:text-blue-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {match.participantAName}
                          {isFinished && match.winnerSide === 'A' ? ' (Pemenang)' : ''}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {match.contingentAName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isAdmin && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleScoreBump(match, 'A', -1)}
                              className="w-8 h-8 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                              aria-label="Kurangi skor peserta A"
                            >
                              -1
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleScoreBump(match, 'A', 1)}
                              className="w-8 h-8 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                              aria-label="Tambah skor peserta A"
                            >
                              +1
                            </button>
                          </div>
                        )}
                        <span className="min-w-[44px] text-right text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
                          {match.scoreA}
                        </span>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 dark:border-slate-800" />

                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p
                          className={`text-base font-semibold truncate ${
                            isFinished && match.winnerSide === 'B'
                              ? 'text-blue-700 dark:text-blue-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {match.participantBName}
                          {isFinished && match.winnerSide === 'B' ? ' (Pemenang)' : ''}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {match.contingentBName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isAdmin && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleScoreBump(match, 'B', -1)}
                              className="w-8 h-8 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                              aria-label="Kurangi skor peserta B"
                            >
                              -1
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleScoreBump(match, 'B', 1)}
                              className="w-8 h-8 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                              aria-label="Tambah skor peserta B"
                            >
                              +1
                            </button>
                          </div>
                        )}
                        <span className="min-w-[44px] text-right text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
                          {match.scoreB}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>{match.venue}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {match.startTime
                          ? `${match.matchDate ? `${formatMatchDateShort(match.matchDate)} · ` : ''}${match.startTime} WIB`
                          : match.scheduledTime}
                      </span>
                    </span>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-2">
                      {match.status === 'scheduled' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStartLive(match)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Mulai Live</span>
                        </button>
                      )}
                      {!isFinished && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openFinalizeDialog(match)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Trophy className="w-3.5 h-3.5" />
                          <span>Selesaikan &amp; Notifikasi</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteMatch(match.id)}
                        aria-label="Hapus laga"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {isFinished && match.medalAwarded !== 'none' && (
                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                      Medali{' '}
                      {match.medalAwarded === 'gold'
                        ? 'Emas'
                        : match.medalAwarded === 'silver'
                        ? 'Perak'
                        : 'Perunggu'}{' '}
                      · {match.winnerContingentName}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {finalizingMatch && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="finalize-match-title"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div>
              <h3
                id="finalize-match-title"
                className="text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                Tetapkan Pemenang Pertandingan
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {finalizingMatch.sportName} · {finalizingMatch.eventNumber} ·{' '}
                {finalizingMatch.stage}
              </p>
            </div>

            <div className="space-y-3">
              <div className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Pilih Pemenang Resmi
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setWinnerSide('A')}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    winnerSide === 'A'
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {finalizingMatch.participantAName}
                    </span>
                    <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-slate-100">
                      {finalizingMatch.scoreA}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {finalizingMatch.contingentAName}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setWinnerSide('B')}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    winnerSide === 'B'
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {finalizingMatch.participantBName}
                    </span>
                    <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-slate-100">
                      {finalizingMatch.scoreB}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {finalizingMatch.contingentBName}
                  </p>
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="medal-awarded-select"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Medali Kejuaraan
              </label>
              <select
                id="medal-awarded-select"
                value={medalAwarded}
                onChange={(e) => setMedalAwarded(e.target.value as MedalType)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="gold">Medali Emas (Pemenang) + Perak (Finalis)</option>
                <option value="silver">Medali Perak</option>
                <option value="bronze">Medali Perunggu</option>
                <option value="none">Tanpa Medali (Babak Penyisihan/Semifinal)</option>
              </select>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Mengonfirmasi pemenang akan memperbarui klasemen medali, statistik atlet, grafik performa cabor, dan mengirim notifikasi otomatis ke seluruh pengguna.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setFinalizingMatch(null)}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 rounded-lg whitespace-nowrap shrink-0"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyMatchId === finalizingMatch.id}
                onClick={() => void handleConfirmFinalize()}
                className="px-4 py-2 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {busyMatchId === finalizingMatch.id
                  ? 'Menyimpan...'
                  : 'Simpan & Kirim Notifikasi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
