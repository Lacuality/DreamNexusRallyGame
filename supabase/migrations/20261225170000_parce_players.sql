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
