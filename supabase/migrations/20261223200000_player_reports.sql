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
