-- Dream Nexus Rally: complete database setup.
-- Paste ALL of this into Supabase → SQL Editor → New query → Run.
-- Safe to run again (it won't duplicate anything).

-- ===== 1. Leaderboard =====
CREATE TABLE IF NOT EXISTS leaderboard (
  id SERIAL PRIMARY KEY,
  player_name TEXT NOT NULL UNIQUE,
  score INTEGER NOT NULL DEFAULT 0,
  distance INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE leaderboard ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view leaderboard" ON leaderboard;
CREATE POLICY "Anyone can view leaderboard"
  ON leaderboard
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Anyone can insert scores" ON leaderboard;
CREATE POLICY "Anyone can insert scores"
  ON leaderboard
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update their own score" ON leaderboard;
CREATE POLICY "Anyone can update their own score"
  ON leaderboard
  FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);;

-- ===== 2. Achievements + player stats =====
CREATE TABLE IF NOT EXISTS achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL,
  icon text NOT NULL,
  requirement_type text NOT NULL,
  requirement_value integer NOT NULL,
  points integer DEFAULT 10,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS player_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_name text NOT NULL,
  achievement_id uuid REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at timestamptz DEFAULT now(),
  progress integer DEFAULT 0,
  UNIQUE(player_name, achievement_id)
);

