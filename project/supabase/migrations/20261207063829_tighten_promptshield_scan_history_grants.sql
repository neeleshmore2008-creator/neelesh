/*
# Tighten PromptShield scan history grants

1. Modified Tables
- `promptshield_scans` keeps the same columns, ownership rules, and row-level security policies.
- Existing broad role grants are removed so table reachability matches the private workspace design.

2. Security
- Anonymous users and the public role receive no privileges on `promptshield_scans`.
- Authenticated users can select and delete rows, and can insert only the scan fields needed by the app.
- Ownership, timestamps, and row visibility remain controlled by the database.

3. Important Notes
- This is a permissions-only change; existing scan data is not modified or deleted.
- The update policy remains available for future ownership-safe maintenance, but direct updates are not granted to the browser client.
*/

REVOKE ALL ON TABLE public.promptshield_scans FROM PUBLIC, anon, authenticated;

GRANT SELECT, DELETE ON public.promptshield_scans TO authenticated;
GRANT INSERT (scenario_id, scenario_name, prompt, risk_level, score, blocked, findings) ON public.promptshield_scans TO authenticated;
