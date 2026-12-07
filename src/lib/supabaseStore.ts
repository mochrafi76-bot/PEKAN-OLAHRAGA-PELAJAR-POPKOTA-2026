import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type {
  Athlete,
  Contingent,
  MatchItem,
  MatchStage,
  MatchStatus,
  MedalType,
  NotificationMedalType,
  SchoolLevel,
  SiteConfig,
  Sport,
  SportCategory,
  WinnerNotification,
  WinnerSide,
} from '../types/popkota.ts';

export interface PopkotaStoreState {
  siteConfig: SiteConfig;
  sports: Sport[];
  contingents: Contingent[];
  athletes: Athlete[];
  matches: MatchItem[];
  notifications: WinnerNotification[];
}

export interface StoredPanitiaCredential {
  email: string;
  salt: string;
  hash: string;
  claimedAt: string;
}

let cachedClient: SupabaseClient | null = null;
let cachedConfigKey = '';

function getSupabaseCredentials(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL?.trim() || '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  if (!url || !key) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return { url: parsed.toString().replace(/\/+$/, ''), key };
  } catch {
    return null;
  }
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseCredentials() !== null;
}

function getSupabaseClient(): SupabaseClient | null {
  const creds = getSupabaseCredentials();
  if (!creds) return null;
  const signature = `${creds.url}:${creds.key.slice(0, 8)}`;
  if (!cachedClient || cachedConfigKey !== signature) {
    cachedClient = createClient(creds.url, creds.key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    cachedConfigKey = signature;
  }
  return cachedClient;
}

function toIsoString(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.trim()) return value;
  return fallback;
}

export async function loadStateFromSupabase(
  fallbackState: PopkotaStoreState,
): Promise<PopkotaStoreState> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase belum dikonfigurasi pada server.');
  }

  try {
    const [
      configRes,
      sportsRes,
      contingentsRes,
      athletesRes,
      matchesRes,
      notificationsRes,
    ] = await Promise.all([
      client.from('popkota_site_config').select('id, config, updated_at').eq('id', 'main'),
      client.from('popkota_sports').select('*').order('name', { ascending: true }),
      client
        .from('popkota_contingents')
        .select('*')
        .order('total_points', { ascending: false }),
      client.from('popkota_athletes').select('*').order('name', { ascending: true }),
      client.from('popkota_matches').select('*').order('updated_at', { ascending: false }),
      client
        .from('popkota_notifications')
        .select('*')
        .order('created_at', { ascending: false }),
    ]);

    const errors = [
      configRes.error,
      sportsRes.error,
      contingentsRes.error,
      athletesRes.error,
      matchesRes.error,
      notificationsRes.error,
    ].filter(Boolean);

    if (errors.length > 0) {
      throw errors[0];
    }

    const configRow = configRes.data?.[0];
    const sportsRows = sportsRes.data || [];
    const contingentsRows = contingentsRes.data || [];
    const athletesRows = athletesRes.data || [];
    const matchesRows = matchesRes.data || [];
    const notifRows = notificationsRes.data || [];

    const hasNeverBeenInitialized =
      !configRow &&
      sportsRows.length === 0 &&
      contingentsRows.length === 0 &&
      athletesRows.length === 0 &&
      matchesRows.length === 0 &&
      notifRows.length === 0;

    if (hasNeverBeenInitialized) {
      await saveStateToSupabase(fallbackState);
      return fallbackState;
    }

    const nowIso = new Date().toISOString();
    const rawConfig =
      configRow && typeof configRow.config === 'object' && configRow.config !== null
        ? (configRow.config as Partial<SiteConfig>)
        : {};

    const siteConfig: SiteConfig = {
      ...fallbackState.siteConfig,
      ...rawConfig,
      updatedAt: toIsoString(configRow?.updated_at, rawConfig.updatedAt || nowIso),
    };

    const sports: Sport[] = sportsRows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      category: row.category as SportCategory,
      venue: String(row.venue),
      unit: String(row.unit || 'Poin'),
      higherIsBetter: Boolean(row.higher_is_better),
      totalEvents: Number(row.total_events) || 0,
      completedEvents: Number(row.completed_events) || 0,
      visibility: 'public',
      updatedAt: toIsoString(row.updated_at, nowIso),
    }));

    const contingents: Contingent[] = contingentsRows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      level: row.level as SchoolLevel,
      district: String(row.district),
      gold: Number(row.gold) || 0,
      silver: Number(row.silver) || 0,
      bronze: Number(row.bronze) || 0,
      totalPoints: Number(row.total_points) || 0,
      athletesCount: Number(row.athletes_count) || 0,
      visibility: 'public',
      updatedAt: toIsoString(row.updated_at, nowIso),
    }));

    const athletes: Athlete[] = athletesRows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      contingentId: String(row.contingent_id),
      contingentName: String(row.contingent_name),
      schoolLevel: row.school_level as SchoolLevel,
      sportId: String(row.sport_id),
      sportName: String(row.sport_name),
      eventNumber: String(row.event_number),
      matchesPlayed: Number(row.matches_played) || 0,
      wins: Number(row.wins) || 0,
      losses: Number(row.losses) || 0,
      bestScore: Number(row.best_score) || 0,
      latestScore: Number(row.latest_score) || 0,
      scoreUnit: String(row.score_unit || 'Poin'),
      goldMedals: Number(row.gold_medals) || 0,
      silverMedals: Number(row.silver_medals) || 0,
      bronzeMedals: Number(row.bronze_medals) || 0,
      performanceLabels: Array.isArray(row.performance_labels)
        ? row.performance_labels.map(String)
        : [],
      performanceScores: Array.isArray(row.performance_scores)
        ? row.performance_scores.map(Number)
        : [],
      visibility: 'public',
      updatedAt: toIsoString(row.updated_at, nowIso),
    }));

    const matches: MatchItem[] = matchesRows.map((row) => ({
      id: String(row.id),
      sportId: String(row.sport_id),
      sportName: String(row.sport_name),
      eventNumber: String(row.event_number),
      stage: row.stage as MatchStage,
      status: row.status as MatchStatus,
      participantAId: String(row.participant_a_id),
      participantAName: String(row.participant_a_name),
      contingentAId: String(row.contingent_a_id || ''),
      contingentAName: String(row.contingent_a_name || ''),
      scoreA: Number(row.score_a) || 0,
      participantBId: String(row.participant_b_id),
      participantBName: String(row.participant_b_name),
      contingentBId: String(row.contingent_b_id || ''),
      contingentBName: String(row.contingent_b_name || ''),
      scoreB: Number(row.score_b) || 0,
      winnerSide: (row.winner_side || 'none') as WinnerSide,
      winnerName: String(row.winner_name || ''),
      winnerContingentId: String(row.winner_contingent_id || ''),
      winnerContingentName: String(row.winner_contingent_name || ''),
      medalAwarded: (row.medal_awarded || 'none') as MedalType,
      venue: String(row.venue),
      matchDate: row.match_date ? String(row.match_date) : undefined,
      startTime: row.start_time ? String(row.start_time) : undefined,
      scheduledTime: String(row.scheduled_time),
      visibility: 'public',
      updatedAt: toIsoString(row.updated_at, nowIso),
    }));

    const notifications: WinnerNotification[] = notifRows.map((row) => ({
      id: String(row.id),
      matchId: String(row.match_id),
      sportId: String(row.sport_id),
      sportName: String(row.sport_name),
      eventNumber: String(row.event_number),
      stage: row.stage as MatchStage,
      winnerName: String(row.winner_name),
      winnerContingentName: String(row.winner_contingent_name),
      runnerUpName: String(row.runner_up_name),
      scoreSummary: String(row.score_summary),
      medalType: row.medal_type as NotificationMedalType,
      message: String(row.message),
      visibility: 'public',
      createdAt: toIsoString(row.created_at, nowIso),
    }));

    return {
      siteConfig,
      sports,
      contingents,
      athletes,
      matches,
      notifications,
    };
  } catch (err) {
    console.error('Supabase load error:', err);
    throw new Error('Gagal memuat data dari Supabase.', { cause: err });
  }
}