CREATE TABLE IF NOT EXISTS player_stats (
  player_name text PRIMARY KEY,
  total_distance integer DEFAULT 0,
  max_speed integer DEFAULT 0,
  total_collectibles integer DEFAULT 0,
  total_games integer DEFAULT 0,
  total_crashes integer DEFAULT 0,
  playtime_seconds integer DEFAULT 0,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_stats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read achievements" ON achievements;
CREATE POLICY "Anyone can read achievements"
  ON achievements FOR SELECT
  TO public
  USING (true);

DROP POLICY IF EXISTS "Anyone can read player achievements" ON player_achievements;
CREATE POLICY "Anyone can read player achievements"
  ON player_achievements FOR SELECT
  TO public
  USING (true);

DROP POLICY IF EXISTS "Anyone can insert their achievements" ON player_achievements;
CREATE POLICY "Anyone can insert their achievements"
  ON player_achievements FOR INSERT
  TO public
  WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update their achievements" ON player_achievements;
CREATE POLICY "Anyone can update their achievements"
  ON player_achievements FOR UPDATE
  TO public
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can read player stats" ON player_stats;
CREATE POLICY "Anyone can read player stats"
  ON player_stats FOR SELECT
  TO public
  USING (true);

DROP POLICY IF EXISTS "Anyone can insert their stats" ON player_stats;
CREATE POLICY "Anyone can insert their stats"
  ON player_stats FOR INSERT
  TO public
  WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update their stats" ON player_stats;
CREATE POLICY "Anyone can update their stats"
  ON player_stats FOR UPDATE
  TO public
  USING (true)
  WITH CHECK (true);

INSERT INTO achievements (name, description, icon, requirement_type, requirement_value, points)
SELECT * FROM (VALUES
  ('Speed Demon', 'Reach 180 km/h', '⚡', 'max_speed', 180, 15),
  ('Marathon Runner', 'Travel 5000 meters in one run', '🏃', 'distance', 5000, 20),
  ('Collector', 'Collect 20 arequipe jars in one run', '🍯', 'collectibles', 20, 15),
  ('Survivor', 'Travel 2000 meters without crashing', '🛡️', 'distance_no_crash', 2000, 25),
  ('Nitro Master', 'Use nitro boost 10 times in one run', '🔥', 'nitro_uses', 10, 10),
  ('First Steps', 'Complete your first game', '👣', 'games_played', 1, 5),
  ('Dedicated Racer', 'Play 10 games', '🎮', 'games_played', 10, 15),
  ('Long Hauler', 'Travel 10000 meters in one run', '🌟', 'distance', 10000, 30),
  ('Jar Collector', 'Collect 100 arequipe jars total', '🏆', 'total_collectibles', 100, 25),
  ('Veteran Driver', 'Play for 30 minutes total', '⏱️', 'playtime', 1800, 20)
) AS v(name, description, icon, requirement_type, requirement_value, points)
WHERE NOT EXISTS (SELECT 1 FROM achievements a WHERE a.name = v.name);

-- ===== 3. Security: only safe functions can write scores/stats =====
-- ---------- leaderboard ----------
DROP POLICY IF EXISTS "Anyone can insert scores" ON leaderboard;
DROP POLICY IF EXISTS "Anyone can update their own score" ON leaderboard;

CREATE OR REPLACE FUNCTION submit_score(p_name text, p_score integer, p_distance integer)
RETURNS leaderboard
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_name text := left(btrim(p_name), 20);
  result leaderboard;
BEGIN
  IF clean_name IS NULL OR length(clean_name) = 0 THEN
    RAISE EXCEPTION 'name required';
  END IF;
  IF p_score < 0 OR p_score > 5000000 OR p_distance < 0 OR p_distance > 1000000 THEN
    RAISE EXCEPTION 'invalid score';
  END IF;

  INSERT INTO leaderboard (player_name, score, distance)
  VALUES (clean_name, p_score, p_distance)
  ON CONFLICT (player_name) DO UPDATE
    SET score = GREATEST(leaderboard.score, EXCLUDED.score),
        distance = CASE WHEN EXCLUDED.score > leaderboard.score THEN EXCLUDED.distance ELSE leaderboard.distance END,
        created_at = CASE WHEN EXCLUDED.score > leaderboard.score THEN now() ELSE leaderboard.created_at END
  RETURNING * INTO result;

  RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION submit_score(text, integer, integer) TO anon, authenticated;

-- ---------- player stats ----------
DROP POLICY IF EXISTS "Anyone can insert their stats" ON player_stats;
DROP POLICY IF EXISTS "Anyone can update their stats" ON player_stats;

CREATE OR REPLACE FUNCTION record_run(
  p_name text,
  p_distance integer,
  p_max_speed integer,
  p_collectibles integer,
  p_playtime integer
)
RETURNS player_stats
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_name text := left(btrim(p_name), 20);
  result player_stats;
BEGIN
  IF clean_name IS NULL OR length(clean_name) = 0 THEN
    RAISE EXCEPTION 'name required';
  END IF;

  INSERT INTO player_stats (player_name, total_distance, max_speed, total_collectibles, total_games, total_crashes, playtime_seconds)
  VALUES (
    clean_name,
    LEAST(GREATEST(p_distance, 0), 1000000),
    LEAST(GREATEST(p_max_speed, 0), 400),
    LEAST(GREATEST(p_collectibles, 0), 10000),
    1,
    1,
    LEAST(GREATEST(p_playtime, 0), 36000)
  )
  ON CONFLICT (player_name) DO UPDATE SET
    total_distance = player_stats.total_distance + EXCLUDED.total_distance,
    max_speed = GREATEST(player_stats.max_speed, EXCLUDED.max_speed),
    total_collectibles = player_stats.total_collectibles + EXCLUDED.total_collectibles,
    total_games = player_stats.total_games + 1,
    total_crashes = player_stats.total_crashes + 1,
    playtime_seconds = player_stats.playtime_seconds + EXCLUDED.playtime_seconds,
    updated_at = now()
  RETURNING * INTO result;

  RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION record_run(text, integer, integer, integer, integer) TO anon, authenticated;

-- ---------- achievements ----------
DROP POLICY IF EXISTS "Anyone can update their achievements" ON player_achievements;

-- ===== 4. Ciudad Perdida achievement =====
INSERT INTO achievements (name, description, icon, requirement_type, requirement_value, points)
SELECT 'Lost City Explorer', 'Reach Ciudad Perdida in one run (2400 m)', '🗿', 'distance', 2400, 25
WHERE NOT EXISTS (SELECT 1 FROM achievements WHERE name = 'Lost City Explorer');

-- ===== 5. Achievements for circuits, tunjos and exploring =====
INSERT INTO achievements (name, description, icon, requirement_type, requirement_value, points)
SELECT * FROM (VALUES
  ('El Dorado', 'Find a golden Tunjo', '🗿', 'tunjos', 1, 20),
  ('Campeón', 'Win a circuit race', '🏆', 'circuit_wins', 1, 25),
  ('Explorador de Colombia', 'Visit all 7 regions of Colombia', '🇨🇴', 'regions', 7, 40)
) AS v(name, description, icon, requirement_type, requirement_value, points)
WHERE NOT EXISTS (SELECT 1 FROM achievements a WHERE a.name = v.name);

-- ===== 6. Player profiles =====
-- Player profiles: progress saved online under a secret player code. Safe to run again.
-- Nobody can read or list this table; the three functions below are the only way in, and each needs
-- the code. Only a hash of the code is stored.
CREATE TABLE IF NOT EXISTS profiles (
  code_hash text PRIMARY KEY,
  rev integer NOT NULL DEFAULT 1,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON profiles FROM anon, authenticated;

-- Saves when p_rev is the version you last saw (0 = new profile) and returns {rev}.
-- Another device saved in between: returns {rev, data} and changes nothing. Deleted: returns null.
CREATE OR REPLACE FUNCTION save_profile(p_code text, p_rev integer, p_data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  h text := encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  new_rev integer;
BEGIN
  IF p_code IS NULL OR p_code !~ '^[A-HJ-NP-Z2-9]{12}$' THEN
    RAISE EXCEPTION 'invalid code';
  END IF;
  IF p_data IS NULL OR jsonb_typeof(p_data) <> 'object' OR octet_length(p_data::text) > 20000 THEN
    RAISE EXCEPTION 'invalid profile';
  END IF;

  IF p_rev = 0 THEN
    INSERT INTO profiles (code_hash, data) VALUES (h, p_data)
    ON CONFLICT (code_hash) DO NOTHING
    RETURNING rev INTO new_rev;
  ELSE
    UPDATE profiles SET data = p_data, rev = rev + 1, updated_at = now()
    WHERE code_hash = h AND rev = p_rev
    RETURNING rev INTO new_rev;
  END IF;

  IF new_rev IS NOT NULL THEN
    RETURN jsonb_build_object('rev', new_rev);
  END IF;
  RETURN (SELECT jsonb_build_object('rev', rev, 'data', data) FROM profiles WHERE code_hash = h);
END;
$$;

CREATE OR REPLACE FUNCTION load_profile(p_code text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('rev', rev, 'data', data) FROM profiles
  WHERE code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
$$;

CREATE OR REPLACE FUNCTION delete_profile(p_code text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM profiles WHERE code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
$$;

GRANT EXECUTE ON FUNCTION save_profile(text, integer, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION load_profile(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION delete_profile(text) TO anon, authenticated;

-- Reports about other players. Safe to run again.
-- Nobody can read this table from the game; report_player is the only way in. It never stores who reported.
CREATE TABLE IF NOT EXISTS reports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_name text NOT NULL,
  phrase text NOT NULL,
  reason text NOT NULL,
  place text NOT NULL,
  times integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player_name, phrase, reason, place)
);

ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON reports FROM anon, authenticated;

-- The same report again only raises "times". At most 500 new ones a day, so nobody can fill the database.
CREATE OR REPLACE FUNCTION report_player(p_name text, p_phrase text, p_reason text, p_place text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  who text := left(btrim(coalesce(p_name, '')), 40);
  said text := left(btrim(coalesce(p_phrase, '')), 80);
BEGIN
  IF p_reason IS NULL OR p_reason NOT IN ('words', 'cheat', 'other') OR p_place IS NULL OR p_place NOT IN ('room', 'board') THEN
    RAISE EXCEPTION 'invalid report';
  END IF;
  UPDATE reports SET times = times + 1, last_at = now()
  WHERE player_name = who AND phrase = said AND reason = p_reason AND place = p_place;
  IF FOUND THEN RETURN; END IF;
  IF (SELECT count(*) FROM reports WHERE created_at > now() - interval '1 day') >= 500 THEN
    RAISE EXCEPTION 'too many reports';
  END IF;
  INSERT INTO reports (player_name, phrase, reason, place) VALUES (who, said, p_reason, p_place)
  ON CONFLICT (player_name, phrase, reason, place) DO UPDATE SET times = reports.times + 1, last_at = now();
END;
$$;

GRANT EXECUTE ON FUNCTION report_player(text, text, text, text) TO anon, authenticated;

-- ===== Profile emails =====
-- Get your profile back by email. Safe to run again. Needs player_profiles first.
-- Supabase Auth sends the code and checks it; this table only remembers which player code belongs to that email.
-- The player code is stored readable here (the game needs it back), so nobody can read this table from the game.
CREATE TABLE IF NOT EXISTS profile_emails (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  code text NOT NULL
);

ALTER TABLE profile_emails ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON profile_emails FROM anon, authenticated;

-- Only after the emailed code was right. Email already has a profile: returns its player code.
-- Otherwise p_code is connected to this email (instead of any earlier email) and returned.
CREATE OR REPLACE FUNCTION email_profile(p_code text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := auth.uid();
  known text;
BEGIN
  IF me IS NULL OR coalesce(auth.jwt() ->> 'email', '') = '' THEN
    RAISE EXCEPTION 'email sign-in needed';
  END IF;
  IF p_code IS NULL OR p_code !~ '^[A-HJ-NP-Z2-9]{12}$' THEN
    RAISE EXCEPTION 'invalid code';
  END IF;

  SELECT e.code INTO known FROM profile_emails e
  JOIN profiles p ON p.code_hash = encode(sha256(convert_to(e.code, 'UTF8')), 'hex')
  WHERE e.user_id = me;
  IF known IS NOT NULL THEN
    RETURN known;
  END IF;

  DELETE FROM auth.users WHERE id IN (SELECT user_id FROM profile_emails WHERE code = p_code AND user_id <> me);
  INSERT INTO profile_emails (user_id, code) VALUES (me, p_code)
  ON CONFLICT (user_id) DO UPDATE SET code = excluded.code;
  RETURN p_code;
END;
$$;

REVOKE EXECUTE ON FUNCTION email_profile(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION email_profile(text) TO authenticated;

-- Deleting the profile now deletes the email too.
CREATE OR REPLACE FUNCTION delete_profile(p_code text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM auth.users WHERE id IN (SELECT user_id FROM profile_emails WHERE code = p_code);
  DELETE FROM profiles WHERE code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
$$;

-- Parce Kart (the Unity game): progress saved under your email. Safe to run again. Changes nothing of the web game.
-- Found by a hash of the email, not by the login: deleting a web profile removes the shared login, and must not take this along.
-- Nobody can read or list this table; the three functions below are the only way in, after the emailed code.
CREATE TABLE IF NOT EXISTS parce_players (
  email_hash text PRIMARY KEY,
  rev integer NOT NULL DEFAULT 1,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE parce_players ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON parce_players FROM anon, authenticated;

-- Who is asking. Only a sign-in with an emailed code counts: a password set by somebody else for your address does not.
CREATE OR REPLACE FUNCTION parce_me()
RETURNS text
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  mail text := lower(coalesce(auth.jwt() ->> 'email', ''));
BEGIN
  IF auth.uid() IS NULL OR mail = '' OR NOT coalesce(auth.jwt() -> 'amr' @> '[{"method":"otp"}]', false) THEN
    RAISE EXCEPTION 'email sign-in needed' USING ERRCODE = '42501';
  END IF;
  RETURN encode(sha256(convert_to(mail, 'UTF8')), 'hex');
END;
$$;

-- Saves when p_rev is the version you last saw (0 = none yet) and returns {rev}.
-- Another device saved in between: returns {rev, data} and changes nothing. Deleted: returns null.
CREATE OR REPLACE FUNCTION parce_save(p_rev integer, p_data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me text := parce_me();
  new_rev integer;
BEGIN
  IF p_rev IS NULL OR p_data IS NULL OR jsonb_typeof(p_data) <> 'object' OR octet_length(p_data::text) > 60000 THEN
    RAISE EXCEPTION 'invalid save';
  END IF;
  IF p_rev = 0 THEN
    INSERT INTO parce_players (email_hash, data) VALUES (me, p_data)
    ON CONFLICT (email_hash) DO NOTHING
    RETURNING rev INTO new_rev;
  ELSE
    UPDATE parce_players SET data = p_data, rev = rev + 1, updated_at = now()
    WHERE email_hash = me AND rev = p_rev
    RETURNING rev INTO new_rev;
  END IF;
  IF new_rev IS NOT NULL THEN
    RETURN jsonb_build_object('rev', new_rev);
  END IF;
  RETURN (SELECT jsonb_build_object('rev', rev, 'data', data) FROM parce_players WHERE email_hash = me);
END;
$$;

CREATE OR REPLACE FUNCTION parce_load()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me text := parce_me();
BEGIN
  RETURN (SELECT jsonb_build_object('rev', rev, 'data', data) FROM parce_players WHERE email_hash = me);
END;
$$;

-- Removes the progress, and the email itself unless the web game still uses it.
CREATE OR REPLACE FUNCTION parce_delete()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me text := parce_me();
BEGIN
  DELETE FROM parce_players WHERE email_hash = me;
  DELETE FROM auth.users u WHERE u.id = auth.uid() AND NOT EXISTS (SELECT 1 FROM profile_emails e WHERE e.user_id = u.id);
END;
$$;

REVOKE EXECUTE ON FUNCTION parce_me() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION parce_save(integer, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION parce_load() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION parce_delete() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION parce_save(integer, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION parce_load() TO authenticated;
GRANT EXECUTE ON FUNCTION parce_delete() TO authenticated;
