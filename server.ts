import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  isSupabaseConfigured,
  loadCredentialFromSupabase,
  loadStateFromSupabase,
  saveCredentialToSupabase,
  saveStateToSupabase,
  subscribeSupabaseChanges,
  type PopkotaStoreState,
  type StoredPanitiaCredential,
} from './src/lib/supabaseStore.ts';
import {
  DEFAULT_SITE_CONFIG,
  INITIAL_ATHLETES,
  INITIAL_CONTINGENTS,
  INITIAL_MATCHES,
  INITIAL_NOTIFICATIONS,
  INITIAL_SPORTS,
} from './src/lib/initialDataset.ts';
import type {
  Athlete,
  Contingent,
  MatchItem,
  MatchStage,
  MedalType,
  NotificationMedalType,
  ResetMode,
  SchoolLevel,
  Sport,
  SportCategory,
  WinnerNotification,
} from './src/types/popkota.ts';

dotenv.config();

const PORT = 3000;
const ROOT_DIR = path.resolve(import.meta.dirname);
const DATA_DIR = path.join(ROOT_DIR, 'data');
const STATE_FILE = path.join(DATA_DIR, 'popkota-state.json');
const AUTH_FILE = path.join(DATA_DIR, 'panitia-auth.json');
const SESSION_SECRET_FILE = path.join(DATA_DIR, '.session-secret');

function loadOrCreateSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (supabaseKey) {
    return crypto
      .createHmac('sha256', 'popkota-session-secret-v1')
      .update(supabaseKey)
      .digest('hex');
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const existing = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = loadOrCreateSessionSecret();

interface SessionPayload {
  email: string;
  role: 'admin';
  exp: number;
}

interface AuthedRequest extends Request {
  panitiaEmail?: string;
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function createInitialStoreState(): PopkotaStoreState {
  const nowIso = new Date().toISOString();
  return {
    siteConfig: { ...DEFAULT_SITE_CONFIG, updatedAt: nowIso },
    sports: INITIAL_SPORTS.map((s) => ({ ...s, updatedAt: nowIso })),
    contingents: INITIAL_CONTINGENTS.map((c) => ({ ...c, updatedAt: nowIso })),
    athletes: INITIAL_ATHLETES.map((a) => ({ ...a, updatedAt: nowIso })),
    matches: INITIAL_MATCHES.map((m) => ({ ...m, updatedAt: nowIso })),
    notifications: INITIAL_NOTIFICATIONS.map((n) => ({ ...n, createdAt: nowIso })),
  };
}

function loadStoreState(): PopkotaStoreState {
  ensureDataDir();
  if (!fs.existsSync(STATE_FILE)) {
    const initial = createInitialStoreState();
    fs.writeFileSync(STATE_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PopkotaStoreState>;
    const fallback = createInitialStoreState();
    return {
      siteConfig: { ...fallback.siteConfig, ...(parsed.siteConfig || {}) },
      sports: Array.isArray(parsed.sports) ? parsed.sports : fallback.sports,
      contingents: Array.isArray(parsed.contingents)
        ? parsed.contingents
        : fallback.contingents,
      athletes: Array.isArray(parsed.athletes) ? parsed.athletes : fallback.athletes,
      matches: Array.isArray(parsed.matches) ? parsed.matches : fallback.matches,
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : fallback.notifications,
    };
  } catch {
    const initial = createInitialStoreState();
    fs.writeFileSync(STATE_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
}

function saveStoreState(state: PopkotaStoreState) {
  ensureDataDir();
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function loadStoredCredential(): StoredPanitiaCredential | null {
  if (!fs.existsSync(AUTH_FILE)) return null;
  try {
    const raw = fs.readFileSync(AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as StoredPanitiaCredential;
    if (parsed && parsed.email && parsed.salt && parsed.hash) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredCredential(cred: StoredPanitiaCredential) {
  ensureDataDir();
  fs.writeFileSync(AUTH_FILE, JSON.stringify(cred, null, 2), 'utf8');
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function timingSafeEqualsText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(email: string): string {
  const payload: SessionPayload = {
    email,
    role: 'admin',
    exp: Date.now() + 12 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!timingSafeEqualsText(sig, expectedSig)) return null;
  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as SessionPayload;
    if (decoded.exp < Date.now() || decoded.role !== 'admin') return null;
    return decoded;
  } catch {
    return null;
  }
}

function computeStateFingerprint(state: PopkotaStoreState): string {
  return crypto.createHash('sha256').update(JSON.stringify(state)).digest('hex');
}

function sanitizeId(raw: string, maxLen = 64): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
  return cleaned || `id_${Date.now()}`;
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

function clampNum(val: unknown, min: number, max: number, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 100) / 100));
}

function clampInteger(val: unknown, min: number, max: number, fallback = 0): number {
  const num = Math.round(Number(val));
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeDateStr(val: unknown, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return fallback;
}

function sanitizeTimeStr(val: unknown, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) return trimmed;
  return fallback;
}

function formatScheduleLabel(
  matchDate?: string,
  startTime?: string,
  fallback = 'Hari Ini',
): string {
  if (matchDate && startTime) {
    try {
      const [y, m, d] = matchDate.split('-').map(Number);
      const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
      const shortDate = new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        timeZone: 'UTC',
      }).format(dt);
      return `${shortDate} · ${startTime} WIB`.slice(0, 40);
    } catch {
      return `${matchDate} · ${startTime}`.slice(0, 40);
    }
  }
  if (startTime) return `${startTime} WIB`;
  if (matchDate) return matchDate;
  return fallback;
}

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const SAFE_LOCAL_ASSET_RE = /^\/src\/assets\/images\/[a-zA-Z0-9_.-]+$/;

function sanitizeImageUrl(val: unknown, fallback: string): string {
  if (val === undefined) return fallback;
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.length > 650_000) return fallback;
  if (SAFE_LOCAL_ASSET_RE.test(trimmed)) return trimmed;
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject invalid URLs and unsafe protocols (javascript:, data:image/svg+xml, etc.)
  }
  return fallback;
}

type AsyncRouteHandler = (
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
) => Promise<void> | void;

function withErrorBoundary(handler: AsyncRouteHandler) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req, res, next)).catch((err) => {
      console.error('Unhandled route error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Terjadi kesalahan saat memproses permintaan.' });
      }
    });
  };
}

