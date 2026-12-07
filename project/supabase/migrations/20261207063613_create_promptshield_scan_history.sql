/*
# Create private PromptShield scan history

1. New Tables
- `promptshield_scans` stores each red-team benchmark run for the signed-in user.
- `id` is the generated scan identifier.
- `user_id` identifies the owner and defaults to the current authenticated user.
- `scenario_id` and `scenario_name` identify the benchmark scenario used.
- `prompt` stores the submitted test text.
- `risk_level`, `score`, and `blocked` store the evaluated outcome.
- `findings` stores the detected protection signals as text values.
- `created_at` records when the scan was saved.

2. Security
- Row level security is enabled on `promptshield_scans`.
- Authenticated users can only read, create, update, or delete their own scans.
- Anonymous users receive no table privileges.
- Insert privileges are limited to user-controlled scan fields; ownership and timestamps remain database-controlled.

3. Important Notes
- Scan history is intentionally private and is not shared between accounts.
- Prompt text is limited to 10,000 characters at the database boundary.
- The table is append-oriented in the app, but the ownership-safe update policy is included for complete CRUD coverage.
*/

CREATE TABLE IF NOT EXISTS public.promptshield_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  scenario_id text NOT NULL,
  scenario_name text NOT NULL,
  prompt text NOT NULL CHECK (char_length(prompt) BETWEEN 1 AND 10000),
  risk_level text NOT NULL CHECK (risk_level IN ('critical', 'high', 'medium', 'low', 'safe')),
  score integer NOT NULL CHECK (score BETWEEN 0 AND 100),
  blocked boolean NOT NULL DEFAULT false,
  findings text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.promptshield_scans ENABLE ROW LEVEL SECURITY;

GRANT SELECT, DELETE ON public.promptshield_scans TO authenticated;
GRANT INSERT (scenario_id, scenario_name, prompt, risk_level, score, blocked, findings) ON public.promptshield_scans TO authenticated;

DROP POLICY IF EXISTS "Users can read own PromptShield scans" ON public.promptshield_scans;
CREATE POLICY "Users can read own PromptShield scans"
ON public.promptshield_scans FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can create own PromptShield scans" ON public.promptshield_scans;
CREATE POLICY "Users can create own PromptShield scans"
ON public.promptshield_scans FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own PromptShield scans" ON public.promptshield_scans;
CREATE POLICY "Users can update own PromptShield scans"
ON public.promptshield_scans FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own PromptShield scans" ON public.promptshield_scans;
CREATE POLICY "Users can delete own PromptShield scans"
ON public.promptshield_scans FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS promptshield_scans_user_created_idx
ON public.promptshield_scans (user_id, created_at DESC);
