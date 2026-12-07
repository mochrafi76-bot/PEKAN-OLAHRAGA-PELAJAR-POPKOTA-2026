import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  MapPin,
  Pencil,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import supabaseSchemaSql from '../../supabase/schema.sql?raw';
import {
  DEFAULT_SITE_CONFIG,
  getSafeImageSrc,
} from '../lib/initialDataset';
import {
  AccentTheme,
  Athlete,
  Contingent,
  MatchItem,
  MatchStage,
  MatchStatus,
  ResetMode,
  SchoolLevel,
  SiteConfig,
  Sport,
  SportCategory,
} from '../types/popkota';

export type AdminTab =
  | 'appearance'
  | 'info'
  | 'match'
  | 'standings'
  | 'athlete'
  | 'sport'
  | 'report'
  | 'supabase'
  | 'reset';

interface AdminControlModalProps {
  open: boolean;
  initialTab?: AdminTab;
  onClose: () => void;
  siteConfig: SiteConfig;
  sports: Sport[];
  contingents: Contingent[];
  athletes: Athlete[];
  matches: MatchItem[];
  seeding: boolean;
  onApiRequest: <T = unknown>(
    url: string,
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    body?: unknown,
  ) => Promise<T>;
  onResetData: (mode?: ResetMode) => Promise<void>;
  onSignOut: () => Promise<void>;
  userEmail: string | null;
}

type ImageFieldKey =
  | 'logoUrl'
  | 'heroImageUrl'
  | 'trophyImageUrl'
  | 'sprintImageUrl'
  | 'badmintonImageUrl';

const ALLOWED_FILE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

