# Supabase Setup: the-corporate-sustainability

**Last updated:** 15 December 2026, session 9 (spec v3.1, corrected 14 December 2026)
**Readable record since:** 16 November 2026. The migration files in supabase/migrations/ are what rebuilds this database; this file describes it.

## 1. Project

- Project name: the-corporate-sustainability
- Project ref: huahhrvlvkqktvvimylo
- Project URL: https://huahhrvlvkqktvvimylo.supabase.co
- Region: EU (Frankfurt), eu-central-1
- Plan: Free (build and test); switch to Pro before the first supplier wave
- Organization: SustainOS - AI Lab (created by the builder on 16 November 2026, empty when the build started)
- Population pattern: P1 public, stays anonymous; since v3.0 two named dashboard users log in (docs/access-matrix.md, full form)
- Key system in use: publishable / secret. The project also carries the legacy anon key (enabled); since v3.0 the dashboard pages use the publishable key as the signed-in user (handed over by dashboard-config); the supplier page uses neither browser key. Values in Netlify are checked by the builder after the extension is connected.
- Tools on this project: Supplier Sustainability Portal (this one) only

## 2. Tables

### submissions (one row per confirmed submission)
| Field | Type | Constraint / default | Notes |
|---|---|---|---|
| id | uuid | primary key, default gen_random_uuid() | the submit function supplies it |
| route | text | not null, in (ecovadis, form, upload) | |
| company_name | text | not null, 1 to 300 characters | supplier |
| company_country | text | up to 200 | required for form and upload (constraint) |
| contact_name | text | not null, 1 to 200 | supplier |
| contact_title | text | up to 200 | optional |
| contact_email | text | not null, 3 to 320 | format checked in the function |
| ecovadis_link | text | up to 2000 | optional |
| declaration_name | text | up to 200 | required for form and upload |
| declaration_date | date | | required for form and upload |
| declaration_confirmed | boolean | not null, default false | must be true for form and upload |
| file_path | text | always null (check file_path_unused) | unused since v2.1: no file is stored; kept because a column is never dropped in an iteration |
| reading_status | text | not null, default not_applicable, in (not_applicable, read) | read if and only if route = upload |
| company_key | text | not null, 3 to 600 | lower-cased, trimmed company name and contact email, built by the function |
| status | text | not null, default received, in (received, superseded) | |
| created_by | uuid | nullable | login-ready column; empty until a login exists |
| created_at | timestamptz | default now() | |
| updated_by | uuid | nullable | login-ready column |
| updated_at | timestamptz | default now() | set by trigger |

Constraints: `full_submission_has_declaration` (route ecovadis, or country, declaration name, date and confirmation all present), `file_path_unused` (file_path is null; replaced `upload_has_file` in v2.1), `reading_status_matches_route`. Index: `submissions_one_received_per_key`, unique on company_key where status = received.

### submission_answers (one row per question answered)
| Field | Type | Constraint / default | Notes |
|---|---|---|---|
| id | uuid | primary key | |
| submission_id | uuid | not null, FK to submissions.id (no cascade) | |
| question_id | text | not null, matches S1-1 to S7-6 pattern | the spec's 30 ids; the function accepts only those |
| response | text | up to 4000 | |
| evidence_note | text | up to 4000 | |
| created_by, created_at, updated_by, updated_at | | as above | login-ready and audit columns |

Unique (submission_id, question_id).

### profiles (v3.0; one row per person who may log in)
| Field | Type | Constraint / default | Notes |
|---|---|---|---|
| id | uuid | primary key, default gen_random_uuid() | what created_by columns point to |
| auth_user_id | uuid | unique, FK to auth.users(id) on delete set null | empty until the login exists; set by the link trigger |
| email | text | not null, unique, lower-case, 3 to 320 | the seed key |
| display_name | text | not null, 1 to 200 | |
| role | text | not null, in (esg_lead, procurement_lead) | |
| active | boolean | not null, default true | |
| created_at, updated_at | timestamptz | default now() | updated_at set by trigger |

