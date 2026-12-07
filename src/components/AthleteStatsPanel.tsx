import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, Search, UserCheck } from 'lucide-react';
import { Athlete, Sport } from '../types/popkota';

interface AthleteStatsPanelProps {
  athletes: Athlete[];
  sports: Sport[];
  selectedContingentFilter: string;
  onClearContingentFilter: () => void;
  isAdmin: boolean;
  onOpenNewAthlete?: () => void;
}

export function AthleteStatsPanel({
  athletes,
  sports,
  selectedContingentFilter,
  onClearContingentFilter,
  isAdmin,
  onOpenNewAthlete,
}: AthleteStatsPanelProps) {
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [selectedAthleteId, setSelectedAthleteId] = useState<string>('');

  const filteredAthletes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return athletes
      .filter((a) => {
        if (sportFilter !== 'all' && a.sportId !== sportFilter) return false;
        if (
          selectedContingentFilter &&
          a.contingentName.toLowerCase() !== selectedContingentFilter.toLowerCase()
        ) {
          return false;
        }
        if (
          q &&
          !a.name.toLowerCase().includes(q) &&
          !a.contingentName.toLowerCase().includes(q) &&
          !a.eventNumber.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const medA = a.goldMedals * 10 + a.silverMedals * 5 + a.bronzeMedals;
        const medB = b.goldMedals * 10 + b.silverMedals * 5 + b.bronzeMedals;
        if (medB !== medA) return medB - medA;
        return b.wins - a.wins;
      });
  }, [athletes, sportFilter, selectedContingentFilter, search]);

  useEffect(() => {
    if (
      filteredAthletes.length > 0 &&
      !filteredAthletes.some((a) => a.id === selectedAthleteId)
    ) {
      setSelectedAthleteId(filteredAthletes[0].id);
    }
  }, [filteredAthletes, selectedAthleteId]);

  const activeAthlete = useMemo(
    () => filteredAthletes.find((a) => a.id === selectedAthleteId) || filteredAthletes[0] || null,
    [filteredAthletes, selectedAthleteId],
  );

  const athleteChartData = useMemo(() => {
    if (!activeAthlete) return [];
    return activeAthlete.performanceLabels.map((label, idx) => ({
      stage: label,
      skor: activeAthlete.performanceScores[idx] ?? 0,
    }));
  }, [activeAthlete]);

  return (
    <section id="atlet" className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Profil &amp; Rekor Pelajar
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Statistik Atlet Peserta
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Rasio kemenangan, rekor terbaik, raihan medali, dan progresi skor per babak untuk setiap atlet.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {selectedContingentFilter && (
            <button
              type="button"
              onClick={onClearContingentFilter}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 whitespace-nowrap shrink-0"
            >
              Kontingen: {selectedContingentFilter} ×
            </button>
          )}

          <select
            value={sportFilter}
            onChange={(e) => setSportFilter(e.target.value)}
            aria-label="Filter atlet berdasarkan cabang olahraga"
            className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 min-h-[40px]"
          >
            <option value="all">Semua Cabor</option>
            {sports.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atlet atau nomor..."
              aria-label="Cari nama atlet atau nomor lomba"
              className="w-full sm:w-56 pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>

          {isAdmin && onOpenNewAthlete && (
            <button
              type="button"
              onClick={onOpenNewAthlete}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 dark:bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-slate-800 dark:hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Atlet</span>
            </button>
          )}
        </div>
      </div>

      {filteredAthletes.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <UserCheck className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
            Atlet tidak ditemukan
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Coba bersihkan kata kunci pencarian atau pilih cabang olahraga lainnya.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-3 px-4">Atlet &amp; Sekolah</th>
                    <th className="py-3 px-4 hidden sm:table-cell">Cabor &amp; Nomor</th>
                    <th className="py-3 px-4 text-right">M / K</th>
                    <th className="py-3 px-4 text-right">Rekor</th>
                    <th className="py-3 px-4 text-right">Medali</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredAthletes.map((athlete) => {
                    const isSelected = activeAthlete?.id === athlete.id;
                    const winRate =
                      athlete.matchesPlayed > 0
                        ? Math.round((athlete.wins / athlete.matchesPlayed) * 100)
                        : 0;
                    const totalMedals =
                      athlete.goldMedals + athlete.silverMedals + athlete.bronzeMedals;

                    return (
                      <tr
                        key={athlete.id}
                        onClick={() => setSelectedAthleteId(athlete.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-50/80 dark:bg-blue-950/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {athlete.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {athlete.contingentName} · {athlete.schoolLevel}
                          </div>
                        </td>
                        <td className="py-3 px-4 hidden sm:table-cell">
                          <div className="text-slate-800 dark:text-slate-200 font-medium">
                            {athlete.sportName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {athlete.eventNumber}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300">
                          {athlete.wins}/{athlete.matchesPlayed}{' '}
                          <span className="text-xs text-slate-400">({winRate}%)</span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                          {athlete.bestScore}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            {athlete.scoreUnit}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-bold text-amber-700 dark:text-amber-400">
                          {totalMedals > 0
                            ? `${athlete.goldMedals}E · ${athlete.silverMedals}P · ${athlete.bronzeMedals}Pr`
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {activeAthlete && (
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {activeAthlete.sportName} · {activeAthlete.eventNumber}
                </div>
                <h3 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                  {activeAthlete.name}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {activeAthlete.contingentName} · Jenjang {activeAthlete.schoolLevel}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Rasio Menang</div>
                  <div className="mt-0.5 text-xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
                    {activeAthlete.matchesPlayed > 0
                      ? Math.round((activeAthlete.wins / activeAthlete.matchesPlayed) * 100)
                      : 0}
                    %
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Skor Terbaik</div>
                  <div className="mt-0.5 text-xl font-bold font-mono-num text-blue-700 dark:text-blue-400">
                    {activeAthlete.bestScore} {activeAthlete.scoreUnit}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Total Medali</div>
                  <div className="mt-0.5 text-xl font-bold font-mono-num text-amber-700 dark:text-amber-400">
                    {activeAthlete.goldMedals +
                      activeAthlete.silverMedals +
                      activeAthlete.bronzeMedals}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Kurva Performa per Babak ({activeAthlete.scoreUnit})
                  </h4>
                  <span className="text-xs font-mono-num text-slate-500">
                    Terakhir: {activeAthlete.latestScore} {activeAthlete.scoreUnit}
                  </span>
                </div>
                <div className="h-[210px] w-full min-w-0">
                  <ResponsiveContainer
                    width="100%"
                    height={210}
                    minWidth={0}
                    initialDimension={{ width: 480, height: 210 }}
                  >
                    <AreaChart
                      data={athleteChartData}
                      margin={{ top: 8, right: 10, left: -16, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="athleteScoreFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.6} />
                      <XAxis
                        dataKey="stage"
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #E2E8F0',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="skor"
                        name={`Skor (${activeAthlete.scoreUnit})`}
                        stroke="#1D4ED8"
                        strokeWidth={2.5}
                        fill="url(#athleteScoreFill)"
                        dot={{ r: 4, fill: '#1D4ED8' }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
