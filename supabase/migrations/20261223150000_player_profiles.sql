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
