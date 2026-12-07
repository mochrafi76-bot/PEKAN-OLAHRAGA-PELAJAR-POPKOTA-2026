import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarDays,
  MapPin,
  Medal,
  Moon,
  Radio,
  ShieldCheck,
  Sun,
  Trophy,
  Users,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MedalStandingsTable } from './components/MedalStandingsTable';
import { LiveMatchesSection } from './components/LiveMatchesSection';
import { AthleteStatsPanel } from './components/AthleteStatsPanel';
import { WinnerNotificationsPanel } from './components/WinnerNotificationsPanel';
import { WinnerToastBanner } from './components/WinnerToastBanner';
import { AdminControlModal, AdminTab } from './components/AdminControlModal';
import { PanitiaAuthModal } from './components/PanitiaAuthModal';
import { usePopkotaData } from './hooks/usePopkotaData';
import { getSafeImageSrc } from './lib/initialDataset';
import { AccentTheme } from './types/popkota';

const HERO_STADIUM_IMG = '/src/assets/images/popkota_stadium_hero_1796372656152.jpg';
const TROPHY_EMBLEM_IMG = '/src/assets/images/popkota_trophy_emblem_1796372654726.jpg';
const SPRINT_PORTRAIT_IMG = '/src/assets/images/athlete_sprint_portrait_1796372654816.jpg';
const BADMINTON_ACTION_IMG = '/src/assets/images/athlete_badminton_action_1796372656219.jpg';

const ACCENT_BUTTON_CLASSES: Record<AccentTheme, string> = {
  blue: 'bg-blue-700 hover:bg-blue-800 text-white',
  emerald: 'bg-emerald-700 hover:bg-emerald-800 text-white',
  crimson: 'bg-rose-700 hover:bg-rose-800 text-white',
  amber: 'bg-amber-700 hover:bg-amber-800 text-white',
};

const ACCENT_TEXT_CLASSES: Record<AccentTheme, string> = {
  blue: 'text-blue-700 dark:text-blue-400',
  emerald: 'text-emerald-700 dark:text-emerald-400',
  crimson: 'text-rose-700 dark:text-rose-400',
  amber: 'text-amber-700 dark:text-amber-400',
};