async function syncTableRows<Row extends { id: string }>(
  client: SupabaseClient,
  table: string,
  rows: Row[],
): Promise<void> {
  const { data: existingRows, error: listErr } = await client.from(table).select('id');
  if (listErr) throw listErr;

  const keepIds = new Set(rows.map((r) => r.id));
  const staleIds = (existingRows || [])
    .map((r) => String(r.id))
    .filter((id) => !keepIds.has(id));

  if (staleIds.length > 0) {
    const { error: delErr } = await client.from(table).delete().in('id', staleIds);
    if (delErr) throw delErr;
  }

  if (rows.length > 0) {
    const { error: upsertErr } = await client
      .from(table)
      .upsert(rows, { onConflict: 'id' });
    if (upsertErr) throw upsertErr;
  }
}

export async function saveStateToSupabase(state: PopkotaStoreState): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const nowIso = new Date().toISOString();
  try {
    const { error: cfgErr } = await client.from('popkota_site_config').upsert(
      {
        id: 'main',
        config: state.siteConfig,
        updated_at: toIsoString(state.siteConfig.updatedAt, nowIso),
      },
      { onConflict: 'id' },
    );
    if (cfgErr) throw cfgErr;

    await Promise.all([
      syncTableRows(
        client,
        'popkota_sports',
        state.sports.map((s) => ({
          id: s.id,
          name: s.name,
          category: s.category,
          venue: s.venue,
          unit: s.unit,
          higher_is_better: s.higherIsBetter,
          total_events: s.totalEvents,
          completed_events: s.completedEvents,
          visibility: 'public',
          updated_at: toIsoString(s.updatedAt, nowIso),
        })),
      ),
      syncTableRows(
        client,
        'popkota_contingents',
        state.contingents.map((c) => ({
          id: c.id,
          name: c.name,
          level: c.level,
          district: c.district,
          gold: c.gold,
          silver: c.silver,
          bronze: c.bronze,
          total_points: c.totalPoints,
          athletes_count: c.athletesCount,
          visibility: 'public',
          updated_at: toIsoString(c.updatedAt, nowIso),
        })),
      ),
      syncTableRows(
        client,
        'popkota_athletes',
        state.athletes.map((a) => ({
          id: a.id,
          name: a.name,
          contingent_id: a.contingentId,
          contingent_name: a.contingentName,
          school_level: a.schoolLevel,
          sport_id: a.sportId,
          sport_name: a.sportName,
          event_number: a.eventNumber,
          matches_played: a.matchesPlayed,
          wins: a.wins,
          losses: a.losses,
          best_score: a.bestScore,
          latest_score: a.latestScore,
          score_unit: a.scoreUnit,
          gold_medals: a.goldMedals,
          silver_medals: a.silverMedals,
          bronze_medals: a.bronzeMedals,
          performance_labels: a.performanceLabels,
          performance_scores: a.performanceScores,
          visibility: 'public',
          updated_at: toIsoString(a.updatedAt, nowIso),
        })),
      ),
      syncTableRows(
        client,
        'popkota_matches',
        state.matches.map((m) => ({
          id: m.id,
          sport_id: m.sportId,
          sport_name: m.sportName,
          event_number: m.eventNumber,
          stage: m.stage,
          status: m.status,
          participant_a_id: m.participantAId,
          participant_a_name: m.participantAName,
          contingent_a_id: m.contingentAId,
          contingent_a_name: m.contingentAName,
          score_a: m.scoreA,
          participant_b_id: m.participantBId,
          participant_b_name: m.participantBName,
          contingent_b_id: m.contingentBId,
          contingent_b_name: m.contingentBName,
          score_b: m.scoreB,
          winner_side: m.winnerSide,
          winner_name: m.winnerName,
          winner_contingent_id: m.winnerContingentId,
          winner_contingent_name: m.winnerContingentName,
          medal_awarded: m.medalAwarded,
          venue: m.venue,
          match_date: m.matchDate || '',
          start_time: m.startTime || '',
          scheduled_time: m.scheduledTime,
          visibility: 'public',
          updated_at: toIsoString(m.updatedAt, nowIso),
        })),
      ),
      syncTableRows(
        client,
        'popkota_notifications',
        state.notifications.map((n) => ({
          id: n.id,
          match_id: n.matchId,
          sport_id: n.sportId,
          sport_name: n.sportName,
          event_number: n.eventNumber,
          stage: n.stage,
          winner_name: n.winnerName,
          winner_contingent_name: n.winnerContingentName,
          runner_up_name: n.runnerUpName,
          score_summary: n.scoreSummary,
          medal_type: n.medalType,
          message: n.message,
          visibility: 'public',
          created_at: toIsoString(n.createdAt, nowIso),
        })),
      ),
    ]);
  } catch (err) {
    console.error('Supabase save error:', err);
    throw new Error('Gagal menyimpan data ke Supabase.', { cause: err });
  }
}