Seeded 09 December 2026: z.hatquai@sustainos.io as esg_lead and z.hatquai@gmail.com as procurement_lead, both "Zyad Hatquai".

### review_decisions (v3.0; one decision per received submission, final when saved)
| Field | Type | Constraint / default | Notes |
|---|---|---|---|
| id | uuid | primary key | |
| submission_id | uuid | not null, unique, FK to submissions.id | |
| decision | text | not null, in (accept, ask_clarification, ask_for_change) | |
| reason | text | up to 2000; check ask_needs_reason: required (1 to 2000, not blank) for the two asks | |
| created_by | uuid | not null, FK to profiles.id | the ESG lead's profile |
| created_at | timestamptz | default now() | no updated columns: the row never changes |

### procurement_actions (v3.0; one action per ask)
| Field | Type | Constraint / default | Notes |
|---|---|---|---|
| id | uuid | primary key | |
| decision_id | uuid | not null, unique, FK to review_decisions.id | |
| submission_id | uuid | not null, FK to submissions.id | |
| action | text | not null, in (clarification, change) | |
| status | text | not null, default open, in (open, sent_to_supplier, resubmitted) | check status_matches_moves ties status to sent_at and resubmitted_at |
| created_by, created_at | uuid, timestamptz | not null, FK to profiles.id | the ESG lead who passed it on |
| sent_at, sent_by | timestamptz, uuid | nullable | set by advance_action |
| resubmitted_at, resubmitted_by | timestamptz, uuid | nullable | set by advance_action |
| updated_by, updated_at | uuid, timestamptz | updated_at set by trigger | |

### programme_settings (v3.0; one row)
| Field | Type | Constraint / default | Notes |
|---|---|---|---|
| id | smallint | primary key, check id = 1 | one row only |
| wave_name | text | not null, 1 to 200 | |
| invited_count, target_count | integer | not null, at least 0; check target_within_invited | |
| updated_at | timestamptz | default now() | set by trigger |

Seeded: Wave 1, 50 invited, target 43. The platform owner edits it in the Table Editor; no screen does.

### ai_check_runs (v3.1; run facts only, final when written)
| Field | Type | Constraint / default | Notes |
|---|---|---|---|
| id | uuid | primary key, default gen_random_uuid() | |
| submission_id | uuid | not null, FK to submissions.id | indexed |
| model | text | not null, 1 to 100 | the model name the function used |
| outcome | text | not null, one of flags, nothing_to_flag, failed | |
| flag_count | smallint | not null, 0 to 8; check outcome_matches_count (flags: at least 1; otherwise 0) | |
| input_tokens, output_tokens | integer | at least 0, may be empty (a failed run) | |
| created_by | uuid | not null, FK to profiles.id | the ESG lead who clicked |
| created_at | timestamptz | default now() | |

No column holds the prompt, the reply or any answer text.

### ai_flag_reviews (v3.1; one row per flag the ESG lead acted on, final when saved)
| Field | Type | Constraint / default | Notes |
|---|---|---|---|
| id | uuid | primary key, default gen_random_uuid() | |
| submission_id | uuid | not null, FK to submissions.id | indexed |
| run_id | uuid | not null, FK to ai_check_runs.id | |
| question_id | text | not null, S1-1 to S7-5 pattern | must be a question of this submission (checked by record_flag_review) |
| kind | text | not null, one of missing, vague, inconsistent, risky | |
| ai_text | text | not null, 1 to 1,000 | the AI's suggestion as shown (why and question) |
| final_text | text | at most 1,000 | accepted: equals ai_text; edited: 1 to 1,000 and different; dismissed: empty |
| action | text | not null, one of accepted, edited, dismissed | check action_fields |
| dismiss_reason | text | 1 to 1,000 for dismissed, empty otherwise | |
| created_by | uuid | not null, FK to profiles.id | |
| created_at | timestamptz | default now() | |

Unique once_per_run (run_id, question_id, kind, ai_text): the same flag of a run is saved once.

