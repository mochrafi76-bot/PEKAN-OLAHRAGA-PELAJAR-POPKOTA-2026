-- Skema Database Supabase (PostgreSQL) untuk POPKOTA Live
-- Jalankan skrip ini di Supabase Dashboard -> SQL Editor

CREATE TABLE IF NOT EXISTS public.popkota_site_config (
  id TEXT PRIMARY KEY,
  config JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.popkota_sports (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  venue TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'Poin',
  higher_is_better BOOLEAN NOT NULL DEFAULT TRUE,
  total_events INTEGER NOT NULL DEFAULT 8,
  completed_events INTEGER NOT NULL DEFAULT 0,
  visibility TEXT NOT NULL DEFAULT 'public',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.popkota_contingents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  level TEXT NOT NULL,
  district TEXT NOT NULL,
  gold INTEGER NOT NULL DEFAULT 0,
  silver INTEGER NOT NULL DEFAULT 0,
  bronze INTEGER NOT NULL DEFAULT 0,
  total_points INTEGER NOT NULL DEFAULT 0,
  athletes_count INTEGER NOT NULL DEFAULT 0,
  visibility TEXT NOT NULL DEFAULT 'public',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.popkota_athletes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  contingent_id TEXT NOT NULL,
  contingent_name TEXT NOT NULL,
  school_level TEXT NOT NULL,
  sport_id TEXT NOT NULL,
  sport_name TEXT NOT NULL,
  event_number TEXT NOT NULL,
  matches_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  best_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  latest_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  score_unit TEXT NOT NULL DEFAULT 'Poin',
  gold_medals INTEGER NOT NULL DEFAULT 0,
  silver_medals INTEGER NOT NULL DEFAULT 0,
  bronze_medals INTEGER NOT NULL DEFAULT 0,
  performance_labels JSONB NOT NULL DEFAULT '[]'::jsonb,
  performance_scores JSONB NOT NULL DEFAULT '[]'::jsonb,
  visibility TEXT NOT NULL DEFAULT 'public',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.popkota_matches (
  id TEXT PRIMARY KEY,
  sport_id TEXT NOT NULL,
  sport_name TEXT NOT NULL,
  event_number TEXT NOT NULL,
  stage TEXT NOT NULL,
  status TEXT NOT NULL,
  participant_a_id TEXT NOT NULL,
  participant_a_name TEXT NOT NULL,
  contingent_a_id TEXT NOT NULL DEFAULT '',
  contingent_a_name TEXT NOT NULL DEFAULT '',
  score_a DOUBLE PRECISION NOT NULL DEFAULT 0,
  participant_b_id TEXT NOT NULL,
  participant_b_name TEXT NOT NULL,
  contingent_b_id TEXT NOT NULL DEFAULT '',
  contingent_b_name TEXT NOT NULL DEFAULT '',
  score_b DOUBLE PRECISION NOT NULL DEFAULT 0,
  winner_side TEXT NOT NULL DEFAULT 'none',
  winner_name TEXT NOT NULL DEFAULT '',
  winner_contingent_id TEXT NOT NULL DEFAULT '',
  winner_contingent_name TEXT NOT NULL DEFAULT '',
  medal_awarded TEXT NOT NULL DEFAULT 'none',
  venue TEXT NOT NULL,
  match_date TEXT NOT NULL DEFAULT '',
  start_time TEXT NOT NULL DEFAULT '',
  scheduled_time TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'public',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.popkota_notifications (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  sport_id TEXT NOT NULL,
  sport_name TEXT NOT NULL,
  event_number TEXT NOT NULL,
  stage TEXT NOT NULL,
  winner_name TEXT NOT NULL,
  winner_contingent_name TEXT NOT NULL,
  runner_up_name TEXT NOT NULL,
  score_summary TEXT NOT NULL,
  medal_type TEXT NOT NULL,
  message TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'public',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.popkota_panitia_auth (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Row Level Security: kunci penulisan langsung, hanya izinkan baca data publik
ALTER TABLE public.popkota_site_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.popkota_sports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.popkota_contingents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.popkota_athletes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.popkota_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.popkota_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.popkota_panitia_auth ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'popkota_site_config' AND policyname = 'public_read_site_config') THEN
    CREATE POLICY public_read_site_config ON public.popkota_site_config FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'popkota_sports' AND policyname = 'public_read_sports') THEN
    CREATE POLICY public_read_sports ON public.popkota_sports FOR SELECT USING (visibility = 'public');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'popkota_contingents' AND policyname = 'public_read_contingents') THEN
    CREATE POLICY public_read_contingents ON public.popkota_contingents FOR SELECT USING (visibility = 'public');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'popkota_athletes' AND policyname = 'public_read_athletes') THEN
    CREATE POLICY public_read_athletes ON public.popkota_athletes FOR SELECT USING (visibility = 'public');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'popkota_matches' AND policyname = 'public_read_matches') THEN
    CREATE POLICY public_read_matches ON public.popkota_matches FOR SELECT USING (visibility = 'public');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'popkota_notifications' AND policyname = 'public_read_notifications') THEN
    CREATE POLICY public_read_notifications ON public.popkota_notifications FOR SELECT USING (visibility = 'public');
  END IF;
END $$;

-- Aktifkan Supabase Realtime agar perubahan antar perangkat sinkron otomatis
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'popkota_site_config',
    'popkota_sports',
    'popkota_contingents',
    'popkota_athletes',
    'popkota_matches',
    'popkota_notifications'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;
