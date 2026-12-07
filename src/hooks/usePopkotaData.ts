import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_SITE_CONFIG } from '../lib/initialDataset';
import {
  Athlete,
  Contingent,
  MatchItem,
  ResetMode,
  SiteConfig,
  Sport,
  WinnerNotification,
} from '../types/popkota';

export interface PanitiaAuthStatus {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  hintEmail: string;
}

interface ServerStorePayload {
  siteConfig: SiteConfig;
  sports: Sport[];
  contingents: Contingent[];
  athletes: Athlete[];
  matches: MatchItem[];
  notifications: WinnerNotification[];
}

function playWinnerChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.09);
      gain.gain.setValueAtTime(0.06, ctx.currentTime + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        ctx.currentTime + idx * 0.09 + 0.35,
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.09);
      osc.stop(ctx.currentTime + idx * 0.09 + 0.36);
    });
  } catch {
    // Ignore audio context restriction before user gesture
  }
}

export function usePopkotaData() {
  const [panitiaToken, setPanitiaToken] = useState<string | null>(null);
  const [panitiaEmail, setPanitiaEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authStatus, setAuthStatus] = useState<PanitiaAuthStatus>({
    configured: false,
    mode: 'unclaimed',
    hintEmail: 'mochrafi76@gmail.com',
  });

  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [sports, setSports] = useState<Sport[]>([]);
  const [contingents, setContingents] = useState<Contingent[]>([]);
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [notifications, setNotifications] = useState<WinnerNotification[]>([]);

  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [unreadIds, setUnreadIds] = useState<Set<string>>(new Set());
  const [activeToast, setActiveToast] = useState<WinnerNotification | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const knownNotifIdsRef = useRef<Set<string>>(new Set());
  const hasInitializedRef = useRef(false);
  const lastSliceJsonRef = useRef({
    siteConfig: '',
    sports: '',
    contingents: '',
    athletes: '',
    matches: '',
    notifications: '',
  });

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/panitia/status', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as PanitiaAuthStatus;
        setAuthStatus(data);
      }
    } catch {
      // Ignore transient status fetch failure
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  // Connect to Real-Time SSE Stream + Multi-Device Mobile/Browser Sync Polling & Wake Listeners
  useEffect(() => {
    let active = true;

    const triggerWinnerAlert = (notif: WinnerNotification) => {
      knownNotifIdsRef.current.add(notif.id);
      setUnreadIds((prev) => {
        const next = new Set(prev);
        next.add(notif.id);
        return next;
      });
      setActiveToast(notif);

      if (soundEnabledRef.current) {
        playWinnerChime();
      }
      if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(`Pemenang POPKOTA · ${notif.sportName}`, {
            body: notif.message,
          });
        } catch {
          // Ignore restricted notification API inside iframe
        }
      }
    };

    const applyStore = (
      state: ServerStorePayload,
      newNotif?: WinnerNotification | null,
      isInit = false,
    ) => {
      if (!active) return;

      if (state.siteConfig) {
        const nextJson = JSON.stringify(state.siteConfig);
        if (nextJson !== lastSliceJsonRef.current.siteConfig) {
          lastSliceJsonRef.current.siteConfig = nextJson;
          setSiteConfig(state.siteConfig);
        }
      }
      if (Array.isArray(state.sports)) {
        const nextJson = JSON.stringify(state.sports);
        if (nextJson !== lastSliceJsonRef.current.sports) {
          lastSliceJsonRef.current.sports = nextJson;
          setSports(state.sports);
        }
      }
      if (Array.isArray(state.contingents)) {
        const nextJson = JSON.stringify(state.contingents);
        if (nextJson !== lastSliceJsonRef.current.contingents) {
          lastSliceJsonRef.current.contingents = nextJson;
          setContingents(state.contingents);
        }
      }
      if (Array.isArray(state.athletes)) {
        const nextJson = JSON.stringify(state.athletes);
        if (nextJson !== lastSliceJsonRef.current.athletes) {
          lastSliceJsonRef.current.athletes = nextJson;
          setAthletes(state.athletes);
        }
      }
      if (Array.isArray(state.matches)) {
        const nextJson = JSON.stringify(state.matches);
        if (nextJson !== lastSliceJsonRef.current.matches) {
          lastSliceJsonRef.current.matches = nextJson;
          setMatches(state.matches);
        }
      }
      if (Array.isArray(state.notifications)) {
        if (isInit && !hasInitializedRef.current) {
          state.notifications.forEach((n) => knownNotifIdsRef.current.add(n.id));
          hasInitializedRef.current = true;
        } else {
          const unseenFromSync = state.notifications.find(
            (n) => !knownNotifIdsRef.current.has(n.id),
          );
          state.notifications.forEach((n) => knownNotifIdsRef.current.add(n.id));
          if (!newNotif && unseenFromSync) {
            triggerWinnerAlert(unseenFromSync);
          }
        }
        const nextJson = JSON.stringify(state.notifications);
        if (nextJson !== lastSliceJsonRef.current.notifications) {
          lastSliceJsonRef.current.notifications = nextJson;
          setNotifications(state.notifications);
        }
      }

      if (newNotif && !knownNotifIdsRef.current.has(newNotif.id)) {
        triggerWinnerAlert(newNotif);
      }
      setLoading(false);
    };

    const fetchLatestState = async (isInitial: boolean) => {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as ServerStorePayload;
          applyStore(data, null, isInitial);
        }
      } catch {
        if (isInitial) setLoading(false);
      }
    };

    void fetchLatestState(true);

    const evtSource = new EventSource('/api/stream');
    evtSource.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as {
          type: 'init' | 'sync';
          state: ServerStorePayload;
          newNotification?: WinnerNotification | null;
        };
        applyStore(parsed.state, parsed.newNotification, parsed.type === 'init');
      } catch {
        // Ignore malformed event frame
      }
    };

    evtSource.onerror = () => {
      // EventSource automatically reconnects; polling fallback also keeps mobile devices updated
    };

    const handleWakeSync = () => {
      if (document.visibilityState === 'visible') {
        void fetchLatestState(false);
      }
    };

    window.addEventListener('focus', handleWakeSync);
    window.addEventListener('online', handleWakeSync);
    document.addEventListener('visibilitychange', handleWakeSync);

    const syncInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchLatestState(false);
      }
    }, 5000);

    return () => {
      active = false;
      evtSource.close();
      window.removeEventListener('focus', handleWakeSync);
      window.removeEventListener('online', handleWakeSync);
      document.removeEventListener('visibilitychange', handleWakeSync);
      clearInterval(syncInterval);
    };
  }, []);

  const apiRequest = useCallback(
    async <T = unknown>(
      url: string,
      method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
      body?: unknown,
    ): Promise<T> => {
      if (!panitiaToken) {
        throw new Error('Silakan masuk sebagai Panitia terlebih dahulu.');
      }

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${panitiaToken}`,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          setPanitiaToken(null);
          setPanitiaEmail(null);
          setIsAdmin(false);
        }
        throw new Error(
          (data as { error?: string }).error || 'Permintaan gagal diproses.',
        );
      }
      return data as T;
    },
    [panitiaToken],
  );

  const loginPanitiaWithPassword = useCallback(
    async (email: string, password: string) => {
      setAuthBusy(true);
      try {
        const res = await fetch('/api/panitia/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          token?: string;
          email?: string;
          error?: string;
          needsClaim?: boolean;
        };
        if (!res.ok || !data.token) {
          if (data.needsClaim) {
            await refreshAuthStatus();
          }
          throw new Error(data.error || 'Username atau password salah.');
        }
        setPanitiaToken(data.token);
        setPanitiaEmail(data.email || email);
        setIsAdmin(true);
      } finally {
        setAuthBusy(false);
      }
    },
    [refreshAuthStatus],
  );

  const claimPanitiaAccount = useCallback(
    async (email: string, password: string) => {
      setAuthBusy(true);
      try {
        const res = await fetch('/api/panitia/claim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          token?: string;
          email?: string;
          error?: string;
        };
        if (!res.ok || !data.token) {
          throw new Error(data.error || 'Gagal mengaktivasi akun panitia.');
        }
        setPanitiaToken(data.token);
        setPanitiaEmail(data.email || email);
        setIsAdmin(true);
        await refreshAuthStatus();
      } finally {
        setAuthBusy(false);
      }
    },
    [refreshAuthStatus],
  );

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    try {
      setPanitiaToken(null);
      setPanitiaEmail(null);
      setIsAdmin(false);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleResetData = useCallback(
    async (mode: ResetMode = 'seed') => {
      setSeeding(true);
      try {
        await apiRequest('/api/reset', 'POST', { mode });
      } finally {
        setSeeding(false);
      }
    },
    [apiRequest],
  );

  const sortedStandings = useMemo(() => {
    return [...contingents].sort((a, b) => {
      if (b.gold !== a.gold) return b.gold - a.gold;
      if (b.silver !== a.silver) return b.silver - a.silver;
      if (b.bronze !== a.bronze) return b.bronze - a.bronze;
      return b.totalPoints - a.totalPoints;
    });
  }, [contingents]);

  const sortedMatches = useMemo(() => {
    const order: Record<MatchItem['status'], number> = {
      live: 0,
      scheduled: 1,
      finished: 2,
    };
    return [...matches].sort((a, b) => {
      const statusDiff = order[a.status] - order[b.status];
      if (statusDiff !== 0) return statusDiff;
      const dateA = a.matchDate || '9999-99-99';
      const dateB = b.matchDate || '9999-99-99';
      const dateDiff = dateA.localeCompare(dateB);
      if (dateDiff !== 0) return dateDiff;
      const timeA = a.startTime || '99:99';
      const timeB = b.startTime || '99:99';
      return timeA.localeCompare(timeB);
    });
  }, [matches]);

  const markAllNotificationsRead = useCallback(() => {
    setUnreadIds(new Set());
  }, []);

  const dismissToast = useCallback(() => {
    setActiveToast(null);
  }, []);

  const triggerManualToast = useCallback((notif: WinnerNotification) => {
    setActiveToast(notif);
  }, []);

  return {
    userEmail: panitiaEmail,
    isAdmin,
    authBusy,
    authStatus,
    siteConfig,
    sports,
    contingents: sortedStandings,
    athletes,
    matches: sortedMatches,
    notifications,
    unreadCount: unreadIds.size,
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
  };
}