export async function loadCredentialFromSupabase(): Promise<StoredPanitiaCredential | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('popkota_panitia_auth')
      .select('email, salt, hash, claimed_at')
      .eq('id', 'primary')
      .maybeSingle();

    if (error || !data) return null;
    if (data.email && data.salt && data.hash) {
      return {
        email: String(data.email),
        salt: String(data.salt),
        hash: String(data.hash),
        claimedAt: toIsoString(data.claimed_at, new Date().toISOString()),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveCredentialToSupabase(
  cred: StoredPanitiaCredential,
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    const { error } = await client.from('popkota_panitia_auth').upsert(
      {
        id: 'primary',
        email: cred.email,
        salt: cred.salt,
        hash: cred.hash,
        claimed_at: cred.claimedAt,
      },
      { onConflict: 'id' },
    );
    if (error) throw error;
  } catch (err) {
    console.error('Supabase auth save error:', err);
    throw new Error('Gagal menyimpan kredensial panitia ke Supabase.', { cause: err });
  }
}

export function subscribeSupabaseChanges(onRemoteChange: () => void): () => void {
  const client = getSupabaseClient();
  if (!client) return () => undefined;

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const triggerDebounced = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      onRemoteChange();
    }, 150);
  };

  const tables = [
    'popkota_site_config',
    'popkota_sports',
    'popkota_contingents',
    'popkota_athletes',
    'popkota_matches',
    'popkota_notifications',
  ];

  const channel: RealtimeChannel = client.channel('popkota-realtime-sync');
  tables.forEach((table) => {
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      triggerDebounced,
    );
  });

  channel.subscribe();

  return () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    void client.removeChannel(channel);
  };
}