Grants: `anon` and `public` hold no grants on any table. Since v3.0 `authenticated` holds SELECT only (profiles, submissions, submission_answers, review_decisions, procurement_actions, programme_settings; since v3.1 also ai_check_runs and ai_flag_reviews), with the rows decided by the policies in section 3; no INSERT, UPDATE or DELETE grant exists on any table. `service_role` keeps the defaults and is used only by the Netlify functions.

## 3. Rules (per table, one line per rule, with its mechanism)

RLS is enabled on every table. `anon` has no policy and no grant anywhere. Policies exist only for `authenticated`, all SELECT, each checking `dashboard_role()`. Everything written goes through a function.

| Table | Rule in words | Mechanism | Matrix line | Status |
|---|---|---|---|---|
| submissions, submission_answers | anon creates only through the `submit` function; no policy, no grant | the submit function (secret key) calling create_submission | #1 | built; end to end pending the Netlify keys |
| submissions, submission_answers | anon reads nothing | none: no grant, no policy | #2 | built, tested |
| submissions | supersede: the earlier received row for the same company_key becomes superseded in the same transaction as the insert; one received row per key | create_submission + unique partial index | #3 | built |
| submissions, submission_answers | update and delete for everyone | none: default deny | #4 | built, tested |
| storage | no bucket; no function calls storage; file_path always empty | check file_path_unused; submit refuses any file | #5 | built (bucket removal: builder, Storage page) |
| every table | anon nothing beyond line 1 | none | #6 | built, tested |
| submissions, submission_answers | ESG lead reads every row | policies submissions_select_esg, submission_answers_select_esg | #7, #8 | built, tested 09 Dec 2026 (rolled back) |
| submissions, submission_answers, review_decisions | procurement lead reads nothing directly | no policy (default deny) | #9, #12 | built, tested |
| review_decisions, procurement_actions | a decision and its action are created in one step, by the ESG lead only | record_decision (definer) | #10, #13 | built, tested |
| review_decisions | ESG lead reads every decision | policy review_decisions_select_esg | #11 | built |
| review_decisions, procurement_actions, programme_settings, profiles | update and delete for everyone | no policy, no grant | #14, #22, #24 | built, tested |
| procurement_actions | both roles read every action | policy procurement_actions_select_both | #15, #16 | built, tested |
| procurement_actions | procurement lead moves one step forward; the ESG lead cannot | advance_action (definer) | #17, #18 | built, tested |
| submissions, review_decisions (four fields) | procurement lead reads company name, contact name, contact email and the reason only | procurement_action_list (definer) | #19 | built, tested |
| submissions, review_decisions (counts) | procurement lead reads numbers only | procurement_counts (definer) | #20 | built, tested |
| programme_settings | both roles read the one row | policy programme_settings_select_both | #21 | built |
| profiles | each reads only their own active profile | policy profiles_select_own | #23 | built, tested |
| profiles | a new login links to its profile by email | trigger link_login_to_profile on auth.users | #25 | built, tested |
| every table, every function | a login with no active profile reaches nothing | dashboard_role() returns nothing; default deny | #26 | built, tested |
| ai_check_runs | the AI check is run by the ESG lead only, on a received, undecided questionnaire submission | the check-submission function (caller's token, publishable key, dashboard_role() first) | #29, #30 | built 14 Dec 2026 |
| ai_check_runs | a run is logged only by the ESG lead, as the caller, through the function | log_ai_check (definer) | #31 | built |
| ai_check_runs | ESG lead reads every run; procurement and anon read nothing | policy ai_check_runs_select_esg; no other policy | #32, #35, #38 | built |
| ai_flag_reviews | a flag is saved only when the ESG lead accepts, edits or dismisses it | record_flag_review (definer); procurement refused by its first check | #33, #36 | built |
| ai_flag_reviews | ESG lead reads every saved flag; procurement and anon read nothing | policy ai_flag_reviews_select_esg; no other policy | #34, #35, #38 | built |
| ai_check_runs, ai_flag_reviews | update and delete for everyone | no policy, no grant | #37 | built |
| Auth | own password change; sign-ups off | Supabase Auth, dashboard settings (the builder) | #27, #28 | pending: Auth settings and logins are the builder's step |

## 4. Triggers

| Name | Table | Event | What it does or refuses |
|---|---|---|---|
| submissions_set_updated_at | submissions | before update | sets updated_at |
| submission_answers_set_updated_at | submission_answers | before update | sets updated_at |
| profiles_set_updated_at, procurement_actions_set_updated_at, programme_settings_set_updated_at | profiles, procurement_actions, programme_settings | before update | sets updated_at |
| link_login_to_profile | auth.users | after insert | sets profiles.auth_user_id for the profile with the same lower-cased email and an empty auth_user_id |
| ensure_rls (event trigger, platform-created) | any new table in public | ddl_command_end | enables RLS on every new public table automatically |

## 5. Functions

| Name | Security | Callable by (grant) | Checks first | Does |
|---|---|---|---|---|
| submit (Netlify Function) | secret key, server side | the public page | body at most 300 KB, no file, every field, the number rule for the seven Quantitative questions | builds company_key, normalises number answers, calls create_submission. No storage call. RLS does not apply to it; the function is the rule for this path |
| parse-workbook (Netlify Function) | no database access | the public page | .xlsx, at most 4 MB, sheet and row text match | returns the answers; stores nothing |
| public.create_submission(payload jsonb) | invoker, search_path fixed | service_role only (revoked from public, anon, authenticated) | company_key present; advisory lock on the key | supersedes the earlier received row, inserts the submission (never file_path, since v2.1) and its answers, returns id and created_at |
| public.dashboard_role() | definer, search_path fixed | authenticated (revoked from public, anon) | returns nothing when there is no signed-in user | the role of the caller's active profile; used by every policy and function |
| public.link_login_to_profile() | definer, search_path fixed | trigger only (execute revoked from public, anon, authenticated) | | links a new login to its profile by email |
| public.record_decision(submission, decision, reason) | definer, search_path fixed | authenticated (revoked from public, anon) | signed in; active ESG lead; decision value; reason 1 to 2,000 for the two asks; submission exists and is received; not yet decided | inserts the decision and, for an ask, the open action, in one transaction; returns both ids |
| public.advance_action(action, to_status) | definer, search_path fixed | authenticated (revoked from public, anon) | signed in; active procurement lead; the move is open to sent_to_supplier or sent_to_supplier to resubmitted | sets status, the date and who; returns status and dates |
| public.procurement_action_list() | definer, stable, search_path fixed | authenticated (revoked from public, anon) | active procurement lead, else raises | each action with company name, contact name, contact email and the decision's reason only |
| public.procurement_counts() | definer, stable, search_path fixed | authenticated (revoked from public, anon) | active procurement lead, else raises | received total, by route, and received with no decision: numbers only |
| check-submission (Netlify Function, v3.1) | no Supabase secret key: the caller's token with the publishable key | the ESG lead's dashboard | POST only; a bearer token; dashboard_role() = esg_lead; the submission is received, route form or upload, no decision | reads the answers as the caller, calls the AI, validates the reply, logs the run through log_ai_check; returns flags only |
| public.log_ai_check(submission, model, outcome, flag_count, input_tokens, output_tokens) | definer, search_path '' | authenticated (revoked from public, anon) | signed in; active ESG lead; submission received, route form or upload, no decision; outcome and count consistent | inserts one ai_check_runs row, returns its id |
| public.record_flag_review(run, question_id, kind, ai_text, action, final_text, dismiss_reason) | definer, search_path '' | authenticated (revoked from public, anon) | signed in; active ESG lead; the run exists and is the caller's; submission received, questionnaire, undecided; question is one of the submission's; kind; texts and the action's fields | inserts one ai_flag_reviews row, returns its id and date |
| public.set_updated_at() | invoker, search_path fixed | triggers only (execute revoked from public, anon, authenticated) | | sets updated_at |
| public.rls_auto_enable() | definer (platform-created) | nobody through the API (execute revoked from public, anon, authenticated) | | the ensure_rls event trigger's function |

## 6. Storage buckets

None since v2.1. The tool stores no file: an uploaded workbook is read in memory by `parse-workbook` and discarded. The v2.0 bucket `submission-files` (private, 4 MB, .xlsx) is emptied and deleted by the builder on the Supabase Storage page; Supabase refuses SQL deletes of stored files (`storage.protect_delete`), and forcing one would orphan the files, so this is a dashboard step. Deleted by the builder on 23 November 2026; the project has 0 buckets.

## 7. Auth

- Status (09 December 2026): set by the builder and confirmed: the two logins exist and are linked to their profiles. As set: email and password, "Confirm email" OFF, "Enable sign-ups" OFF; the platform owner creates the two users in the dashboard (auto-confirm, starter password handed over in person); the redirect-URL allowlist carries https://supplier-portal-cohort-3.netlify.app/** and https://*--supplier-portal-cohort-3.netlify.app/**.
- Profiles: two, seeded by email, both unlinked until the logins exist (link_login_to_profile links each on creation).
- Forgotten password: the platform owner resets it with one Claude Code admin command or deletes and re-creates the login; the profile relinks by email.

## 8. Environment variable names this project expects (never values)

| Name | Read by | Set where | Public or secret |
|---|---|---|---|
| SUPABASE_URL | submit, dashboard-config and (v3.1) check-submission (project address; dashboard-config returns its origin to the dashboard pages) | Netlify env (set before the extension, same project address) | public |
| SUPABASE_ANON_KEY | dashboard-config, which returns it to the dashboard pages, and (v3.1) check-submission, which reads as the caller with it; refused if it holds a secret key | Netlify env (extension, no prefix); value = publishable key | public |
| SUPABASE_SERVICE_ROLE_KEY | submit only | Netlify env (locked; Builds, Functions, Runtime); value = secret key | secret |
| SUPABASE_DATABASE_URL | submit only, as a last fallback for the project address (an https value only; a database connection string is never used) | Netlify env (extension) | secret |
| ANTHROPIC_API_KEY (v3.1) | check-submission only (read in netlify/lib/ai-provider.js) | Netlify env, added by hand by the builder (Contains secret values); a redeploy after adding it | secret |
| AI_MODEL (v3.1) | check-submission only (through netlify/lib/ai-provider.js): the model id, never written in the code | Netlify env, added by hand by the builder at AI setup (claude-haiku-5-5 since 14 December 2026) | public (not secret) |
| SUPABASE_JWT_SECRET | nothing: no code reads it | Netlify env (extension) | secret |

Seen 15 December 2026 (Claude Code, through dashboard-config on the live site and the Deploy Preview of pull request 11): SUPABASE_ANON_KEY holds the legacy anon key (an `eyJ` token whose role is anon), not the `sb_publishable_` key this table expects. It is public by design and the rules hold with it (D16), so nothing leaks; but the record that the keys start with sb_ does not hold for this variable, and whether SUPABASE_SERVICE_ROLE_KEY is also a legacy value cannot be seen from here. A handover item: the builder sets SUPABASE_ANON_KEY to the publishable key (and checks the secret key's form) in Netlify, then a redeploy.

Verified 09 December 2026 from the builder's Netlify screen, after the extension was reconnected with no prefix: the five names above, and no VITE_ name. The functions still accept VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY as fallbacks if the extension is ever reconnected with that prefix; no VITE_ prefix is ever used for a secret.

## 9. Notes and flags for future sessions

- Deleting a submission on a GDPR request: delete its submission_answers rows first (no cascade), then the submissions row; repeat for every row with the same company_key, superseded ones included. No file exists since v2.1.
- 20 November 2026: the builder's test rows (4 submissions, 120 answers) were deleted before the v2.1 migration; both tables were empty when it ran, so no export was needed.
- D15 (20 November 2026): an A Path row saved at 15:54:28 UTC was later deleted by hand (table statistics: 2 submission deletes, 0 answer deletes); nothing in the tool deletes.
- The Supabase security advisor reports "RLS enabled, no policy" (INFO) on both tables. That is intended: no role may read or write except the secret-key functions.
- The project was created by the builder with the platform's "auto-enable RLS" event trigger; it is kept.
- Rebuilding on a fresh project: the second migration revokes execute on public.rls_auto_enable(), a function the platform created with this project. On a project without it, skip that file (or create the project with the auto-enable RLS option).
- 23 November 2026: the builder deleted all test rows and the 3 files in submission-files; the builder then deleted the bucket; the project has no bucket (D21 PASS).
- 23 November 2026: mock Wave 1 seed loaded for the dashboard design (fixtures/seed-wave1-28.sql): 28 submissions (17 ecovadis, 11 form, all received) and 330 answers. Every seeded contact email ends in @example.com and every scorecard link is on ecovadis.example.com. Data only, no schema change, no migration. Remove before the first supplier wave with the delete block at the end of that file (answers first, then submissions, where contact_email like '%@example.com').
- 09 December 2026: the Supabase security advisor now reports five WARN lines (authenticated_security_definer_function_executable) for dashboard_role, record_decision, advance_action, procurement_action_list and procurement_counts. Intended: the access matrix names these as the narrow functions signed-in roles call; each checks the caller's active profile first.
- 09 December 2026: procurement_action_list and procurement_counts raise (42501) for any caller who is not an active procurement lead, instead of returning an empty set; a refused call returns nothing.
- 09 December 2026: behaviour test as ESG lead, procurement lead, a login with no profile and anon, in one rolled-back transaction (throwaway logins removed by the rollback): every allowed move worked and every refusal in matrix lines 7 to 26 was refused. After it: 0 decisions, 0 actions, 0 logins, 28 submissions.
- This container cannot reach supabase.co (network policy); the API-side refusal check runs from the Deploy Preview.

## 10. Change log

| Session | Date | Migration file | Change |
|---|---|---|---|
| 3 | 16 November 2026 | supabase/migrations/20261116155335_initial_schema.sql | tables submissions and submission_answers; RLS on, no policies; anon, authenticated and public grants revoked; one-received-per-key index; create_submission for service_role only; updated_at triggers; private bucket submission-files (4 MB, .xlsx) |
| 3 | 16 November 2026 | supabase/migrations/20261116155424_revoke_rls_auto_enable_execute.sql | execute on the platform's rls_auto_enable() revoked from public, anon, authenticated |
| 4 | 20 November 2026 | supabase/migrations/20261120163509_v2_1_no_file_storage.sql | check upload_has_file replaced by file_path_unused (file_path always null); create_submission no longer writes file_path; no table or column dropped or renamed (one check replaced) |
| 6 | 09 December 2026 | supabase/migrations/20261209152752_v3_0_profiles_and_dashboard_role.sql | table profiles (seeded by email) with RLS and an own-row SELECT policy; dashboard_role(); trigger link_login_to_profile on auth.users; additive |
| 6 | 09 December 2026 | supabase/migrations/20261209152834_v3_0_decisions_actions_settings_and_rules.sql | tables review_decisions, procurement_actions, programme_settings (seeded Wave 1, 50, 43) with RLS; SELECT policies for the signed-in roles; SELECT grants to authenticated; functions record_decision, advance_action, procurement_action_list, procurement_counts; additive |
| 8 | 14 December 2026 | supabase/migrations/20261214153912_v3_1_ai_check_runs_and_flag_reviews.sql | tables ai_check_runs and ai_flag_reviews with RLS on, anon/public revoked, authenticated SELECT only; policies ai_check_runs_select_esg and ai_flag_reviews_select_esg; functions log_ai_check and record_flag_review (definer, authenticated only) |