async function startServer() {
  let store = loadStoreState();
  let lastFingerprint = computeStateFingerprint(store);
  let lastSupabaseSyncAt = 0;
  let syncInFlight: Promise<boolean> | null = null;
  const sseClients = new Set<Response>();

  const broadcastState = (newNotification?: WinnerNotification) => {
    const payload = JSON.stringify({
      type: 'sync',
      state: store,
      newNotification: newNotification ?? null,
    });
    for (const client of sseClients) {
      try {
        client.write(`data: ${payload}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  };

  const persistState = async (nextStore: PopkotaStoreState) => {
    saveStoreState(nextStore);
    lastFingerprint = computeStateFingerprint(nextStore);
    lastSupabaseSyncAt = Date.now();
    if (isSupabaseConfigured()) {
      await saveStateToSupabase(nextStore);
    }
  };

  const refreshFromSupabase = async (broadcastIfChanged: boolean): Promise<boolean> => {
    if (!isSupabaseConfigured()) return false;
    if (syncInFlight) return syncInFlight;
    syncInFlight = (async () => {
      try {
        const remote = await loadStateFromSupabase(store);
        const nextFp = computeStateFingerprint(remote);
        lastSupabaseSyncAt = Date.now();
        if (nextFp !== lastFingerprint) {
          const knownNotifIds = new Set(store.notifications.map((n) => n.id));
          const freshNotif = remote.notifications.find((n) => !knownNotifIds.has(n.id));
          store = remote;
          lastFingerprint = nextFp;
          saveStoreState(store);
          if (broadcastIfChanged) {
            broadcastState(freshNotif);
          }
          return true;
        }
        return false;
      } catch (err) {
        console.error('Supabase refresh error:', err);
        return false;
      } finally {
        syncInFlight = null;
      }
    })();
    return syncInFlight;
  };

  if (isSupabaseConfigured()) {
    await refreshFromSupabase(false);
  }

  const loadEffectiveCredential = async (): Promise<StoredPanitiaCredential | null> => {
    if (isSupabaseConfigured()) {
      const fromSupabase = await loadCredentialFromSupabase();
      if (fromSupabase) {
        saveStoredCredential(fromSupabase);
        return fromSupabase;
      }
      const local = loadStoredCredential();
      if (local) {
        await saveCredentialToSupabase(local).catch(() => undefined);
        return local;
      }
      return null;
    }
    return loadStoredCredential();
  };

  const saveEffectiveCredential = async (cred: StoredPanitiaCredential) => {
    saveStoredCredential(cred);
    if (isSupabaseConfigured()) {
      await saveCredentialToSupabase(cred);
    }
  };

  const requirePanitiaAuth = (
    req: AuthedRequest,
    res: Response,
    next: NextFunction,
  ) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Akses ditolak. Silakan masuk sebagai Panitia.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const session = verifySessionToken(token);
    if (!session) {
      res.status(401).json({ error: 'Sesi Panitia berakhir atau tidak valid.' });
      return;
    }
    req.panitiaEmail = session.email;
    next();
  };

  const app = express();
  app.use(express.json({ limit: '3mb' }));

  // SSE Real-Time Stream
  app.get('/api/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.write(
      `data: ${JSON.stringify({ type: 'init', state: store, newNotification: null })}\n\n`,
    );
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Public State Read (always checks Supabase when stale so HP & other browsers stay synced)
  app.get(
    '/api/state',
    withErrorBoundary(async (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      if (isSupabaseConfigured() && Date.now() - lastSupabaseSyncAt > 1500) {
        await refreshFromSupabase(false);
      }
      res.json(store);
    }),
  );

  // Panitia Auth Status
  app.get(
    '/api/panitia/status',
    withErrorBoundary(async (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      const envConfigured = Boolean(
        process.env.PANITIA_ADMIN_EMAIL?.trim() &&
          process.env.PANITIA_ADMIN_PASSWORD?.trim(),
      );
      const stored = await loadEffectiveCredential();
      res.json({
        configured: envConfigured || Boolean(stored),
        mode: envConfigured ? 'env' : stored ? 'claimed' : 'unclaimed',
        hintEmail:
          process.env.PANITIA_ADMIN_EMAIL?.trim() ||
          stored?.email ||
          'mochrafi76@gmail.com',
      });
    }),
  );

  // One-Time First-Run Claim (when env password is not configured)
  app.post(
    '/api/panitia/claim',
    withErrorBoundary(async (req: Request, res: Response) => {
      const envPass = process.env.PANITIA_ADMIN_PASSWORD?.trim();
      if (envPass) {
        res.status(409).json({
          error: 'Kredensial panitia sudah dikonfigurasi melalui Secrets server.',
        });
        return;
      }
      if (await loadEffectiveCredential()) {
        res.status(409).json({
          error: 'Akun panitia sudah pernah diaktivasi. Silakan masuk dengan password.',
        });
        return;
      }

      const email = clampStr(req.body?.email, 200).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email || !email.includes('@')) {
        res.status(400).json({ error: 'Format email panitia tidak valid.' });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Password minimal 6 karakter.' });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPassword(password, salt);
      await saveEffectiveCredential({
        email,
        salt,
        hash,
        claimedAt: new Date().toISOString(),
      });

      const token = signSessionToken(email);
      res.json({ token, email });
    }),
  );

  // Panitia Login
  app.post(
    '/api/panitia/login',
    withErrorBoundary(async (req: Request, res: Response) => {
      const email = clampStr(req.body?.email, 200).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        res.status(400).json({ error: 'Email dan password panitia wajib diisi.' });
        return;
      }

      const envEmail = process.env.PANITIA_ADMIN_EMAIL?.trim().toLowerCase();
      const envPass = process.env.PANITIA_ADMIN_PASSWORD?.trim();

      if (envEmail && envPass) {
        const salt = 'env-static-salt';
        const inputHash = hashPassword(password, salt);
        const expectedHash = hashPassword(envPass, salt);
        if (
          timingSafeEqualsText(email, envEmail) &&
          timingSafeEqualsText(inputHash, expectedHash)
        ) {
          const token = signSessionToken(email);
          res.json({ token, email });
          return;
        }
        res.status(401).json({ error: 'Email atau password panitia salah.' });
        return;
      }

      const stored = await loadEffectiveCredential();
      if (!stored) {
        res.status(409).json({
          error: 'Akun panitia belum diaktivasi. Silakan buat/aktivasi password terlebih dahulu.',
          needsClaim: true,
        });
        return;
      }

      const inputHash = hashPassword(password, stored.salt);
      if (
        timingSafeEqualsText(email, stored.email.toLowerCase()) &&
        timingSafeEqualsText(inputHash, stored.hash)
      ) {
        const token = signSessionToken(stored.email);
        res.json({ token, email: stored.email });
        return;
      }

      res.status(401).json({ error: 'Username/email atau password panitia tidak sesuai.' });
    }),
  );

  // Panitia Session Verification
  app.get('/api/panitia/me', requirePanitiaAuth, (req: AuthedRequest, res: Response) => {
    res.json({ email: req.panitiaEmail, role: 'admin' });
  });

  // Edit Tampilan & Informasi Website
  app.put(
    '/api/site-config',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      const body = req.body || {};
      const allowedThemes = new Set(['blue', 'emerald', 'crimson', 'amber']);
      const nextTheme = allowedThemes.has(body.accentTheme)
        ? body.accentTheme
        : store.siteConfig.accentTheme;

      store.siteConfig = {
        brandTitle:
          clampStr(body.brandTitle, 60, store.siteConfig.brandTitle) ||
          store.siteConfig.brandTitle,
        logoUrl: sanitizeImageUrl(body.logoUrl, store.siteConfig.logoUrl),
        heroImageUrl:
          sanitizeImageUrl(body.heroImageUrl, store.siteConfig.heroImageUrl) ||
          DEFAULT_SITE_CONFIG.heroImageUrl,
        trophyImageUrl:
          sanitizeImageUrl(body.trophyImageUrl, store.siteConfig.trophyImageUrl) ||
          DEFAULT_SITE_CONFIG.trophyImageUrl,
        sprintImageUrl:
          sanitizeImageUrl(body.sprintImageUrl, store.siteConfig.sprintImageUrl) ||
          DEFAULT_SITE_CONFIG.sprintImageUrl,
        badmintonImageUrl:
          sanitizeImageUrl(
            body.badmintonImageUrl,
            store.siteConfig.badmintonImageUrl,
          ) || DEFAULT_SITE_CONFIG.badmintonImageUrl,
        eventBadgeText: clampStr(
          body.eventBadgeText,
          120,
          store.siteConfig.eventBadgeText,
        ),
        heroTitle:
          clampStr(body.heroTitle, 140, store.siteConfig.heroTitle) ||
          store.siteConfig.heroTitle,
        heroSubtitle: clampStr(
          body.heroSubtitle,
          360,
          store.siteConfig.heroSubtitle,
        ),
        stadiumCaption: clampStr(
          body.stadiumCaption,
          120,
          store.siteConfig.stadiumCaption,
        ),
        stadiumSubcaption: clampStr(
          body.stadiumSubcaption,
          180,
          store.siteConfig.stadiumSubcaption,
        ),
        accentTheme: nextTheme,
        defaultDarkMode:
          typeof body.defaultDarkMode === 'boolean'
            ? body.defaultDarkMode
            : store.siteConfig.defaultDarkMode,
        announcementTitle: clampStr(
          body.announcementTitle,
          120,
          store.siteConfig.announcementTitle,
        ),
        announcementBody: clampStr(
          body.announcementBody,
          500,
          store.siteConfig.announcementBody,
        ),
        organizerName: clampStr(
          body.organizerName,
          140,
          store.siteConfig.organizerName,
        ),
        eventDates: clampStr(body.eventDates, 80, store.siteConfig.eventDates),
        contactInfo: clampStr(body.contactInfo, 180, store.siteConfig.contactInfo),
        showHeroVisuals:
          typeof body.showHeroVisuals === 'boolean'
            ? body.showHeroVisuals
            : store.siteConfig.showHeroVisuals,
        showStandings:
          typeof body.showStandings === 'boolean'
            ? body.showStandings
            : store.siteConfig.showStandings,
        showMatches:
          typeof body.showMatches === 'boolean'
            ? body.showMatches
            : store.siteConfig.showMatches,
        showAthletes:
          typeof body.showAthletes === 'boolean'
            ? body.showAthletes
            : store.siteConfig.showAthletes,
        showCharts:
          typeof body.showCharts === 'boolean'
            ? body.showCharts
            : store.siteConfig.showCharts,
        showNotifications:
          typeof body.showNotifications === 'boolean'
            ? body.showNotifications
            : store.siteConfig.showNotifications,
        updatedAt: new Date().toISOString(),
      };

      await persistState(store);
      broadcastState();
      res.json({ siteConfig: store.siteConfig });
    }),
  );

  // Reset Data (Seed / Empty / Appearance / All)
  app.post(
    '/api/reset',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      const rawMode = req.body?.mode;
      const validModes = new Set<ResetMode>(['seed', 'empty', 'appearance', 'all']);
      const mode: ResetMode = validModes.has(rawMode) ? rawMode : 'seed';
      const nowIso = new Date().toISOString();

      if (mode === 'empty') {
        store = {
          siteConfig: store.siteConfig,
          sports: [],
          contingents: [],
          athletes: [],
          matches: [],
          notifications: [],
        };
      } else if (mode === 'appearance') {
        store = {
          ...store,
          siteConfig: { ...DEFAULT_SITE_CONFIG, updatedAt: nowIso },
        };
      } else if (mode === 'all') {
        store = createInitialStoreState();
      } else {
        const currentSiteConfig = store.siteConfig;
        const fresh = createInitialStoreState();
        store = {
          ...fresh,
          siteConfig: currentSiteConfig,
        };
      }

      await persistState(store);
      broadcastState();
      res.json({ mode, state: store });
    }),
  );

  // Create Sport
  app.post(
    '/api/sports',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      const body = req.body || {};
      const name = clampStr(body.name, 80);
      const venue = clampStr(body.venue, 120);
      if (!name || !venue) {
        res.status(400).json({ error: 'Nama cabang olahraga dan venue wajib diisi.' });
        return;
      }
      const validCategories = new Set<SportCategory>([
        'Individu',
        'Beregu',
        'Beladiri',
        'Akuatik',
      ]);
      const category: SportCategory = validCategories.has(body.category)
        ? body.category
        : 'Individu';

      const sport: Sport = {
        id: sanitizeId(`cabor_${name}_${Date.now()}`),
        name,
        category,
        venue,
        unit: clampStr(body.unit, 24, 'Poin') || 'Poin',
        higherIsBetter: true,
        totalEvents: clampInteger(body.totalEvents, 1, 200, 8),
        completedEvents: clampInteger(body.completedEvents, 0, 200, 0),
        visibility: 'public',
        updatedAt: new Date().toISOString(),
      };
      store.sports.push(sport);
      await persistState(store);
      broadcastState();
      res.status(201).json(sport);
    }),
  );

  // Update Sport
  app.put(
    '/api/sports/:id',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      const idx = store.sports.findIndex((s) => s.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Cabang olahraga tidak ditemukan.' });
        return;
      }
      const prev = store.sports[idx];
      const body = req.body || {};
      const totalEvents = clampInteger(body.totalEvents, 1, 200, prev.totalEvents);
      const completedEvents = Math.min(
        totalEvents,
        clampInteger(body.completedEvents, 0, 200, prev.completedEvents),
      );
      store.sports[idx] = {
        ...prev,
        name: clampStr(body.name, 80, prev.name) || prev.name,
        venue: clampStr(body.venue, 120, prev.venue) || prev.venue,
        unit: clampStr(body.unit, 24, prev.unit) || prev.unit,
        totalEvents,
        completedEvents,
        updatedAt: new Date().toISOString(),
      };
      await persistState(store);
      broadcastState();
      res.json(store.sports[idx]);
    }),
  );

  // Delete Sport
  app.delete(
    '/api/sports/:id',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      store.sports = store.sports.filter((s) => s.id !== req.params.id);
      await persistState(store);
      broadcastState();
      res.json({ ok: true });
    }),
  );

  // Create Contingent
  app.post(
    '/api/contingents',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      const body = req.body || {};
      const name = clampStr(body.name, 100);
      const district = clampStr(body.district, 80);
      if (!name || !district) {
        res.status(400).json({ error: 'Nama kontingen dan kecamatan wajib diisi.' });
        return;
      }
      const validLevels = new Set<SchoolLevel>(['SD', 'SMP', 'SMA/SMK']);
      const level: SchoolLevel = validLevels.has(body.level) ? body.level : 'SMA/SMK';
      const gold = clampInteger(body.gold, 0, 1000, 0);
      const silver = clampInteger(body.silver, 0, 1000, 0);
      const bronze = clampInteger(body.bronze, 0, 1000, 0);
      const cont: Contingent = {
        id: sanitizeId(`kont_${name}_${Date.now()}`),
        name,
        level,
        district,
        gold,
        silver,
        bronze,
        totalPoints: clampInteger(
          body.totalPoints,
          0,
          100000,
          gold * 5 + silver * 3 + bronze,
        ),
        athletesCount: clampInteger(body.athletesCount, 1, 2000, 15),
        visibility: 'public',
        updatedAt: new Date().toISOString(),
      };
      store.contingents.push(cont);
      await persistState(store);
      broadcastState();
      res.status(201).json(cont);
    }),
  );

  // Update Contingent (Edit Medals, Points, Name, District)
  app.put(
    '/api/contingents/:id',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      const idx = store.contingents.findIndex((c) => c.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Kontingen tidak ditemukan.' });
        return;
      }
      const prev = store.contingents[idx];
      const body = req.body || {};
      const validLevels = new Set<SchoolLevel>(['SD', 'SMP', 'SMA/SMK']);
      const gold = clampInteger(body.gold, 0, 1000, prev.gold);
      const silver = clampInteger(body.silver, 0, 1000, prev.silver);
      const bronze = clampInteger(body.bronze, 0, 1000, prev.bronze);

      store.contingents[idx] = {
        ...prev,
        name: clampStr(body.name, 100, prev.name) || prev.name,
        level: validLevels.has(body.level) ? body.level : prev.level,
        district: clampStr(body.district, 80, prev.district) || prev.district,
        gold,
        silver,
        bronze,
        totalPoints: clampInteger(
          body.totalPoints,
          0,
          100000,
          gold * 5 + silver * 3 + bronze,
        ),
        athletesCount: clampInteger(body.athletesCount, 0, 2000, prev.athletesCount),
        updatedAt: new Date().toISOString(),
      };
      await persistState(store);
      broadcastState();
      res.json(store.contingents[idx]);
    }),
  );

  app.delete(
    '/api/contingents/:id',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      store.contingents = store.contingents.filter((c) => c.id !== req.params.id);
      await persistState(store);
      broadcastState();
      res.json({ ok: true });
    }),
  );

  // Create Athlete
  app.post(
    '/api/athletes',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      const body = req.body || {};
      const name = clampStr(body.name, 100);
      const eventNumber = clampStr(body.eventNumber, 100);
      const cont = store.contingents.find((c) => c.id === body.contingentId);
      const sport = store.sports.find((s) => s.id === body.sportId);
      if (!name || !eventNumber || !cont || !sport) {
        res.status(400).json({ error: 'Lengkapi nama atlet, nomor lomba, kontingen, dan cabor.' });
        return;
      }
      const initialScore = clampNum(body.initialScore, 0, 100000, 80);
      const athlete: Athlete = {
        id: sanitizeId(`atl_${name}_${Date.now()}`),
        name,
        contingentId: cont.id,
        contingentName: cont.name,
        schoolLevel: cont.level,
        sportId: sport.id,
        sportName: sport.name,
        eventNumber,
        matchesPlayed: 1,
        wins: 0,
        losses: 0,
        bestScore: initialScore,
        latestScore: initialScore,
        scoreUnit: sport.unit,
        goldMedals: 0,
        silverMedals: 0,
        bronzeMedals: 0,
        performanceLabels: ['Kualifikasi'],
        performanceScores: [initialScore],
        visibility: 'public',
        updatedAt: new Date().toISOString(),
      };
      store.athletes.push(athlete);
      await persistState(store);
      broadcastState();
      res.status(201).json(athlete);
    }),
  );

  // Update Athlete Stats & Performance
  app.put(
    '/api/athletes/:id',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      const idx = store.athletes.findIndex((a) => a.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Atlet tidak ditemukan.' });
        return;
      }
      const prev = store.athletes[idx];
      const body = req.body || {};
      const nextLatest = clampNum(body.latestScore, 0, 100000, prev.latestScore);
      const nextBest = clampNum(
        body.bestScore,
        0,
        100000,
        Math.max(prev.bestScore, nextLatest),
      );
      let labels = prev.performanceLabels;
      let scores = prev.performanceScores;
      if (
        typeof body.newStageLabel === 'string' &&
        body.newStageLabel.trim() &&
        body.newStageScore !== undefined
      ) {
        labels = [...prev.performanceLabels, clampStr(body.newStageLabel, 40)].slice(-12);
        scores = [
          ...prev.performanceScores,
          clampNum(body.newStageScore, 0, 100000, nextLatest),
        ].slice(-12);
      }

      store.athletes[idx] = {
        ...prev,
        name: clampStr(body.name, 100, prev.name) || prev.name,
        eventNumber: clampStr(body.eventNumber, 100, prev.eventNumber) || prev.eventNumber,
        matchesPlayed: clampInteger(body.matchesPlayed, 0, 500, prev.matchesPlayed),
        wins: clampInteger(body.wins, 0, 500, prev.wins),
        losses: clampInteger(body.losses, 0, 500, prev.losses),
        bestScore: nextBest,
        latestScore: nextLatest,
        goldMedals: clampInteger(body.goldMedals, 0, 50, prev.goldMedals),
        silverMedals: clampInteger(body.silverMedals, 0, 50, prev.silverMedals),
        bronzeMedals: clampInteger(body.bronzeMedals, 0, 50, prev.bronzeMedals),
        performanceLabels: labels,
        performanceScores: scores,
        updatedAt: new Date().toISOString(),
      };
      await persistState(store);
      broadcastState();
      res.json(store.athletes[idx]);
    }),
  );

  app.delete(
    '/api/athletes/:id',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      store.athletes = store.athletes.filter((a) => a.id !== req.params.id);
      await persistState(store);
      broadcastState();
      res.json({ ok: true });
    }),
  );

  // Create Match / Daily Schedule
  app.post(
    '/api/matches',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      const body = req.body || {};
    const sport = store.sports.find((s) => s.id === body.sportId);
    if (!sport) {
      res.status(400).json({ error: 'Cabang olahraga wajib dipilih.' });
      return;
    }

    const pA = store.athletes.find((a) => a.id === body.participantAId);
    const pB = store.athletes.find((a) => a.id === body.participantBId);

    const participantAName = pA ? pA.name : clampStr(body.participantAName, 100);
    const participantBName = pB ? pB.name : clampStr(body.participantBName, 100);
    if (!participantAName || !participantBName) {
      res.status(400).json({ error: 'Nama kedua peserta / tim wajib diisi.' });
      return;
    }

    const contingentAId = pA
      ? pA.contingentId
      : clampStr(body.contingentAId, 64, '') || '';
    const contingentAName = pA
      ? pA.contingentName
      : clampStr(body.contingentAName, 100, 'Kontingen Sekolah') || 'Kontingen Sekolah';

    const contingentBId = pB
      ? pB.contingentId
      : clampStr(body.contingentBId, 64, '') || '';
    const contingentBName = pB
      ? pB.contingentName
      : clampStr(body.contingentBName, 100, 'Kontingen Sekolah') || 'Kontingen Sekolah';

    const validStages = new Set<MatchStage>([
      'Penyisihan',
      'Perempat Final',
      'Semifinal',
      'Final',
    ]);
    const stage: MatchStage = validStages.has(body.stage) ? body.stage : 'Penyisihan';
    const validStatuses = new Set(['scheduled', 'live', 'finished'] as const);
    const status = validStatuses.has(body.status) ? body.status : 'scheduled';

    const todayStr = new Date().toISOString().slice(0, 10);
    const matchDate = sanitizeDateStr(body.matchDate, todayStr);
    const startTime = sanitizeTimeStr(body.startTime, '08:00');
    const venue = clampStr(body.venue, 120, sport.venue) || sport.venue;
    const computedSchedule = formatScheduleLabel(matchDate, startTime);
    const scheduledTime = clampStr(body.scheduledTime, 40) || computedSchedule;

    const match: MatchItem = {
      id: sanitizeId(`match_${sport.id}_${Date.now()}`),
      sportId: sport.id,
      sportName: sport.name,
      eventNumber:
        clampStr(body.eventNumber, 100, pA?.eventNumber || sport.name) || sport.name,
      stage,
      status,
      participantAId: pA ? pA.id : sanitizeId(`peserta_a_${participantAName}_${Date.now()}`),
      participantAName,
      contingentAId,
      contingentAName,
      scoreA: clampNum(body.scoreA, 0, 100000, 0),
      participantBId: pB ? pB.id : sanitizeId(`peserta_b_${participantBName}_${Date.now()}`),
      participantBName,
      contingentBId,
      contingentBName,
      scoreB: clampNum(body.scoreB, 0, 100000, 0),
      winnerSide: 'none',
      winnerName: '',
      winnerContingentId: '',
      winnerContingentName: '',
      medalAwarded: 'none',
      venue,
      matchDate,
      startTime,
      scheduledTime,
      visibility: 'public',
      updatedAt: new Date().toISOString(),
    };
    store.matches.unshift(match);
    await persistState(store);
    broadcastState();
    res.status(201).json(match);
  }),
  );

  // Update Live Match Score / Daily Schedule Details
  app.patch(
    '/api/matches/:id',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      const idx = store.matches.findIndex((m) => m.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Pertandingan tidak ditemukan.' });
        return;
      }
      const prev = store.matches[idx];
      const body = req.body || {};
      const validStatuses = new Set(['scheduled', 'live', 'finished'] as const);
      const validStages = new Set<MatchStage>([
        'Penyisihan',
        'Perempat Final',
        'Semifinal',
        'Final',
      ]);

      const nextStatus = validStatuses.has(body.status) ? body.status : prev.status;
      const nextDate =
        body.matchDate !== undefined
          ? sanitizeDateStr(body.matchDate, prev.matchDate || '')
          : prev.matchDate;
      const nextTime =
        body.startTime !== undefined
          ? sanitizeTimeStr(body.startTime, prev.startTime || '')
          : prev.startTime;

      const explicitSchedule =
        typeof body.scheduledTime === 'string' && body.scheduledTime.trim()
          ? clampStr(body.scheduledTime, 40)
          : '';
      const recomputedSchedule =
        body.matchDate !== undefined || body.startTime !== undefined
          ? formatScheduleLabel(nextDate, nextTime, prev.scheduledTime)
          : prev.scheduledTime;

      const sportOverride =
        typeof body.sportId === 'string'
          ? store.sports.find((s) => s.id === body.sportId)
          : undefined;

      store.matches[idx] = {
        ...prev,
        sportId: sportOverride ? sportOverride.id : prev.sportId,
        sportName: sportOverride ? sportOverride.name : prev.sportName,
        eventNumber:
          clampStr(body.eventNumber, 100, prev.eventNumber) || prev.eventNumber,
        stage: validStages.has(body.stage) ? body.stage : prev.stage,
        scoreA: clampNum(body.scoreA, 0, 100000, prev.scoreA),
        scoreB: clampNum(body.scoreB, 0, 100000, prev.scoreB),
        status: nextStatus,
        ...(nextStatus !== 'finished'
          ? {
              winnerSide: 'none' as const,
              winnerName: '',
              winnerContingentId: '',
              winnerContingentName: '',
              medalAwarded: 'none' as const,
            }
          : {}),
        venue: clampStr(body.venue, 120, prev.venue) || prev.venue,
        matchDate: nextDate,
        startTime: nextTime,
        scheduledTime: explicitSchedule || recomputedSchedule,
        updatedAt: new Date().toISOString(),
      };
      await persistState(store);
      broadcastState();
      res.json(store.matches[idx]);
    }),
  );

  // Finalize Match & Trigger Automatic Winner Notification
  app.post(
    '/api/matches/:id/finalize',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      const idx = store.matches.findIndex((m) => m.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Pertandingan tidak ditemukan.' });
        return;
      }
      const match = store.matches[idx];
      const body = req.body || {};
      const scoreA = clampNum(body.scoreA, 0, 100000, match.scoreA);
      const scoreB = clampNum(body.scoreB, 0, 100000, match.scoreB);
      const winnerSide: 'A' | 'B' = body.winnerSide === 'B' ? 'B' : 'A';
      const validMedals = new Set<MedalType>(['gold', 'silver', 'bronze', 'none']);
      const medalAwarded: MedalType = validMedals.has(body.medalAwarded)
        ? body.medalAwarded
        : 'gold';

      const isA = winnerSide === 'A';
      const winnerName = isA ? match.participantAName : match.participantBName;
      const runnerUpName = isA ? match.participantBName : match.participantAName;
      const winnerId = isA ? match.participantAId : match.participantBId;
      const loserId = isA ? match.participantBId : match.participantAId;
      const winnerContingentId = isA ? match.contingentAId : match.contingentBId;
      const loserContingentId = isA ? match.contingentBId : match.contingentAId;
      const winnerContingentName = isA ? match.contingentAName : match.contingentBName;
      const winnerScore = isA ? scoreA : scoreB;
      const loserScore = isA ? scoreB : scoreA;

      const wasFinished = match.status === 'finished';
      const nowIso = new Date().toISOString();

      store.matches[idx] = {
        ...match,
        scoreA,
        scoreB,
        status: 'finished',
        winnerSide,
        winnerName,
        winnerContingentId,
        winnerContingentName,
        medalAwarded,
        updatedAt: nowIso,
      };

      if (!wasFinished && medalAwarded !== 'none') {
        const winContIdx = store.contingents.findIndex(
          (c) => c.id === winnerContingentId,
        );
        if (winContIdx !== -1) {
          const c = store.contingents[winContIdx];
          const goldAdd = medalAwarded === 'gold' ? 1 : 0;
          const silverAdd = medalAwarded === 'silver' ? 1 : 0;
          const bronzeAdd = medalAwarded === 'bronze' ? 1 : 0;
          store.contingents[winContIdx] = {
            ...c,
            gold: c.gold + goldAdd,
            silver: c.silver + silverAdd,
            bronze: c.bronze + bronzeAdd,
            totalPoints: c.totalPoints + goldAdd * 5 + silverAdd * 3 + bronzeAdd,
            updatedAt: nowIso,
          };
        }
        if (medalAwarded === 'gold' && loserContingentId !== winnerContingentId) {
          const loseContIdx = store.contingents.findIndex(
            (c) => c.id === loserContingentId,
          );
          if (loseContIdx !== -1) {
            const c = store.contingents[loseContIdx];
            store.contingents[loseContIdx] = {
              ...c,
              silver: c.silver + 1,
              totalPoints: c.totalPoints + 3,
              updatedAt: nowIso,
            };
          }
        }
      }

      if (!wasFinished) {
        const winAtlIdx = store.athletes.findIndex((a) => a.id === winnerId);
        if (winAtlIdx !== -1) {
          const a = store.athletes[winAtlIdx];
          store.athletes[winAtlIdx] = {
            ...a,
            matchesPlayed: a.matchesPlayed + 1,
            wins: a.wins + 1,
            bestScore: Math.max(a.bestScore, winnerScore),
            latestScore: winnerScore,
            goldMedals: a.goldMedals + (medalAwarded === 'gold' ? 1 : 0),
            silverMedals: a.silverMedals + (medalAwarded === 'silver' ? 1 : 0),
            bronzeMedals: a.bronzeMedals + (medalAwarded === 'bronze' ? 1 : 0),
            performanceLabels: [...a.performanceLabels, match.stage].slice(-12),
            performanceScores: [...a.performanceScores, winnerScore].slice(-12),
            updatedAt: nowIso,
          };
        }

        const loseAtlIdx = store.athletes.findIndex((a) => a.id === loserId);
        if (loseAtlIdx !== -1) {
          const a = store.athletes[loseAtlIdx];
          store.athletes[loseAtlIdx] = {
            ...a,
            matchesPlayed: a.matchesPlayed + 1,
            losses: a.losses + 1,
            bestScore: Math.max(a.bestScore, loserScore),
            latestScore: loserScore,
            silverMedals: a.silverMedals + (medalAwarded === 'gold' ? 1 : 0),
            performanceLabels: [...a.performanceLabels, match.stage].slice(-12),
            performanceScores: [...a.performanceScores, loserScore].slice(-12),
            updatedAt: nowIso,
          };
        }

        const sportIdx = store.sports.findIndex((s) => s.id === match.sportId);
        if (sportIdx !== -1 && match.stage === 'Final') {
          const sp = store.sports[sportIdx];
          store.sports[sportIdx] = {
            ...sp,
            completedEvents: Math.min(sp.totalEvents, sp.completedEvents + 1),
            updatedAt: nowIso,
          };
        }
      }

      const sportObj = store.sports.find((s) => s.id === match.sportId);
      const sportUnit = sportObj?.unit || 'Poin';
      const medalType: NotificationMedalType =
        medalAwarded === 'none' ? 'match_win' : medalAwarded;
      const medalLabels: Record<NotificationMedalType, string> = {
        gold: 'Medali Emas',
        silver: 'Medali Perak',
        bronze: 'Medali Perunggu',
        match_win: `Kemenangan ${match.stage}`,
      };
      const scoreSummary = `${scoreA} - ${scoreB} ${sportUnit}`;
      const newNotif: WinnerNotification = {
        id: sanitizeId(`notif_${match.id}_${Date.now()}`),
        matchId: match.id,
        sportId: match.sportId,
        sportName: match.sportName,
        eventNumber: match.eventNumber,
        stage: match.stage,
        winnerName,
        winnerContingentName,
        runnerUpName,
        scoreSummary,
        medalType,
        message: `${winnerName} (${winnerContingentName}) meraih ${medalLabels[medalType]} pada ${match.sportName} · ${match.eventNumber} (${scoreSummary}).`,
        visibility: 'public',
        createdAt: nowIso,
      };
      store.notifications.unshift(newNotif);

      await persistState(store);
      broadcastState(newNotif);
      res.json({ match: store.matches[idx], notification: newNotif });
    }),
  );

  app.delete(
    '/api/matches/:id',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      store.matches = store.matches.filter((m) => m.id !== req.params.id);
      await persistState(store);
      broadcastState();
      res.json({ ok: true });
    }),
  );

  // Delete Notification
  app.delete(
    '/api/notifications/:id',
    requirePanitiaAuth,
    withErrorBoundary(async (req: AuthedRequest, res: Response) => {
      store.notifications = store.notifications.filter((n) => n.id !== req.params.id);
      await persistState(store);
      broadcastState();
      res.json({ ok: true });
    }),
  );

  const unsubscribeRealtime = isSupabaseConfigured()
    ? subscribeSupabaseChanges(() => {
        void refreshFromSupabase(true);
      })
    : () => undefined;

  const crossInstanceSyncTimer = isSupabaseConfigured()
    ? setInterval(() => {
        if (sseClients.size > 0 && Date.now() - lastSupabaseSyncAt > 2500) {
          void refreshFromSupabase(true);
        }
      }, 3000)
    : null;

  process.on('SIGTERM', () => {
    unsubscribeRealtime();
    if (crossInstanceSyncTimer) clearInterval(crossInstanceSyncTimer);
  });

  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : undefined,
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.get('/@vite/client', async (req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) {
            next();
            return;
          }
          const patchedCode = result.code.replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket connection skipped when DISABLE_HMR=true */',
          );
          res.status(200).type('application/javascript').send(patchedCode);
        } catch {
          next();
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`POPKOTA Live server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
