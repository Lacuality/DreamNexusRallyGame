# Online leaderboard (Supabase)

The game saves scores, player stats and achievements in a free Supabase database.
It talks to Supabase straight from the browser, so it works on GitHub Pages.
Without a database it still works and keeps scores on the player's device.

## One-time setup

1. **Create a project** at https://supabase.com (free tier is fine).
2. **Create the tables**: in Supabase open **SQL Editor → New query**, paste the whole of
   `supabase/setup.sql`, and click **Run**. (It is safe to run again.)
3. **Copy two values** from **Project Settings → API**:
   - Project URL → `VITE_SUPABASE_URL`
   - `anon` `public` key → `VITE_SUPABASE_ANON_KEY`
   (Never use the `service_role` key here.)
4. **Add them to GitHub**: repo **Settings → Secrets and variables → Actions → New repository
   secret**, one for each name above.
5. **Redeploy**: **Actions → Deploy game to GitHub Pages → Run workflow** (or push to `main`).

## Is the anon key safe to put in a web page?

Yes — Supabase designs it to be public. What protects the data is row-level security:
visitors can only *read* the tables, scores can only be written through `submit_score`
(keeps each player's best, rejects silly numbers) and stats through `record_run`
(only adds one run). Achievements can only be inserted, not edited.

## Player profiles

Progress, results against friends and the avatar are saved in `profiles` under a secret 12-character
player code. The table can't be read or listed; `save_profile`, `load_profile` and `delete_profile` need
the code, and only its hash is stored. A lost code can only be recovered with a connected email (below). Existing database: run
`supabase/migrations/20261223150000_player_profiles.sql` once in the SQL Editor.

## Getting a profile back by email

Players can connect an email and later sign in with a code sent to it. One-time setup:

1. **SQL Editor**: run `supabase/migrations/20261223230000_profile_emails.sql`.
2. **An email sender** (Supabase's own one only reaches your team). In https://resend.com add the domain
   `dreamnexus.digital`, put the DNS records it shows at your domain provider, and create an API key.
3. **Supabase → Authentication → Emails → SMTP Settings**: turn on custom SMTP. Host `smtp.resend.com`, port `465`,
   user `resend`, password = the API key, sender `rally@dreamnexus.digital`, name `Dream Nexus Rally`.
   Never put that key in this project.
4. **Authentication → Emails → Templates**: in both **Magic link or OTP** and **Confirm sign up**, use
   subject `Tu código / Your code: {{ .Token }}` and as body the whole of
   [`email.html`](email.html)
   (no link in it).

Supabase starts at 30 emails an hour: raise it under **Authentication → Rate Limits** when more people play.
If someone abuses it, turn on CAPTCHA protection (the game needs a small change for that first).

## Parce Kart (the Unity game)

Its progress is in `parce_players`, found by a hash of the email. It uses the same email codes as above.
Existing database: run `supabase/migrations/20261225170000_parce_players.sql` once in the SQL Editor (done on 25 December 2026).

## Player reports

The flag next to a player saves a report in `reports`. The game can't read that table: look at it in Supabase
under **Table Editor → reports** (nothing alerts you, so check it now and then). It never says who reported.
Existing database: run `supabase/migrations/20261223200000_player_reports.sql` once in the SQL Editor.

To remove an offensive name or a cheater, run this with their exact name, then delete the report:

```sql
delete from leaderboard where player_name = 'NAME';
delete from player_stats where player_name = 'NAME';
delete from player_achievements where player_name = 'NAME';
```

The bad words are in `client/src/lib/game/words.ts`.

## If online rooms stop working

Supabase pauses free projects after about a week without use. The GitHub job
`keep-database-awake.yml` reads one row every other day to prevent that. If it still pauses, open the
project at https://supabase.com/dashboard and resume it (about 5 minutes). GitHub switches scheduled
jobs off after 60 days without changes to the repo; turn it back on under Actions.

## Local development

Create a `.env` file in the repo root (it is git-ignored):

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
```
