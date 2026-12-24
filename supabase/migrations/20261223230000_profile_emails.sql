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
