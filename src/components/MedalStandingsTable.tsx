import { useMemo, useState } from 'react';
import { Award, Medal, Search } from 'lucide-react';
import { Contingent, SchoolLevel } from '../types/popkota';

interface MedalStandingsTableProps {
  contingents: Contingent[];
  loading: boolean;
  onSelectContingent?: (contingentName: string) => void;
}

const LEVEL_FILTERS: Array<'Semua' | SchoolLevel> = ['Semua', 'SMA/SMK', 'SMP', 'SD'];

export function MedalStandingsTable({
  contingents,
  loading,
  onSelectContingent,
}: MedalStandingsTableProps) {
  const [levelFilter, setLevelFilter] = useState<'Semua' | SchoolLevel>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contingents.filter((c) => {
      if (levelFilter !== 'Semua' && c.level !== levelFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.district.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [contingents, levelFilter, searchQuery]);

  const topThree = useMemo(() => filtered.slice(0, 3), [filtered]);

  return (
    <section id="klasemen" className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Klasemen Medali Real-Time
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Peringkat Kontingen Sekolah
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Urutan otomatis berdasarkan perolehan medali emas, perak, perunggu, dan total poin kejuaraan.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700">
            {LEVEL_FILTERS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                  levelFilter === lvl
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari sekolah atau kecamatan..."
              aria-label="Cari sekolah atau kecamatan"
              className="w-full sm:w-56 pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-10 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <Medal className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
            Belum ada data kontingen yang sesuai
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Ubah filter jenjang atau masuk sebagai Panitia untuk menginisialisasi data turnamen POPKOTA.
          </p>
        </div>
      ) : (
        <>
          {topThree.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {topThree.map((c, idx) => {
                const totalMedals = c.gold + c.silver + c.bronze;
                const rankLabel = idx === 0 ? 'Peringkat 1' : idx === 1 ? 'Peringkat 2' : 'Peringkat 3';
                const rankAccent =
                  idx === 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : idx === 1
                    ? 'text-slate-600 dark:text-slate-300'
                    : 'text-orange-700 dark:text-orange-400';

                const cardClass = `text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 transition-colors ${
                  onSelectContingent
                    ? 'hover:border-blue-300 dark:hover:border-blue-700 cursor-pointer'
                    : ''
                }`;

                const cardBody = (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-semibold ${rankAccent}`}>{rankLabel}</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {c.level} · {c.district}
                      </span>
                    </div>
                    <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                      {c.name}
                    </h3>
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-4 gap-2 text-center">
                      <div>
                        <div className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                          Emas
                        </div>
                        <div className="mt-0.5 text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100">
                          {c.gold}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          Perak
                        </div>
                        <div className="mt-0.5 text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100">
                          {c.silver}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-orange-700 dark:text-orange-400 font-medium">
                          Perunggu
                        </div>
                        <div className="mt-0.5 text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100">
                          {c.bronze}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-blue-700 dark:text-blue-400 font-medium">
                          Total
                        </div>
                        <div className="mt-0.5 text-lg font-bold font-mono-num text-blue-700 dark:text-blue-400">
                          {totalMedals}
                        </div>
                      </div>
                    </div>
                  </>
                );

                return onSelectContingent ? (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectContingent(c.name)}
                    className={cardClass}
                  >
                    {cardBody}
                  </button>
                ) : (
                  <div key={c.id} className={cardClass}>
                    {cardBody}
                  </div>
                );
              })}
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-3 px-4 w-16">Pos</th>
                    <th className="py-3 px-4">Kontingen / Sekolah</th>
                    <th className="py-3 px-4 hidden sm:table-cell">Jenjang &amp; Wilayah</th>
                    <th className="py-3 px-4 text-right text-amber-700 dark:text-amber-400">
                      Emas
                    </th>
                    <th className="py-3 px-4 text-right text-slate-600 dark:text-slate-300">
                      Perak
                    </th>
                    <th className="py-3 px-4 text-right text-orange-700 dark:text-orange-400">
                      Perunggu
                    </th>
                    <th className="py-3 px-4 text-right">Total Medali</th>
                    <th className="py-3 px-4 text-right">Poin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filtered.map((c, index) => {
                    const totalMedals = c.gold + c.silver + c.bronze;
                    return (
                      <tr
                        key={c.id}
                        onClick={onSelectContingent ? () => onSelectContingent(c.name) : undefined}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                          onSelectContingent ? 'cursor-pointer' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono-num font-semibold text-slate-700 dark:text-slate-300">
                          {String(index + 1).padStart(2, '0')}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                            {index === 0 && (
                              <Award className="w-4 h-4 text-amber-600 shrink-0" />
                            )}
                            <span>{c.name}</span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 sm:hidden">
                            {c.level} · {c.district}
                          </div>
                        </td>
                        <td className="py-3 px-4 hidden sm:table-cell text-xs text-slate-500 dark:text-slate-400">
                          {c.level} · {c.district} · {c.athletesCount} atlet
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-bold text-amber-700 dark:text-amber-400">
                          {c.gold}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-700 dark:text-slate-300">
                          {c.silver}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-semibold text-orange-700 dark:text-orange-400">
                          {c.bronze}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-900 dark:text-slate-100">
                          {totalMedals}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-semibold text-blue-700 dark:text-blue-400">
                          {c.totalPoints}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
