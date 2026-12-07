import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { Athlete, MatchItem, Sport } from '../types/popkota';

interface SportPerformanceChartsProps {
  sports: Sport[];
  athletes: Athlete[];
  matches: MatchItem[];
}

const LINE_COLORS = ['#1D4ED8', '#B45309', '#0F766E', '#BE123C'];

export function SportPerformanceCharts({
  sports,
  athletes,
  matches,
}: SportPerformanceChartsProps) {
  const [selectedSportId, setSelectedSportId] = useState<string>('');

  useEffect(() => {
    if (sports.length > 0 && !sports.some((s) => s.id === selectedSportId)) {
      setSelectedSportId(sports[0].id);
    }
  }, [sports, selectedSportId]);

  const activeSport = useMemo(
    () => sports.find((s) => s.id === selectedSportId) || sports[0] || null,
    [sports, selectedSportId],
  );

  const sportAthletes = useMemo(() => {
    if (!activeSport) return [];
    return athletes
      .filter((a) => a.sportId === activeSport.id)
      .sort((a, b) => b.bestScore - a.bestScore);
  }, [athletes, activeSport]);

  const sportMatches = useMemo(() => {
    if (!activeSport) return [];
    return matches.filter((m) => m.sportId === activeSport.id);
  }, [matches, activeSport]);

  const comparisonBarData = useMemo(() => {
    return sportAthletes.slice(0, 6).map((a) => ({
      nama: a.name.length > 16 ? `${a.name.slice(0, 15)}…` : a.name,
      sekolah: a.contingentName,
      terbaik: a.bestScore,
      terakhir: a.latestScore,
    }));
  }, [sportAthletes]);

  const stageTrendData = useMemo(() => {
    const topAthletes = sportAthletes.slice(0, 4);
    const maxLen = topAthletes.reduce(
      (max, a) => Math.max(max, a.performanceLabels.length),
      0,
    );
    const rows: Array<Record<string, string | number>> = [];
    for (let i = 0; i < maxLen; i += 1) {
      const fallbackLabel =
        topAthletes.find((a) => a.performanceLabels[i])?.performanceLabels[i] ||
        `Babak ${i + 1}`;
      const row: Record<string, string | number> = { babak: fallbackLabel };
      topAthletes.forEach((a) => {
        if (a.performanceScores[i] !== undefined) {
          row[a.name] = a.performanceScores[i];
        }
      });
      rows.push(row);
    }
    return { rows, seriesAthletes: topAthletes };
  }, [sportAthletes]);

  if (!activeSport) {
    return (
      <section id="grafik" className="space-y-4">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Analitik Cabang Olahraga
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Grafik Performa per Cabang Olahraga
          </h2>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <BarChart3 className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Grafik performa akan otomatis tampil setelah data cabang olahraga dan atlet dimuat.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section id="grafik" className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Analitik Cabang Olahraga
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Grafik Performa per Cabang Olahraga
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Visualisasi progresi skor antar babak dan perbandingan rekor terbaik atlet pada setiap cabang olahraga.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {sports.map((sport) => {
          const isActive = sport.id === activeSport.id;
          return (
            <button
              key={sport.id}
              type="button"
              onClick={() => setSelectedSportId(sport.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                isActive
                  ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              {sport.name}
            </button>
          );
        })}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Cabang Olahraga</div>
          <div className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
            {activeSport.name} · {activeSport.category}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Lokasi Arena</div>
          <div className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
            {activeSport.venue}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Progres Nomor Lomba</div>
          <div className="mt-1 text-base font-bold font-mono-num text-blue-700 dark:text-blue-400">
            {activeSport.completedEvents} / {activeSport.totalEvents} Nomor
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Atlet &amp; Laga Tercatat</div>
          <div className="mt-1 text-base font-bold font-mono-num text-slate-900 dark:text-slate-100">
            {sportAthletes.length} Atlet · {sportMatches.length} Laga
          </div>
        </div>
      </div>

      {sportAthletes.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Belum ada atlet yang terdaftar pada cabang {activeSport.name}.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="mb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Tren Progresi Performa Babak ({activeSport.unit})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Peningkatan capaian skor atlet unggulan dari kualifikasi hingga final.
              </p>
            </div>
            <div className="h-[280px] w-full min-w-0">
              <ResponsiveContainer
                width="100%"
                height={280}
                minWidth={0}
                initialDimension={{ width: 520, height: 280 }}
              >
                <LineChart
                  data={stageTrendData.rows}
                  margin={{ top: 8, right: 16, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.6} />
                  <XAxis
                    dataKey="babak"
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#64748B' }}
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
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  {stageTrendData.seriesAthletes.map((a, idx) => (
                    <Line
                      key={a.id}
                      type="monotone"
                      dataKey={a.name}
                      stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="mb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Perbandingan Skor Terbaik vs Terakhir ({activeSport.unit})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Konsistensi performa atlet pada cabang {activeSport.name}.
              </p>
            </div>
            <div className="h-[280px] w-full min-w-0">
              <ResponsiveContainer
                width="100%"
                height={280}
                minWidth={0}
                initialDimension={{ width: 520, height: 280 }}
              >
                <BarChart
                  data={comparisonBarData}
                  margin={{ top: 8, right: 16, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.6} />
                  <XAxis
                    dataKey="nama"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#64748B' }}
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
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="terbaik"
                    name={`Skor Terbaik (${activeSport.unit})`}
                    fill="#1D4ED8"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="terakhir"
                    name={`Skor Terakhir (${activeSport.unit})`}
                    fill="#94A3B8"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