function PopkotaDashboard() {
  const {
    userEmail,
    isAdmin,
    authBusy,
    authStatus,
    siteConfig,
    sports,
    contingents,
    athletes,
    matches,
    notifications,
    unreadCount,
    unreadIds,
    loading,
    seeding,
    activeToast,
    soundEnabled,
    setSoundEnabled,
    apiRequest,
    loginPanitiaWithPassword,
    claimPanitiaAccount,
    signOutUser,
    handleResetData,
    markAllNotificationsRead,
    dismissToast,
    triggerManualToast,
  } = usePopkotaData();

  const [darkMode, setDarkMode] = useState(siteConfig.defaultDarkMode);
  const [selectedContingentFilter, setSelectedContingentFilter] = useState('');
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('appearance');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);

  useEffect(() => {
    setDarkMode(siteConfig.defaultDarkMode);
  }, [siteConfig.defaultDarkMode]);

  useEffect(() => {
    setHeroImgFailed(false);
  }, [siteConfig.heroImageUrl]);

  useEffect(() => {
    setLogoImgFailed(false);
  }, [siteConfig.logoUrl]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  const kpis = useMemo(() => {
    const liveMatches = matches.filter((m) => m.status === 'live').length;
    const totalGold = contingents.reduce((sum, c) => sum + c.gold, 0);
    return {
      contingentCount: contingents.length,
      liveMatches,
      athleteCount: athletes.length,
      totalGold,
    };
  }, [contingents, matches, athletes]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleOpenAdmin = (tab: AdminTab) => {
    setAdminInitialTab(tab);
    setAdminModalOpen(true);
  };

  const handleSelectContingent = (name: string) => {
    setSelectedContingentFilter(name);
    scrollToSection('atlet');
  };

  const primaryBtnClass = ACCENT_BUTTON_CLASSES[siteConfig.accentTheme] || ACCENT_BUTTON_CLASSES.blue;
  const accentTextClass = ACCENT_TEXT_CLASSES[siteConfig.accentTheme] || ACCENT_TEXT_CLASSES.blue;
  const safeLogoUrl = getSafeImageSrc(siteConfig.logoUrl, '');
  const safeHeroImageUrl = getSafeImageSrc(siteConfig.heroImageUrl, HERO_STADIUM_IMG);
  const safeTrophyImageUrl = getSafeImageSrc(siteConfig.trophyImageUrl, TROPHY_EMBLEM_IMG);
  const safeSprintImageUrl = getSafeImageSrc(siteConfig.sprintImageUrl, SPRINT_PORTRAIT_IMG);
  const safeBadmintonImageUrl = getSafeImageSrc(siteConfig.badmintonImageUrl, BADMINTON_ACTION_IMG);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 md:pb-0">
      {/* Top Bar: Strict 3-Zone Contract */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark + Optional Custom Logo */}
          <a
            href="#klasemen"
            className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            {safeLogoUrl && !logoImgFailed && (
              <img
                src={safeLogoUrl}
                alt={`Logo ${siteConfig.brandTitle}`}
                referrerPolicy="no-referrer"
                onError={() => setLogoImgFailed(true)}
                className="w-8 h-8 rounded-md object-contain shrink-0"
              />
            )}
            <span>{siteConfig.brandTitle}</span>
          </a>

          {/* Zone 2: Single-line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#klasemen"
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Klasemen
            </a>
            <a
              href="#pertandingan"
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pertandingan
            </a>
            {isAdmin && (
              <>
                <a
                  href="#atlet"
                  className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Atlet
                </a>
                <a
                  href="#notifikasi"
                  className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Notifikasi{unreadCount > 0 ? ` (${unreadCount})` : ''}
                </a>
              </>
            )}
          </nav>

          {/* Zone 3: Dark Mode Toggle + Panitia Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span className="hidden sm:inline">{darkMode ? 'Terang' : 'Gelap'}</span>
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={() => handleOpenAdmin('appearance')}
                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${primaryBtnClass}`}
              >
                Panel Panitia
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 text-xs font-semibold bg-slate-900 dark:bg-blue-600 text-white rounded-lg hover:bg-slate-800 dark:hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                Masuk Panitia
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-14">
        {/* Hero Split Section */}
        <section className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div>
                <div className={`text-xs font-medium ${accentTextClass}`}>
                  {siteConfig.eventBadgeText}
                </div>
                <h1 className="mt-3 text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.12] [text-wrap:balance]">
                  {siteConfig.heroTitle}
                </h1>
                <p className="mt-4 text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                  {siteConfig.heroSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href="#klasemen"
                  className={`px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${primaryBtnClass}`}
                >
                  Lihat Klasemen
                </a>
                <a
                  href="#pertandingan"
                  className="px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                >
                  Hasil Pertandingan
                </a>
              </div>
            </div>

            <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 min-h-[260px]">
              {!heroImgFailed ? (
                <img
                  src={safeHeroImageUrl}
                  alt="Stadion utama Pekan Olahraga Pelajar Kota saat senja"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[260px] bg-gradient-to-br from-slate-800 to-blue-950 flex flex-col items-center justify-center p-6 text-white">
                  <Trophy className="w-10 h-10 text-amber-400" />
                  <p className="mt-2 font-display font-bold text-lg">Arena Utama POPKOTA</p>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-6">
                <p className="text-xs font-medium text-slate-200">
                  {siteConfig.stadiumCaption}
                </p>
                <p className="mt-1 text-lg font-bold text-white">
                  {siteConfig.stadiumSubcaption}
                </p>
              </div>
            </div>
          </div>

          {/* 4-Column KPI Strip in Full-Width Row Below Hero Split */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Kontingen Sekolah
              </div>
              <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
                {kpis.contingentCount}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                SD · SMP · SMA/SMK
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Laga Berlangsung
              </div>
              <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono-num text-red-600 dark:text-red-400">
                {kpis.liveMatches}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Pembaruan skor langsung
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Atlet Terdaftar
              </div>
              <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
                {kpis.athleteCount}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Tercatat pada {sports.length} cabor
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Medali Emas Terbagi
              </div>
              <div className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono-num text-amber-700 dark:text-amber-400">
                {kpis.totalGold}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {matches.filter((m) => m.status === 'finished').length} pertandingan selesai
              </div>
            </div>
          </div>

          {/* Official Panitia Announcement & Tournament Information Banner */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className={`font-semibold ${accentTextClass}`}>
                  {siteConfig.announcementTitle}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>{siteConfig.eventDates}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{siteConfig.contactInfo}</span>
                </span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {siteConfig.announcementBody}
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleOpenAdmin('info')}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Edit Informasi
              </button>
            )}
          </div>
        </section>

        {/* Section 1: Real-Time Medal Standings (Public & Panitia) */}
        {(siteConfig.showStandings || !isAdmin) && (
          <MedalStandingsTable
            contingents={contingents}
            loading={loading}
            onSelectContingent={isAdmin ? handleSelectContingent : undefined}
          />
        )}

        {/* Editorial Visual Highlight Row (Panitia only) */}
        {isAdmin && siteConfig.showHeroVisuals && (
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <img
                  src={safeTrophyImageUrl}
                  alt="Medali emas kejuaraan POPKOTA"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (!e.currentTarget.src.endsWith(TROPHY_EMBLEM_IMG)) {
                      e.currentTarget.src = TROPHY_EMBLEM_IMG;
                    }
                  }}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Penghargaan Resmi
                </div>
                <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                  Otomatisasi Medali &amp; Poin Kontingen
                </h3>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <img
                  src={safeSprintImageUrl}
                  alt="Atlet pelajar cabang atletik bersiap di lintasan lari"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (!e.currentTarget.src.endsWith(SPRINT_PORTRAIT_IMG)) {
                      e.currentTarget.src = SPRINT_PORTRAIT_IMG;
                    }
                  }}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Lintasan &amp; Lapangan
                </div>
                <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                  Rekam Jejak Performa Atlet Pelajar
                </h3>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <img
                  src={safeBadmintonImageUrl}
                  alt="Atlet bulu tangkis pelajar bertanding di GOR"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (!e.currentTarget.src.endsWith(BADMINTON_ACTION_IMG)) {
                      e.currentTarget.src = BADMINTON_ACTION_IMG;
                    }
                  }}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Arena Indoor
                </div>
                <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                  Skor Langsung &amp; Notifikasi Juara
                </h3>
              </div>
            </div>
          </section>
        )}

        {/* Section 2: Real-Time Matches per Sport (Public Read-Only, Panitia Editable) */}
        {(siteConfig.showMatches || !isAdmin) && (
          <LiveMatchesSection
            matches={matches}
            sports={sports}
            isAdmin={isAdmin}
            onApiRequest={apiRequest}
            onOpenNewMatch={() => handleOpenAdmin('match')}
          />
        )}

        {/* Section 3: Athlete Statistics (Panitia Only) */}
        {isAdmin && siteConfig.showAthletes && (
          <AthleteStatsPanel
            athletes={athletes}
            sports={sports}
            selectedContingentFilter={selectedContingentFilter}
            onClearContingentFilter={() => setSelectedContingentFilter('')}
            isAdmin={isAdmin}
            onOpenNewAthlete={() => handleOpenAdmin('athlete')}
          />
        )}

        {/* Section 4: Automatic Winner Notifications (Panitia Only) */}
        {isAdmin && siteConfig.showNotifications && (
          <WinnerNotificationsPanel
            notifications={notifications}
            unreadIds={unreadIds}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled((prev) => !prev)}
            onMarkAllRead={markAllNotificationsRead}
            onPreviewToast={triggerManualToast}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2.5">
            {safeLogoUrl && !logoImgFailed ? (
              <img
                src={safeLogoUrl}
                alt={`Logo ${siteConfig.brandTitle}`}
                referrerPolicy="no-referrer"
                onError={() => setLogoImgFailed(true)}
                className="w-5 h-5 rounded object-contain shrink-0"
              />
            ) : (
              <ShieldCheck className={`w-4 h-4 ${accentTextClass}`} />
            )}
            <span>
              {siteConfig.brandTitle} · {siteConfig.organizerName}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <a href="#klasemen" className="hover:text-slate-900 dark:hover:text-slate-200">
              Klasemen
            </a>
            <a href="#pertandingan" className="hover:text-slate-900 dark:hover:text-slate-200">
              Pertandingan
            </a>
            {isAdmin && (
              <>
                <a href="#atlet" className="hover:text-slate-900 dark:hover:text-slate-200">
                  Atlet
                </a>
                <a href="#notifikasi" className="hover:text-slate-900 dark:hover:text-slate-200">
                  Notifikasi
                </a>
              </>
            )}
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi cepat mobile"
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid items-center ${
          isAdmin ? 'grid-cols-4' : 'grid-cols-2'
        }`}
      >
        <button
          type="button"
          onClick={() => scrollToSection('klasemen')}
          className="flex flex-col items-center justify-center h-full text-slate-600 dark:text-slate-300"
        >
          <Medal className="w-4 h-4" />
          <span className="text-[10px] font-medium mt-0.5">Klasemen</span>
        </button>
        <button
          type="button"
          onClick={() => scrollToSection('pertandingan')}
          className="flex flex-col items-center justify-center h-full text-slate-600 dark:text-slate-300"
        >
          <Radio className="w-4 h-4" />
          <span className="text-[10px] font-medium mt-0.5">Hasil Laga</span>
        </button>
        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => scrollToSection('atlet')}
              className="flex flex-col items-center justify-center h-full text-slate-600 dark:text-slate-300"
            >
              <Users className="w-4 h-4" />
              <span className="text-[10px] font-medium mt-0.5">Atlet</span>
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('notifikasi')}
              className="relative flex flex-col items-center justify-center h-full text-slate-600 dark:text-slate-300"
            >
              <Bell className="w-4 h-4" />
              <span className="text-[10px] font-medium mt-0.5">
                Notif{unreadCount > 0 ? ` (${unreadCount})` : ''}
              </span>
            </button>
          </>
        )}
      </nav>

      {isAdmin && (
        <WinnerToastBanner
          notification={activeToast}
          onDismiss={dismissToast}
          onJumpToNotifications={() => scrollToSection('notifikasi')}
        />
      )}

      <PanitiaAuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        authStatus={authStatus}
        authBusy={authBusy}
        onLoginWithPassword={loginPanitiaWithPassword}
        onClaimAccount={claimPanitiaAccount}
      />

      <AdminControlModal
        open={adminModalOpen}
        initialTab={adminInitialTab}
        onClose={() => setAdminModalOpen(false)}
        siteConfig={siteConfig}
        sports={sports}
        contingents={contingents}
        athletes={athletes}
        matches={matches}
        seeding={seeding}
        onApiRequest={apiRequest}
        onResetData={handleResetData}
        onSignOut={signOutUser}
        userEmail={userEmail}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PopkotaDashboard />
    </ErrorBoundary>
  );
}