function compressImageFile(file: File, maxDim: number, asPng: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_FILE_TYPES.has(file.type)) {
      reject(new Error('Format gambar harus PNG, JPG, WebP, atau GIF.'));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error('Ukuran file gambar maksimal 8 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar tidak dapat diproses.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Kanvas gambar tidak tersedia di browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const outUrl = asPng
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.85);
        if (outUrl.length > 600_000) {
          const fallbackUrl = canvas.toDataURL('image/jpeg', 0.72);
          resolve(fallbackUrl);
          return;
        }
        resolve(outUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatIndoDate(dateStr?: string): string {
  if (!dateStr) return 'Hari Ini';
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

export function AdminControlModal({
  open,
  initialTab = 'appearance',
  onClose,
  siteConfig,
  sports,
  contingents,
  athletes,
  matches,
  seeding,
  onApiRequest,
  onResetData,
  onSignOut,
  userEmail,
}: AdminControlModalProps) {
  const todayIsoDate = new Date().toISOString().slice(0, 10);
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);

  // Appearance & Info state
  const [draftConfig, setDraftConfig] = useState<SiteConfig>(siteConfig);

  // Match / Daily Schedule form state
  const [matchSportId, setMatchSportId] = useState(sports[0]?.id || '');
  const [matchEventNumber, setMatchEventNumber] = useState('');
  const [matchStage, setMatchStage] = useState<MatchStage>('Penyisihan');
  const [matchStatus, setMatchStatus] = useState<MatchStatus>('scheduled');
  const [participantAId, setParticipantAId] = useState(athletes[0]?.id || '');
  const [participantBId, setParticipantBId] = useState(athletes[1]?.id || '');
  const [participantInputMode, setParticipantInputMode] = useState<'roster' | 'manual'>(
    athletes.length >= 2 ? 'roster' : 'manual',
  );
  const [customParticipantAName, setCustomParticipantAName] = useState('');
  const [customContingentAName, setCustomContingentAName] = useState('');
  const [customParticipantBName, setCustomParticipantBName] = useState('');
  const [customContingentBName, setCustomContingentBName] = useState('');
  const [matchDate, setMatchDate] = useState(todayIsoDate);
  const [matchStartTime, setMatchStartTime] = useState('09:00');
  const [matchVenue, setMatchVenue] = useState(sports[0]?.venue || '');
  const [scheduleDateFilter, setScheduleDateFilter] = useState<string>('all');
  const [scheduleSportFilter, setScheduleSportFilter] = useState<string>('all');
  const [editingMatchId, setEditingMatchId] = useState<string>('');
  const [editMatchDate, setEditMatchDate] = useState(todayIsoDate);
  const [editMatchTime, setEditMatchTime] = useState('09:00');
  const [editMatchVenue, setEditMatchVenue] = useState('');
  const [editMatchStatus, setEditMatchStatus] = useState<MatchStatus>('scheduled');

  // Contingent add & edit state
  const [contName, setContName] = useState('');
  const [contLevel, setContLevel] = useState<SchoolLevel>('SMA/SMK');
  const [contDistrict, setContDistrict] = useState('');
  const [contAthletesCount, setContAthletesCount] = useState('20');
  const [editingContId, setEditingContId] = useState<string>('');
  const [editGold, setEditGold] = useState('0');
  const [editSilver, setEditSilver] = useState('0');
  const [editBronze, setEditBronze] = useState('0');
  const [editPoints, setEditPoints] = useState('0');

  // Athlete add & edit state
  const [athleteName, setAthleteName] = useState('');
  const [athleteContingentId, setAthleteContingentId] = useState(contingents[0]?.id || '');
  const [athleteSportId, setAthleteSportId] = useState(sports[0]?.id || '');
  const [athleteEvent, setAthleteEvent] = useState('');
  const [athleteScore, setAthleteScore] = useState('85');
  const [editingAthleteId, setEditingAthleteId] = useState('');
  const [stageLabelInput, setStageLabelInput] = useState('Final');
  const [stageScoreInput, setStageScoreInput] = useState('');

  // Sport add & edit state
  const [sportName, setSportName] = useState('');
  const [sportCategory, setSportCategory] = useState<SportCategory>('Individu');
  const [sportVenue, setSportVenue] = useState('');
  const [sportUnit, setSportUnit] = useState('Poin');
  const [sportTotalEvents, setSportTotalEvents] = useState('8');

  // Reset confirmation state
  const [confirmResetMode, setConfirmResetMode] = useState<ResetMode | null>(null);

  // Report download filter state
  const [reportLevelFilter, setReportLevelFilter] = useState<'Semua' | SchoolLevel>('Semua');

  const wasOpenRef = useRef(false);
  const siteConfigRef = useRef(siteConfig);
  siteConfigRef.current = siteConfig;

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setDraftConfig(siteConfigRef.current);
      setTab(initialTab);
      setErrorMessage(null);
      setStatusMessage(null);
      setConfirmResetMode(null);
      setEditingMatchId('');
    }
    wasOpenRef.current = open;
  }, [open, initialTab]);

  useEffect(() => {
    if (sports.length === 0) {
      setMatchSportId('');
      setAthleteSportId('');
    } else {
      if (!sports.some((s) => s.id === matchSportId)) {
        const firstSport = sports[0];
        setMatchSportId(firstSport.id);
        setMatchVenue((prev) => prev || firstSport.venue);
      }
      if (!sports.some((s) => s.id === athleteSportId)) {
        setAthleteSportId(sports[0].id);
      }
    }
  }, [sports, matchSportId, athleteSportId]);

  useEffect(() => {
    if (contingents.length === 0) {
      setAthleteContingentId('');
    } else if (!contingents.some((c) => c.id === athleteContingentId)) {
      setAthleteContingentId(contingents[0].id);
    }
  }, [contingents, athleteContingentId]);

  const uniqueMatchDates = useMemo(() => {
    const set = new Set<string>();
    matches.forEach((m) => {
      if (m.matchDate) set.add(m.matchDate);
    });
    return Array.from(set).sort();
  }, [matches]);

  const filteredScheduleMatches = useMemo(() => {
    return [...matches]
      .filter((m) => {
        if (scheduleDateFilter !== 'all' && m.matchDate !== scheduleDateFilter) {
          return false;
        }
        if (scheduleSportFilter !== 'all' && m.sportId !== scheduleSportFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dateA = a.matchDate || '9999-99-99';
        const dateB = b.matchDate || '9999-99-99';
        const dDiff = dateA.localeCompare(dateB);
        if (dDiff !== 0) return dDiff;
        const timeA = a.startTime || '99:99';
        const timeB = b.startTime || '99:99';
        return timeA.localeCompare(timeB);
      });
  }, [matches, scheduleDateFilter, scheduleSportFilter]);

  const reportContingents = useMemo(() => {
    return [...contingents]
      .filter((c) => reportLevelFilter === 'Semua' || c.level === reportLevelFilter)
      .sort((a, b) => {
        if (b.gold !== a.gold) return b.gold - a.gold;
        if (b.silver !== a.silver) return b.silver - a.silver;
        if (b.bronze !== a.bronze) return b.bronze - a.bronze;
        return b.totalPoints - a.totalPoints;
      });
  }, [contingents, reportLevelFilter]);

  const reportTotals = useMemo(() => {
    return reportContingents.reduce(
      (acc, c) => ({
        gold: acc.gold + c.gold,
        silver: acc.silver + c.silver,
        bronze: acc.bronze + c.bronze,
        medals: acc.medals + c.gold + c.silver + c.bronze,
        points: acc.points + c.totalPoints,
        athletes: acc.athletes + c.athletesCount,
      }),
      { gold: 0, silver: 0, bronze: 0, medals: 0, points: 0, athletes: 0 },
    );
  }, [reportContingents]);

  if (!open) return null;

  const handleDownloadMedalCsv = () => {
    setErrorMessage(null);
    if (reportContingents.length === 0) {
      setErrorMessage('Belum ada data kontingen untuk diunduh pada filter ini.');
      return;
    }
    const headers = [
      'Peringkat',
      'Nama Kontingen / Sekolah',
      'Jenjang',
      'Kecamatan',
      'Emas',
      'Perak',
      'Perunggu',
      'Total Medali',
      'Total Poin',
      'Jumlah Atlet',
      'Pembaruan Terakhir',
    ];
    const rows = reportContingents.map((c, idx) => [
      idx + 1,
      c.name,
      c.level,
      c.district,
      c.gold,
      c.silver,
      c.bronze,
      c.gold + c.silver + c.bronze,
      c.totalPoints,
      c.athletesCount,
      c.updatedAt || '-',
    ]);
    rows.push([
      '',
      `TOTAL (${reportLevelFilter})`,
      reportLevelFilter,
      '-',
      reportTotals.gold,
      reportTotals.silver,
      reportTotals.bronze,
      reportTotals.medals,
      reportTotals.points,
      reportTotals.athletes,
      new Date().toISOString(),
    ]);

    const csvLines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ];
    const dateStamp = new Date().toISOString().slice(0, 10);
    const levelSlug = reportLevelFilter.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(
      `laporan-perolehan-medali-popkota-${levelSlug}-${dateStamp}.csv`,
      `\uFEFF${csvLines.join('\r\n')}`,
      'text/csv;charset=utf-8;',
    );
    setStatusMessage(
      `Laporan CSV perolehan medali (${reportContingents.length} kontingen) berhasil diunduh.`,
    );
  };

  const handleDownloadMedalHtml = () => {
    setErrorMessage(null);
    if (reportContingents.length === 0) {
      setErrorMessage('Belum ada data kontingen untuk dicetak atau diunduh pada filter ini.');
      return;
    }
    const printedAt = new Date().toLocaleString('id-ID', {
      dateStyle: 'long',
      timeStyle: 'short',
    });
    const tableRows = reportContingents
      .map((c, idx) => {
        const total = c.gold + c.silver + c.bronze;
        return `<tr>
          <td style="text-align:center;font-weight:600;">${idx + 1}</td>
          <td style="font-weight:600;">${escapeHtml(c.name)}</td>
          <td>${escapeHtml(c.level)}</td>
          <td>${escapeHtml(c.district)}</td>
          <td style="text-align:right;font-weight:700;color:#b45309;">${c.gold}</td>
          <td style="text-align:right;">${c.silver}</td>
          <td style="text-align:right;color:#c2410c;">${c.bronze}</td>
          <td style="text-align:right;font-weight:700;">${total}</td>
          <td style="text-align:right;font-weight:700;color:#1d4ed8;">${c.totalPoints}</td>
        </tr>`;
      })
      .join('\n');

    const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Laporan Perolehan Medali - ${escapeHtml(siteConfig.brandTitle)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 32px; }
    .header { border-bottom: 2px solid #1e293b; padding-bottom: 14px; margin-bottom: 20px; }
    .title { font-size: 20px; font-weight: 800; margin: 0 0 4px; }
    .meta { font-size: 12px; color: #475569; margin: 2px 0; }
    .summary { display: flex; gap: 16px; margin-bottom: 18px; font-size: 12px; }
    .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 12px; background: #f8fafc; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; }
    th { background: #f1f5f9; text-align: left; font-weight: 700; }
    tfoot td { background: #f8fafc; font-weight: 700; }
    .footer { margin-top: 24px; font-size: 11px; color: #64748b; }
    @media print { body { margin: 16px; } }
  </style>
</head>
<body>
  <div class="header">
    <h1 class="title">LAPORAN RESMI PEROLEHAN MEDALI — ${escapeHtml(siteConfig.brandTitle)}</h1>
    <p class="meta">${escapeHtml(siteConfig.organizerName)} · ${escapeHtml(siteConfig.eventDates)}</p>
    <p class="meta">Jenjang: ${escapeHtml(reportLevelFilter)} · Dicetak: ${escapeHtml(printedAt)}</p>
  </div>
  <div class="summary">
    <div class="box">Kontingen: <strong>${reportContingents.length}</strong></div>
    <div class="box">Emas: <strong>${reportTotals.gold}</strong></div>
    <div class="box">Perak: <strong>${reportTotals.silver}</strong></div>
    <div class="box">Perunggu: <strong>${reportTotals.bronze}</strong></div>
    <div class="box">Total Medali: <strong>${reportTotals.medals}</strong></div>
    <div class="box">Total Poin: <strong>${reportTotals.points}</strong></div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="text-align:center;width:48px;">Pos</th>
        <th>Kontingen / Sekolah</th>
        <th>Jenjang</th>
        <th>Kecamatan</th>
        <th style="text-align:right;">Emas</th>
        <th style="text-align:right;">Perak</th>
        <th style="text-align:right;">Perunggu</th>
        <th style="text-align:right;">Total Medali</th>
        <th style="text-align:right;">Poin</th>
      </tr>
    </thead>
    <tbody>
      ${tableRows}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="4">TOTAL KESELURUHAN</td>
        <td style="text-align:right;">${reportTotals.gold}</td>
        <td style="text-align:right;">${reportTotals.silver}</td>
        <td style="text-align:right;">${reportTotals.bronze}</td>
        <td style="text-align:right;">${reportTotals.medals}</td>
        <td style="text-align:right;">${reportTotals.points}</td>
      </tr>
    </tfoot>
  </table>
  <p class="footer">${escapeHtml(siteConfig.contactInfo)}</p>
</body>
</html>`;

    const dateStamp = new Date().toISOString().slice(0, 10);
    const levelSlug = reportLevelFilter.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(
      `laporan-perolehan-medali-popkota-${levelSlug}-${dateStamp}.html`,
      html,
      'text/html;charset=utf-8;',
    );
    setStatusMessage(
      `Laporan siap cetak (.html) berhasil diunduh. Buka file untuk mencetak atau simpan ke PDF.`,
    );
  };

  const handleImageFileSelect = async (
    field: ImageFieldKey,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const isLogo = field === 'logoUrl';
      const dataUrl = await compressImageFile(file, isLogo ? 256 : 1280, isLogo);
      setDraftConfig((prev) => ({ ...prev, [field]: dataUrl }));
      setStatusMessage(
        isLogo
          ? 'Logo siap diterapkan. Klik "Simpan Pengaturan Tampilan" untuk menyimpan.'
          : 'Gambar siap diterapkan. Klik "Simpan Pengaturan Tampilan" untuk menyimpan.',
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    }
  };

  const handleExecuteReset = async (mode: ResetMode) => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await onResetData(mode);
      if (mode === 'appearance' || mode === 'all') {
        setDraftConfig({ ...DEFAULT_SITE_CONFIG });
      }
      setConfirmResetMode(null);
      const messages: Record<ResetMode, string> = {
        seed: 'Data turnamen berhasil dikembalikan ke dataset contoh awal POPKOTA.',
        empty: 'Semua data klasemen, laga, atlet, cabor, dan notifikasi berhasil dikosongkan.',
        appearance: 'Tampilan, logo, gambar hero, dan informasi turnamen dikembalikan ke bawaan.',
        all: 'Seluruh data turnamen dan pengaturan tampilan berhasil direset ke awal.',
      };
      setStatusMessage(messages[mode]);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mereset data.');
    }
  };

  const activeMatchSport = sports.find((s) => s.id === matchSportId) || sports[0];
  const filteredMatchAthletes = activeMatchSport
    ? athletes.filter((a) => a.sportId === activeMatchSport.id)
    : athletes;
  const candidateAthletes =
    filteredMatchAthletes.length >= 2 ? filteredMatchAthletes : athletes;

  const handleCopySupabaseSql = async () => {
    try {
      await navigator.clipboard.writeText(supabaseSchemaSql);
      setCopiedSql(true);
      setStatusMessage('Skrip SQL Supabase berhasil disalin ke clipboard.');
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      setErrorMessage('Gagal menyalin ke clipboard. Gunakan tombol Unduh SQL atau salin manual.');
    }
  };

  const handleDownloadSupabaseSql = () => {
    triggerFileDownload(
      'popkota-supabase-schema.sql',
      supabaseSchemaSql,
      'application/sql;charset=utf-8;',
    );
    setStatusMessage('File skrip SQL Supabase berhasil diunduh.');
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await onApiRequest('/api/site-config', 'PUT', draftConfig);
      setStatusMessage('Pengaturan tampilan & informasi berhasil diperbarui secara real-time.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSubmitting(false);
    }
  };

  const useManualParticipants =
    candidateAthletes.length < 2 || participantInputMode === 'manual';

  const handleSelectMatchSport = (nextSportId: string) => {
    setMatchSportId(nextSportId);
    const chosen = sports.find((s) => s.id === nextSportId);
    if (chosen) {
      setMatchVenue(chosen.venue);
    }
  };

  const handleCreateMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (!activeMatchSport) {
      setErrorMessage('Tambahkan minimal 1 cabang olahraga di tab Cabor terlebih dahulu.');
      return;
    }

    const finalVenue = matchVenue.trim() || activeMatchSport.venue;

    if (useManualParticipants) {
      if (!customParticipantAName.trim() || !customParticipantBName.trim()) {
        setErrorMessage('Isi nama Peserta / Tim A dan Peserta / Tim B terlebih dahulu.');
        return;
      }
      setSubmitting(true);
      try {
        await onApiRequest('/api/matches', 'POST', {
          sportId: activeMatchSport.id,
          eventNumber: matchEventNumber.trim() || activeMatchSport.name,
          stage: matchStage,
          status: matchStatus,
          participantAName: customParticipantAName.trim(),
          contingentAName: customContingentAName.trim() || 'Kontingen Sekolah',
          participantBName: customParticipantBName.trim(),
          contingentBName: customContingentBName.trim() || 'Kontingen Sekolah',
          venue: finalVenue,
          matchDate,
          startTime: matchStartTime,
        });
        setMatchEventNumber('');
        setCustomParticipantAName('');
        setCustomContingentAName('');
        setCustomParticipantBName('');
        setCustomContingentBName('');
        setStatusMessage(
          'Jadwal pertandingan harian berhasil ditambahkan dan disiarkan real-time.',
        );
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Gagal menambah jadwal.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const pA =
      candidateAthletes.find((a) => a.id === participantAId) || candidateAthletes[0];
    const pB =
      candidateAthletes.find((a) => a.id === participantBId && a.id !== pA?.id) ||
      candidateAthletes.find((a) => a.id !== pA?.id);

    if (!pA || !pB) {
      setErrorMessage(
        'Pilih dua peserta berbeda atau gunakan mode Input Nama Peserta Manual.',
      );
      return;
    }

    setSubmitting(true);
    try {
      await onApiRequest('/api/matches', 'POST', {
        sportId: activeMatchSport.id,
        eventNumber: matchEventNumber.trim() || pA.eventNumber,
        stage: matchStage,
        status: matchStatus,
        participantAId: pA.id,
        participantBId: pB.id,
        venue: finalVenue,
        matchDate,
        startTime: matchStartTime,
      });
      setMatchEventNumber('');
      setStatusMessage(
        'Jadwal pertandingan harian berhasil ditambahkan dan disiarkan real-time.',
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menambah jadwal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickMatchStatusChange = async (
    matchId: string,
    nextStatus: MatchStatus,
  ) => {
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await onApiRequest(`/api/matches/${matchId}`, 'PATCH', { status: nextStatus });
      const label =
        nextStatus === 'live'
          ? 'Berlangsung'
          : nextStatus === 'finished'
          ? 'Selesai'
          : 'Menunggu';
      setStatusMessage(`Status jadwal pertandingan diperbarui menjadi "${label}".`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memperbarui status jadwal.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const startEditMatchSchedule = (m: MatchItem) => {
    setEditingMatchId(m.id);
    setEditMatchDate(m.matchDate || todayIsoDate);
    setEditMatchTime(m.startTime || '09:00');
    setEditMatchVenue(m.venue);
    setEditMatchStatus(m.status);
  };

  const saveEditMatchSchedule = async (matchId: string) => {
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await onApiRequest(`/api/matches/${matchId}`, 'PATCH', {
        matchDate: editMatchDate,
        startTime: editMatchTime,
        venue: editMatchVenue,
        status: editMatchStatus,
      });
      setEditingMatchId('');
      setStatusMessage('Jadwal pertandingan harian berhasil diperbarui.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mengubah jadwal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSchedule = async (matchId: string) => {
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await onApiRequest(`/api/matches/${matchId}`, 'DELETE');
      setStatusMessage('Jadwal pertandingan berhasil dihapus.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menghapus jadwal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateContingent = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (!contName.trim() || !contDistrict.trim()) {
      setErrorMessage('Nama sekolah dan kecamatan wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      await onApiRequest('/api/contingents', 'POST', {
        name: contName,
        level: contLevel,
        district: contDistrict,
        athletesCount: Number(contAthletesCount) || 15,
      });
      setContName('');
      setContDistrict('');
      setStatusMessage('Kontingen baru berhasil ditambahkan ke klasemen.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menambah kontingen.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEditContingent = (c: Contingent) => {
    setEditingContId(c.id);
    setEditGold(String(c.gold));
    setEditSilver(String(c.silver));
    setEditBronze(String(c.bronze));
    setEditPoints(String(c.totalPoints));
  };

  const saveEditContingent = async (id: string) => {
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await onApiRequest(`/api/contingents/${id}`, 'PUT', {
        gold: Number(editGold),
        silver: Number(editSilver),
        bronze: Number(editBronze),
        totalPoints: Number(editPoints),
      });
      setEditingContId('');
      setStatusMessage('Medali & poin kontingen berhasil diperbarui.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mengubah kontingen.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAthlete = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    const contId = athleteContingentId || contingents[0]?.id;
    const spId = athleteSportId || sports[0]?.id;
    if (!contId || !spId || !athleteName.trim() || !athleteEvent.trim()) {
      setErrorMessage('Lengkapi nama atlet, kontingen, cabang olahraga, dan nomor lomba.');
      return;
    }
    setSubmitting(true);
    try {
      await onApiRequest('/api/athletes', 'POST', {
        name: athleteName,
        contingentId: contId,
        sportId: spId,
        eventNumber: athleteEvent,
        initialScore: Number(athleteScore) || 0,
      });
      setAthleteName('');
      setAthleteEvent('');
      setStatusMessage('Atlet baru berhasil didaftarkan ke statistik POPKOTA.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menambah atlet.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddAthletePerformance = async (athlete: Athlete) => {
    if (!stageScoreInput.trim()) return;
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const scoreVal = Number(stageScoreInput);
      await onApiRequest(`/api/athletes/${athlete.id}`, 'PUT', {
        latestScore: scoreVal,
        bestScore: Math.max(athlete.bestScore, scoreVal),
        newStageLabel: stageLabelInput || 'Babak Baru',
        newStageScore: scoreVal,
      });
      setEditingAthleteId('');
      setStageScoreInput('');
      setStatusMessage(`Statistik performa ${athlete.name} berhasil diperbarui.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal memperbarui performa atlet.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSport = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (!sportName.trim() || !sportVenue.trim()) {
      setErrorMessage('Nama cabang olahraga dan venue wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      await onApiRequest('/api/sports', 'POST', {
        name: sportName,
        category: sportCategory,
        venue: sportVenue,
        unit: sportUnit,
        totalEvents: Number(sportTotalEvents) || 8,
      });
      setSportName('');
      setSportVenue('');
      setStatusMessage('Cabang olahraga baru berhasil ditambahkan.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menambah cabang olahraga.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
    >
      <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3
              id="admin-modal-title"
              className="text-xl font-bold text-slate-900 dark:text-slate-100"
            >
              Panel Kendali Penuh Panitia POPKOTA
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Masuk sebagai {userEmail || 'Panitia Terverifikasi'} · Semua perubahan langsung sinkron ke penonton
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel panitia"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Panel Utility Bar */}
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            Pengeditan hanya tersedia untuk Panitia. Pengunjung publik melihat klasemen keseluruhan &amp; hasil pertandingan.
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={seeding}
              onClick={() => {
                setTab('reset');
                setConfirmResetMode(null);
                setErrorMessage(null);
                setStatusMessage(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
              <span>Reset Data</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void onSignOut();
                onClose();
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap"
            >
              Keluar
            </button>
          </div>
        </div>

        {/* Panitia Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700 overflow-x-auto">
          {(
            [
              { id: 'appearance', label: 'Tampilan & Logo' },
              { id: 'info', label: 'Informasi' },
              { id: 'match', label: 'Jadwal & Laga' },
              { id: 'standings', label: 'Klasemen' },
              { id: 'athlete', label: 'Atlet' },
              { id: 'sport', label: 'Cabor' },
              { id: 'report', label: 'Laporan Medali' },
              { id: 'supabase', label: 'SQL Supabase' },
              { id: 'reset', label: 'Reset Data' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setErrorMessage(null);
                setStatusMessage(null);
                setConfirmResetMode(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {statusMessage && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-300">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
            {errorMessage}
          </div>
        )}

        {/* TAB 1: TAMPILAN */}
        {tab === 'appearance' && (
          <form onSubmit={handleSaveConfig} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="admin-brand-title"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Nama Brand / Header
                </label>
                <input
                  id="admin-brand-title"
                  type="text"
                  value={draftConfig.brandTitle}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, brandTitle: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-accent-theme"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Warna Aksen Utama
                </label>
                <select
                  id="admin-accent-theme"
                  value={draftConfig.accentTheme}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      accentTheme: e.target.value as AccentTheme,
                    })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="blue">Biru Juara (Cobalt)</option>
                  <option value="emerald">Zamrud Arena (Emerald)</option>
                  <option value="crimson">Merah Semangat (Crimson)</option>
                  <option value="amber">Emas Kejuaraan (Amber)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="admin-event-badge"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Keterangan Kicker Hero
                </label>
                <input
                  id="admin-event-badge"
                  type="text"
                  value={draftConfig.eventBadgeText}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, eventBadgeText: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="admin-hero-title"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Judul Utama Hero
                </label>
                <input
                  id="admin-hero-title"
                  type="text"
                  value={draftConfig.heroTitle}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, heroTitle: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="admin-hero-subtitle"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Deskripsi Hero
                </label>
                <textarea
                  id="admin-hero-subtitle"
                  rows={2}
                  value={draftConfig.heroSubtitle}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, heroSubtitle: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-stadium-caption"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Label Stadion Utama
                </label>
                <input
                  id="admin-stadium-caption"
                  type="text"
                  value={draftConfig.stadiumCaption}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, stadiumCaption: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-stadium-subcaption"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Subjudul Banner Stadion
                </label>
                <input
                  id="admin-stadium-subcaption"
                  type="text"
                  value={draftConfig.stadiumSubcaption}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, stadiumSubcaption: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Logo &amp; Gambar Arena
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Unggah file gambar (PNG/JPG/WebP) atau tempel tautan URL gambar untuk logo header, banner stadion, dan foto sorotan.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {(
                  [
                    {
                      key: 'logoUrl',
                      label: 'Logo Header & Footer (Opsional)',
                      defaultVal: DEFAULT_SITE_CONFIG.logoUrl,
                      placeholder: 'URL logo atau unggah PNG/JPG...',
                      clearLabel: 'Hapus Logo',
                    },
                    {
                      key: 'heroImageUrl',
                      label: 'Gambar Banner Stadion Utama',
                      defaultVal: DEFAULT_SITE_CONFIG.heroImageUrl,
                      placeholder: 'URL gambar banner utama...',
                      clearLabel: 'Pakai Bawaan',
                    },
                    {
                      key: 'trophyImageUrl',
                      label: 'Foto Sorotan 1 (Penghargaan Resmi)',
                      defaultVal: DEFAULT_SITE_CONFIG.trophyImageUrl,
                      placeholder: 'URL foto sorotan 1...',
                      clearLabel: 'Pakai Bawaan',
                    },
                    {
                      key: 'sprintImageUrl',
                      label: 'Foto Sorotan 2 (Lintasan & Lapangan)',
                      defaultVal: DEFAULT_SITE_CONFIG.sprintImageUrl,
                      placeholder: 'URL foto sorotan 2...',
                      clearLabel: 'Pakai Bawaan',
                    },
                    {
                      key: 'badmintonImageUrl',
                      label: 'Foto Sorotan 3 (Arena Indoor)',
                      defaultVal: DEFAULT_SITE_CONFIG.badmintonImageUrl,
                      placeholder: 'URL foto sorotan 3...',
                      clearLabel: 'Pakai Bawaan',
                    },
                  ] as const
                ).map((item) => {
                  const currentVal = draftConfig[item.key] || '';
                  const safePreviewSrc = getSafeImageSrc(currentVal, '');
                  return (
                    <div
                      key={item.key}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center gap-3"
                    >
                      <div className="w-14 h-14 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden flex items-center justify-center shrink-0">
                        {safePreviewSrc ? (
                          <img
                            src={safePreviewSrc}
                            alt={item.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImagePlus className="w-5 h-5 text-slate-400" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {item.label}
                        </div>
                        <input
                          type="text"
                          aria-label={item.label}
                          value={
                            currentVal.startsWith('data:image/')
                              ? '[Gambar diunggah dari perangkat]'
                              : currentVal
                          }
                          readOnly={currentVal.startsWith('data:image/')}
                          onChange={(e) =>
                            setDraftConfig({
                              ...draftConfig,
                              [item.key]: e.target.value,
                            })
                          }
                          placeholder={item.placeholder}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100"
                        />
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap">
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Unggah</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => void handleImageFileSelect(item.key, e)}
                            className="sr-only"
                          />
                        </label>
                        {currentVal !== item.defaultVal && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftConfig({
                                ...draftConfig,
                                [item.key]: item.defaultVal,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{item.clearLabel}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Visibilitas Bagian Halaman &amp; Tema Default
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                {(
                  [
                    ['defaultDarkMode', 'Mode Gelap Default'],
                    ['showHeroVisuals', 'Sorotan Foto Arena'],
                    ['showStandings', 'Tabel Klasemen'],
                    ['showMatches', 'Skor Pertandingan'],
                    ['showAthletes', 'Statistik Atlet (Panitia)'],
                    ['showNotifications', 'Notifikasi Pemenang (Panitia)'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(draftConfig[key])}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, [key]: e.target.checked })
                      }
                      className="rounded border-slate-300"
                    />
                    <span className="text-slate-700 dark:text-slate-300">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Pengaturan Tampilan'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: INFORMASI */}
        {tab === 'info' && (
          <form onSubmit={handleSaveConfig} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="admin-announcement-title"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Judul Pengumuman Resmi Panitia
                </label>
                <input
                  id="admin-announcement-title"
                  type="text"
                  value={draftConfig.announcementTitle}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      announcementTitle: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="admin-announcement-body"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Isi Pengumuman / Informasi Penting
                </label>
                <textarea
                  id="admin-announcement-body"
                  rows={3}
                  value={draftConfig.announcementBody}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      announcementBody: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-organizer-name"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Penyelenggara Resmi
                </label>
                <input
                  id="admin-organizer-name"
                  type="text"
                  value={draftConfig.organizerName}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, organizerName: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="admin-event-dates"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Tanggal Pelaksanaan
                </label>
                <input
                  id="admin-event-dates"
                  type="text"
                  value={draftConfig.eventDates}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, eventDates: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="admin-contact-info"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Informasi Sekretariat / Kontak Panitia
                </label>
                <input
                  id="admin-contact-info"
                  type="text"
                  value={draftConfig.contactInfo}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, contactInfo: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Informasi Turnamen'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: JADWAL PERTANDINGAN HARIAN & LAGA */}
        {tab === 'match' && (
          <div className="space-y-6">
            {sports.length === 0 ? (
              <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    Cabang Olahraga Belum Tersedia
                  </div>
                  <p className="text-xs text-amber-800 dark:text-amber-300">
                    Buat minimal satu cabang olahraga terlebih dahulu sebelum menyusun jadwal pertandingan harian.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('sport')}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-700 text-white hover:bg-amber-800 whitespace-nowrap shrink-0"
                >
                  Tambah Cabor Sekarang
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleCreateMatch}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Buat Jadwal Pertandingan Harian
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Atur cabang olahraga, tanggal, jam mulai, lokasi venue, dan status pertandingan.
                    </p>
                  </div>
                  {candidateAthletes.length >= 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setParticipantInputMode((prev) =>
                          prev === 'roster' ? 'manual' : 'roster',
                        )
                      }
                      className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      {useManualParticipants
                        ? 'Pilih dari Daftar Atlet'
                        : 'Input Nama Tim/Peserta Manual'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="admin-match-sport"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Cabang Olahraga
                    </label>
                    <select
                      id="admin-match-sport"
                      value={activeMatchSport?.id || ''}
                      onChange={(e) => handleSelectMatchSport(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      {sports.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-match-event"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Nomor Lomba / Kategori
                    </label>
                    <input
                      id="admin-match-event"
                      type="text"
                      value={matchEventNumber}
                      onChange={(e) => setMatchEventNumber(e.target.value)}
                      placeholder="Contoh: Tunggal Putra SMA"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-match-date"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Tanggal Pertandingan
                    </label>
                    <input
                      id="admin-match-date"
                      type="date"
                      value={matchDate}
                      onChange={(e) => setMatchDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-match-start-time"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Jam Mulai (WIB)
                    </label>
                    <input
                      id="admin-match-start-time"
                      type="time"
                      value={matchStartTime}
                      onChange={(e) => setMatchStartTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-match-venue"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Lokasi / Arena Pertandingan
                    </label>
                    <input
                      id="admin-match-venue"
                      type="text"
                      value={matchVenue}
                      onChange={(e) => setMatchVenue(e.target.value)}
                      placeholder={activeMatchSport?.venue || 'GOR Utama Kota'}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="admin-match-status"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Status
                      </label>
                      <select
                        id="admin-match-status"
                        value={matchStatus}
                        onChange={(e) => setMatchStatus(e.target.value as MatchStatus)}
                        className="w-full px-2.5 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        <option value="scheduled">Menunggu</option>
                        <option value="live">Berlangsung</option>
                        <option value="finished">Selesai</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="admin-match-stage"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Babak
                      </label>
                      <select
                        id="admin-match-stage"
                        value={matchStage}
                        onChange={(e) => setMatchStage(e.target.value as MatchStage)}
                        className="w-full px-2.5 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        <option value="Penyisihan">Penyisihan</option>
                        <option value="Perempat Final">Perempat Final</option>
                        <option value="Semifinal">Semifinal</option>
                        <option value="Final">Final</option>
                      </select>
                    </div>
                  </div>

                  {useManualParticipants ? (
                    <>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="admin-match-manual-a"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Peserta / Tim A
                        </label>
                        <input
                          id="admin-match-manual-a"
                          type="text"
                          value={customParticipantAName}
                          onChange={(e) => setCustomParticipantAName(e.target.value)}
                          placeholder="Nama Atlet / Tim A"
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                        />
                        <input
                          type="text"
                          aria-label="Asal sekolah atau kontingen A"
                          list="popkota-contingent-suggestions"
                          value={customContingentAName}
                          onChange={(e) => setCustomContingentAName(e.target.value)}
                          placeholder="Kontingen / Sekolah A (opsional)"
                          className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="admin-match-manual-b"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Peserta / Tim B
                        </label>
                        <input
                          id="admin-match-manual-b"
                          type="text"
                          value={customParticipantBName}
                          onChange={(e) => setCustomParticipantBName(e.target.value)}
                          placeholder="Nama Atlet / Tim B"
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                        />
                        <input
                          type="text"
                          aria-label="Asal sekolah atau kontingen B"
                          list="popkota-contingent-suggestions"
                          value={customContingentBName}
                          onChange={(e) => setCustomContingentBName(e.target.value)}
                          placeholder="Kontingen / Sekolah B (opsional)"
                          className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                        />
                      </div>
                      <datalist id="popkota-contingent-suggestions">
                        {contingents.map((c) => (
                          <option key={c.id} value={c.name} />
                        ))}
                      </datalist>
                    </>
                  ) : (
                    <>
                      <div>
                        <label
                          htmlFor="admin-match-participant-a"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          Peserta / Tim A
                        </label>
                        <select
                          id="admin-match-participant-a"
                          value={participantAId}
                          onChange={(e) => setParticipantAId(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                        >
                          {candidateAthletes.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.contingentName})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="admin-match-participant-b"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          Peserta / Tim B
                        </label>
                        <select
                          id="admin-match-participant-b"
                          value={participantBId}
                          onChange={(e) => setParticipantBId(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                        >
                          {candidateAthletes.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.contingentName})
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan Jadwal Pertandingan'}
                  </button>
                </div>
              </form>
            )}

            {/* Daftar Jadwal Pertandingan Harian */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Daftar Jadwal Pertandingan Harian ({filteredScheduleMatches.length})
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Ubah status langsung (Menunggu, Berlangsung, Selesai) atau sunting jam &amp; lokasi pertandingan.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter tanggal jadwal pertandingan"
                    value={scheduleDateFilter}
                    onChange={(e) => setScheduleDateFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="all">Semua Tanggal</option>
                    {uniqueMatchDates.map((d) => (
                      <option key={d} value={d}>
                        {formatIndoDate(d)}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter cabang olahraga jadwal"
                    value={scheduleSportFilter}
                    onChange={(e) => setScheduleSportFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="all">Semua Cabor</option>
                    {sports.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredScheduleMatches.length === 0 ? (
                <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
                  Belum ada jadwal pertandingan pada filter ini. Gunakan formulir di atas untuk membuat jadwal harian.
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
                  {filteredScheduleMatches.map((m) => {
                    const isEditingSchedule = editingMatchId === m.id;
                    return (
                      <div key={m.id} className="p-3 space-y-2 text-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-blue-700 dark:text-blue-400">
                                <Clock className="w-3 h-3" />
                                <span>
                                  {m.startTime ? `${m.startTime} WIB` : m.scheduledTime}
                                </span>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                <span>{formatIndoDate(m.matchDate)}</span>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {m.sportName}
                              </span>
                              <span>({m.stage})</span>
                            </div>

                            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {m.participantAName} <span className="text-slate-400 font-normal">vs</span>{' '}
                              {m.participantBName}
                              {(m.status !== 'scheduled' || m.scoreA > 0 || m.scoreB > 0) && (
                                <span className="ml-2 font-mono-num text-blue-700 dark:text-blue-400">
                                  ({m.scoreA} - {m.scoreB})
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3" />
                                <span>{m.venue}</span>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{m.eventNumber}</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <select
                              aria-label={`Ubah status ${m.participantAName} vs ${m.participantBName}`}
                              disabled={submitting}
                              value={m.status}
                              onChange={(e) =>
                                void handleQuickMatchStatusChange(
                                  m.id,
                                  e.target.value as MatchStatus,
                                )
                              }
                              className={`px-2.5 py-1 text-xs font-semibold rounded-md border ${
                                m.status === 'live'
                                  ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                                  : m.status === 'finished'
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
                              }`}
                            >
                              <option value="scheduled">Menunggu</option>
                              <option value="live">Berlangsung</option>
                              <option value="finished">Selesai</option>
                            </select>

                            <button
                              type="button"
                              onClick={() =>
                                isEditingSchedule
                                  ? setEditingMatchId('')
                                  : startEditMatchSchedule(m)
                              }
                              aria-label={`Edit jadwal ${m.participantAName} vs ${m.participantBName}`}
                              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void handleDeleteSchedule(m.id)}
                              aria-label={`Hapus jadwal ${m.participantAName} vs ${m.participantBName}`}
                              className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isEditingSchedule && (
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                            <input
                              type="date"
                              aria-label="Edit tanggal pertandingan"
                              value={editMatchDate}
                              onChange={(e) => setEditMatchDate(e.target.value)}
                              className="px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                            />
                            <input
                              type="time"
                              aria-label="Edit jam mulai"
                              value={editMatchTime}
                              onChange={(e) => setEditMatchTime(e.target.value)}
                              className="px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                            />
                            <input
                              type="text"
                              aria-label="Edit lokasi pertandingan"
                              value={editMatchVenue}
                              onChange={(e) => setEditMatchVenue(e.target.value)}
                              placeholder="Lokasi arena"
                              className="flex-1 min-w-[140px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                            />
                            <select
                              aria-label="Edit status pertandingan"
                              value={editMatchStatus}
                              onChange={(e) =>
                                setEditMatchStatus(e.target.value as MatchStatus)
                              }
                              className="px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                            >
                              <option value="scheduled">Menunggu</option>
                              <option value="live">Berlangsung</option>
                              <option value="finished">Selesai</option>
                            </select>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void saveEditMatchSchedule(m.id)}
                              className="px-2.5 py-1 text-xs font-semibold rounded bg-blue-700 text-white hover:bg-blue-800"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMatchId('')}
                              className="px-2.5 py-1 text-xs rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              Batal
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: KLASEMEN & KONTINGEN */}
        {tab === 'standings' && (
          <div className="space-y-6">
            <div className="p-3.5 rounded-lg border border-blue-200 dark:border-blue-900/70 bg-blue-50/60 dark:bg-blue-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Unduh Laporan Perolehan Medali
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Ekspor rekap resmi perolehan medali kontingen sekolah ke format Excel (CSV) atau dokumen siap cetak.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadMedalCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Unduh CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMedalHtml}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Unduh Cetak (.HTML)</span>
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {contingents.map((c) => {
                const isEditing = editingContId === c.id;
                return (
                  <div
                    key={c.id}
                    className="p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {c.name}
                      </div>
                      <div className="text-slate-500">
                        {c.level} · {c.district}
                      </div>
                    </div>
                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          value={editGold}
                          onChange={(e) => setEditGold(e.target.value)}
                          aria-label="Emas"
                          className="w-14 px-2 py-1 border rounded dark:bg-slate-900 dark:border-slate-700"
                        />
                        <input
                          type="number"
                          value={editSilver}
                          onChange={(e) => setEditSilver(e.target.value)}
                          aria-label="Perak"
                          className="w-14 px-2 py-1 border rounded dark:bg-slate-900 dark:border-slate-700"
                        />
                        <input
                          type="number"
                          value={editBronze}
                          onChange={(e) => setEditBronze(e.target.value)}
                          aria-label="Perunggu"
                          className="w-14 px-2 py-1 border rounded dark:bg-slate-900 dark:border-slate-700"
                        />
                        <input
                          type="number"
                          value={editPoints}
                          onChange={(e) => setEditPoints(e.target.value)}
                          aria-label="Total Poin"
                          className="w-16 px-2 py-1 border rounded dark:bg-slate-900 dark:border-slate-700"
                        />
                        <button
                          type="button"
                          onClick={() => void saveEditContingent(c.id)}
                          className="px-2.5 py-1 bg-blue-700 text-white rounded font-medium"
                        >
                          Simpan
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <span className="font-mono-num">
                          {c.gold}E · {c.silver}P · {c.bronze}Pr · {c.totalPoints}pt
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditContingent(c)}
                          className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          Edit Medali
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void onApiRequest(`/api/contingents/${c.id}`, 'DELETE')
                          }
                          aria-label={`Hapus ${c.name}`}
                          className="p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleCreateContingent}
              className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800"
            >
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Tambah Kontingen Baru
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  aria-label="Nama sekolah atau kontingen"
                  value={contName}
                  onChange={(e) => setContName(e.target.value)}
                  placeholder="Nama Sekolah (misal: SMAN 2 Kota)"
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <select
                  aria-label="Jenjang sekolah"
                  value={contLevel}
                  onChange={(e) => setContLevel(e.target.value as SchoolLevel)}
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="SD">SD</option>
                  <option value="SMP">SMP</option>
                  <option value="SMA/SMK">SMA/SMK</option>
                </select>
                <input
                  type="text"
                  aria-label="Kecamatan kontingen"
                  value={contDistrict}
                  onChange={(e) => setContDistrict(e.target.value)}
                  placeholder="Kecamatan"
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  aria-label="Jumlah atlet kontingen"
                  value={contAthletesCount}
                  onChange={(e) => setContAthletesCount(e.target.value)}
                  placeholder="Jumlah Atlet"
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800"
                >
                  Tambah Kontingen
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 5: ATLET */}
        {tab === 'athlete' && (
          <div className="space-y-6">
            <div className="space-y-2 max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {athletes.map((a) => (
                <div
                  key={a.id}
                  className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {a.name}
                    </div>
                    <div className="text-slate-500">
                      {a.contingentName} · {a.sportName} · Rekor: {a.bestScore}{' '}
                      {a.scoreUnit}
                    </div>
                  </div>
                  {editingAthleteId === a.id ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={stageLabelInput}
                        onChange={(e) => setStageLabelInput(e.target.value)}
                        placeholder="Babak"
                        className="w-24 px-2 py-1 border rounded dark:bg-slate-900 dark:border-slate-700"
                      />
                      <input
                        type="number"
                        step="0.1"
                        value={stageScoreInput}
                        onChange={(e) => setStageScoreInput(e.target.value)}
                        placeholder="Skor"
                        className="w-20 px-2 py-1 border rounded dark:bg-slate-900 dark:border-slate-700"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddAthletePerformance(a)}
                        className="px-2.5 py-1 bg-blue-700 text-white rounded font-medium"
                      >
                        Simpan
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAthleteId(a.id);
                          setStageScoreInput(String(a.latestScore));
                        }}
                        className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        + Catat Skor
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onApiRequest(`/api/athletes/${a.id}`, 'DELETE')
                        }
                        aria-label={`Hapus ${a.name}`}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <form
              onSubmit={handleCreateAthlete}
              className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800"
            >
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Daftarkan Atlet Baru
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  aria-label="Nama lengkap atlet"
                  value={athleteName}
                  onChange={(e) => setAthleteName(e.target.value)}
                  placeholder="Nama Lengkap Atlet"
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <select
                  aria-label="Kontingen atlet"
                  value={athleteContingentId || contingents[0]?.id || ''}
                  onChange={(e) => setAthleteContingentId(e.target.value)}
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {contingents.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Cabang olahraga atlet"
                  value={athleteSportId || sports[0]?.id || ''}
                  onChange={(e) => setAthleteSportId(e.target.value)}
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {sports.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label="Nomor lomba atlet"
                  value={athleteEvent}
                  onChange={(e) => setAthleteEvent(e.target.value)}
                  placeholder="Nomor Lomba (misal: Lompat Jauh)"
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  step="0.1"
                  aria-label="Skor awal atlet"
                  value={athleteScore}
                  onChange={(e) => setAthleteScore(e.target.value)}
                  placeholder="Skor Awal"
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800"
                >
                  Daftarkan Atlet
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 6: CABANG OLAHRAGA */}
        {tab === 'sport' && (
          <div className="space-y-6">
            <div className="space-y-2 max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {sports.map((s) => (
                <div
                  key={s.id}
                  className="p-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {s.name} · {s.category}
                    </div>
                    <div className="text-slate-500">
                      {s.venue} · {s.completedEvents}/{s.totalEvents} nomor ({s.unit})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onApiRequest(`/api/sports/${s.id}`, 'DELETE')}
                    aria-label={`Hapus ${s.name}`}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleCreateSport}
              className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800"
            >
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Tambah Cabang Olahraga Baru
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  aria-label="Nama cabang olahraga"
                  value={sportName}
                  onChange={(e) => setSportName(e.target.value)}
                  placeholder="Nama Cabang (misal: Panahan)"
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <select
                  aria-label="Kategori cabang olahraga"
                  value={sportCategory}
                  onChange={(e) => setSportCategory(e.target.value as SportCategory)}
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Individu">Individu</option>
                  <option value="Beregu">Beregu</option>
                  <option value="Beladiri">Beladiri</option>
                  <option value="Akuatik">Akuatik</option>
                </select>
                <input
                  type="text"
                  aria-label="Lokasi venue cabang olahraga"
                  value={sportVenue}
                  onChange={(e) => setSportVenue(e.target.value)}
                  placeholder="Lokasi Venue"
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="text"
                  aria-label="Satuan skor cabang olahraga"
                  value={sportUnit}
                  onChange={(e) => setSportUnit(e.target.value)}
                  placeholder="Satuan Skor (Poin / Gol)"
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  aria-label="Total nomor lomba"
                  value={sportTotalEvents}
                  onChange={(e) => setSportTotalEvents(e.target.value)}
                  placeholder="Total Nomor Lomba"
                  className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800"
                >
                  Tambah Cabang Olahraga
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 7: UNDUH LAPORAN PEROLEHAN MEDALI */}
        {tab === 'report' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Unduh Laporan Perolehan Medali Kontingen
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Pilih filter jenjang sekolah, periksa ringkasan perolehan medali, lalu unduh laporan resmi CSV (Excel) atau HTML siap cetak.
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 shrink-0">
                  {(['Semua', 'SMA/SMK', 'SMP', 'SD'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setReportLevelFilter(lvl)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        reportLevelFilter === lvl
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500">Kontingen</div>
                  <div className="font-mono-num text-base font-bold text-slate-900 dark:text-slate-100">
                    {reportContingents.length}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-amber-700 dark:text-amber-400">Emas</div>
                  <div className="font-mono-num text-base font-bold text-amber-700 dark:text-amber-400">
                    {reportTotals.gold}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500">Perak</div>
                  <div className="font-mono-num text-base font-bold text-slate-700 dark:text-slate-200">
                    {reportTotals.silver}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-orange-700 dark:text-orange-400">Perunggu</div>
                  <div className="font-mono-num text-base font-bold text-orange-700 dark:text-orange-400">
                    {reportTotals.bronze}
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-blue-700 dark:text-blue-400">Total Poin</div>
                  <div className="font-mono-num text-base font-bold text-blue-700 dark:text-blue-400">
                    {reportTotals.points}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadMedalHtml}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <FileText className="w-4 h-4" />
                  <span>Unduh Laporan Siap Cetak (.HTML)</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMedalCsv}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Laporan Excel / CSV (.CSV)</span>
                </button>
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="max-h-64 overflow-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                      <th className="py-2.5 px-3 w-12">Pos</th>
                      <th className="py-2.5 px-3">Sekolah / Kontingen</th>
                      <th className="py-2.5 px-3">Jenjang</th>
                      <th className="py-2.5 px-3 text-right text-amber-700 dark:text-amber-400">Emas</th>
                      <th className="py-2.5 px-3 text-right">Perak</th>
                      <th className="py-2.5 px-3 text-right text-orange-700 dark:text-orange-400">Perunggu</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                      <th className="py-2.5 px-3 text-right text-blue-700 dark:text-blue-400">Poin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reportContingents.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-8 px-4 text-center text-slate-500 dark:text-slate-400"
                        >
                          Belum ada data kontingen pada filter {reportLevelFilter}.
                        </td>
                      </tr>
                    ) : (
                      reportContingents.map((c, idx) => (
                        <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-2 px-3 font-mono-num font-semibold">
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">
                            {c.name}
                            <div className="text-[11px] font-normal text-slate-500">
                              {c.district}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                            {c.level}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-num font-bold text-amber-700 dark:text-amber-400">
                            {c.gold}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-num font-semibold">
                            {c.silver}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-num font-semibold text-orange-700 dark:text-orange-400">
                            {c.bronze}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-num font-bold">
                            {c.gold + c.silver + c.bronze}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-num font-bold text-blue-700 dark:text-blue-400">
                            {c.totalPoints}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 8: SQL SUPABASE */}
        {tab === 'supabase' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Database className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  <span>Skrip SQL Skema Database Supabase</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Salin skrip SQL di bawah ini lalu jalankan di <strong>Supabase Dashboard &rarr; SQL Editor</strong> untuk membuat seluruh tabel, kebijakan keamanan RLS, dan sinkronisasi Realtime antar perangkat.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadSupabaseSql}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh .SQL</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopySupabaseSql()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  {copiedSql ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedSql ? 'SQL Tersalin' : 'Salin SQL'}</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>supabase/schema.sql</span>
                <span>{supabaseSchemaSql.split('\n').length} baris</span>
              </div>
              <pre className="p-4 text-xs font-mono leading-relaxed overflow-auto max-h-96 select-all">
                <code>{supabaseSchemaSql}</code>
              </pre>
            </div>
          </div>
        )}

        {/* TAB 9: RESET DATA */}
        {tab === 'reset' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5 leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                Pilih jenis reset sesuai kebutuhan. Perubahan langsung tersinkron ke seluruh tampilan penonton secara real-time.
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {(
                [
                  {
                    mode: 'seed',
                    title: 'Reset Data Turnamen ke Contoh Awal',
                    desc: `Mengembalikan ${contingents.length} kontingen, laga, atlet, cabor, dan notifikasi ke dataset demo POPKOTA. Logo dan tampilan kustom tetap dipertahankan.`,
                    btnLabel: 'Reset Data Contoh',
                    danger: false,
                  },
                  {
                    mode: 'empty',
                    title: 'Kosongkan Semua Data Turnamen (Mulai dari Nol)',
                    desc: 'Menghapus seluruh kontingen sekolah, hasil pertandingan, atlet, cabang olahraga, dan riwayat notifikasi agar Anda dapat mengisi data sekolah sendiri dari awal.',
                    btnLabel: 'Kosongkan Data',
                    danger: true,
                  },
                  {
                    mode: 'appearance',
                    title: 'Reset Tampilan, Logo & Informasi Situs',
                    desc: 'Mengembalikan nama brand, logo header, gambar hero, foto sorotan, warna tema, dan teks pengumuman ke pengaturan standar.',
                    btnLabel: 'Reset Tampilan & Logo',
                    danger: false,
                  },
                  {
                    mode: 'all',
                    title: 'Reset Total (Semua Data & Tampilan)',
                    desc: 'Mengembalikan seluruh data turnamen dan pengaturan tampilan/logo ke kondisi awal bawaan aplikasi.',
                    btnLabel: 'Reset Total',
                    danger: true,
                  },
                ] as const
              ).map((item) => {
                const isConfirming = confirmResetMode === item.mode;
                return (
                  <div
                    key={item.mode}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={seeding}
                            onClick={() => setConfirmResetMode(null)}
                            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={seeding}
                            onClick={() => void handleExecuteReset(item.mode)}
                            className={`px-3.5 py-2 text-xs font-semibold rounded-lg text-white disabled:opacity-50 whitespace-nowrap ${
                              item.danger
                                ? 'bg-red-600 hover:bg-red-700'
                                : 'bg-blue-700 hover:bg-blue-800'
                            }`}
                          >
                            {seeding ? 'Memproses...' : 'Ya, Konfirmasi Reset'}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={seeding}
                          onClick={() => setConfirmResetMode(item.mode)}
                          className={`px-3.5 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap transition-colors ${
                            item.danger
                              ? 'border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                              : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {item.btnLabel}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
