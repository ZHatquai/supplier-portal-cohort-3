# Access Matrix: Supplier Sustainability Portal

**Written against:** product-spec.md v3.1 · supabase-setup.md as of 09 December 2026 (full run, updated for v3.1)
**Population pattern:** P1 public, stays anonymous (suppliers never log in; two named people at The Corporate log in)
**Date:** 14 December 2026
**Author:** Zyad Hatquai
**Status:** Confirmed
**Companion file:** user-stories.md

> The source of truth for who may do what. The Project Governor lifts Section 7 into CLAUDE.md. Claude Code builds the login and every line of Section 6 with the mechanism that line names (an RLS policy, a narrow function, a trigger, the `submit` function, or Supabase Auth) in the same pass. The screen test as each named person triggers every `no` and every `own` in Section 1. The handover ships this file unchanged. Section 6 of product-spec.md points here and holds no grid of its own.
>
> Every cell names a real table and one of the seven actions. A screen or route is never a cell; screen refusals live in user-stories.md and are enforced through the tables behind the screen. Export never exceeds read.
>
> History of this file: short run for v2.0 (16 November 2026), revised for v2.1 (20 November 2026: no bucket, no file). This full run (07 December 2026) keeps the `anon` column exactly as written (P1) and adds the ESG lead and the procurement lead beside it, against the real tables in docs/supabase-setup.md and the four v3.0 tables of spec Section 5. Updated for v3.1 (14 December 2026, the AI check): who may run the check, the two new tables `ai_flag_reviews` and `ai_check_runs`, policy plan lines 29 to 38 and the refusal stories; every v3.0 cell and line is unchanged, except the in-app admin, which moves from "v3.1" to the Backlog.

---

## 1. The matrix

Legend: `yes` = all rows · `own` = rows the role owns (Section 2) · `no` = refused, in the database, not only in the screen · `fn` = yes, but only through the named narrow function, never by a direct write · `—` = not applicable to this table.

Columns: **anon** (the public visitor, no login), **ESG lead**, **procurement lead**. The platform owner works in the Supabase dashboard, outside the app, and is not a column (Section 3). There is **no in-app admin**: no `is_admin` flag and no admin screen (an in-app admin for the ESG lead is a later change on the Backlog, Section 3). A login whose email matches no active profile is treated as no role at all: every cell is `no` for it.

Actions in this order: create, read, update, change state, delete, export, maintain lists.

### submissions (one row = one confirmed submission: an EcoVadis short entry, a form submission or the confirmed answers of an upload)

| Action | anon | ESG lead | procurement lead |
|---|---|---|---|
| create | yes, through the `submit` function only | no | no |
| read | no | yes (every row; the screens show `received` rows) | no (four named fields reach it only through `procurement_action_list`, Section 4) |
| update | no | no | no |
| change state (received to superseded) | no; done by `submit` in the same step as the new insert | no | no |
| delete | no | no | no |
| export | no | no (no export in the app) | no |
| maintain lists | — | — | — |

### submission_answers (one row per question answered)

| Action | anon | ESG lead | procurement lead |
|---|---|---|---|
| create | yes, through the `submit` function only, with its submission | no | no |
| read | no | yes | no |
| update | no | no | no |
| change state | — | — | — |
| delete | no | no | no |
| export | no | no | no |
| maintain lists | — | — | — |

### review_decisions (one row = one decision on one received submission; final when saved)

| Action | anon | ESG lead | procurement lead |
|---|---|---|---|
| create | no | fn `record_decision`: one per `received` submission | no |
| read | no | yes | no (the reason reaches it only through `procurement_action_list`) |
| update | no | no (final when saved) | no |
| change state | — (no states; withdrawing a decision is not in v3.0) | — | — |
| delete | no | no | no |
| export | no | no | no |
| maintain lists | — | — | — |

### procurement_actions (one row = one ask passed to procurement; open, sent_to_supplier, resubmitted (final))

| Action | anon | ESG lead | procurement lead |
|---|---|---|---|
| create | no | fn `record_decision`, in the same step as an ask | no |
| read | no | yes | yes (every action is shared; Section 2) |
| update | no | no | no (only the status moves, below) |
| change state (open to sent_to_supplier to resubmitted) | no | no | fn `advance_action`: one step forward, never back or skipping |
| delete | no | no | no |
| export | no | no | no |
| maintain lists | — | — | — |

### programme_settings (one row: wave name, invited, target)

| Action | anon | ESG lead | procurement lead |
|---|---|---|---|
| create | no | no | no |
| read | no | yes | yes |
| update | no | no (platform owner, in the dashboard) | no |
| change state | — | — | — |
| delete | no | no | no |
| export | no | no | no |
| maintain lists | — | no | no |

### profiles (one row per person who may log in)

| Action | anon | ESG lead | procurement lead |
|---|---|---|---|
| create | no | no (platform owner, in the dashboard) | no |
| read | no | own | own |
| update (any column: name, email, role, active, auth_user_id) | no | no (platform owner, in the dashboard) | no |
| change own password (the login, not the profile) | — | yes, own only, through Supabase Auth | yes, own only, through Supabase Auth |
| delete | no | no | no |
| export | no | no | no |
| maintain lists | — | — | — |

### running the AI check (v3.1; not a table: the trigger of the AI arm, on the record it reads)

| Action | anon | ESG lead | procurement lead |
|---|---|---|---|
| run Check with AI on one submission | no | fn `check-submission` (Netlify Function): only a `received` questionnaire submission (route `form` or `upload`) with no decision; it reads as the caller, so the read cells of `submissions` and `submission_answers` above still decide what it can send | no |

### ai_flag_reviews (v3.1; one row = one AI flag the ESG lead acted on: accepted, edited or dismissed; final when saved)

| Action | anon | ESG lead | procurement lead |
|---|---|---|---|
| create | no | fn `record_flag_review`: one per flag per run, on a `received`, undecided questionnaire submission | no |
| read | no | yes | no (flags quote the supplier's answers) |
| update | no | no (final when saved) | no |
| change state | — (no states) | — | — |
| delete | no | no | no |
| export | no | no | no |
| maintain lists | — | — | — |

### ai_check_runs (v3.1; one row = one run of the check: run facts only, no text; final when written)

| Action | anon | ESG lead | procurement lead |
|---|---|---|---|
| create | no | fn `log_ai_check`, called by `check-submission` as the caller, one per run | no |
| read | no | yes | no |
| update | no | no | no |
| change state | — | — | — |
| delete | no | no | no |
| export | no | no | no |
| maintain lists | — | — | — |

### storage buckets

None (since v2.1). No bucket means no bucket rule; adding one is a spec change and a revision of this matrix.

### functions that add no cell

`parse-workbook` reads an uploaded workbook and returns its answers; it reads and writes no table. `dashboard-config` returns the project address and the publishable key (both public); it reads and writes no table. (v3.1) `check-submission` is the trigger cell above; it holds no Supabase secret key and writes only through `log_ai_check`.

---

## 2. Ownership

- **submissions, submission_answers:** belong to nobody. Suppliers have no login; `created_by` stays empty. Ownership never changes.
- **review_decisions:** a row belongs to the ESG lead's profile in `created_by`. Every ESG lead reads every decision (`yes`), so ownership records who decided; it scopes no read. Ownership never changes.
- **procurement_actions:** created by the ESG lead (`created_by`), worked on by procurement. No row is owned for access: every active procurement lead reads and moves every action (`yes`). Who moved it is recorded on the row (`sent_by`, `resubmitted_by`, `updated_by`).
- **programme_settings:** belongs to nobody; the platform owner maintains it.
- **ai_flag_reviews (v3.1):** a row belongs to the ESG lead's profile in `created_by`, who acted on the flag. Every active ESG lead reads every saved flag (`yes`); ownership records who reviewed it. Ownership never changes.
- **ai_check_runs (v3.1):** a row belongs to the ESG lead's profile in `created_by`, who ran the check. Read `yes` for the ESG lead; it scopes no read. Ownership never changes.
- **profiles:** a row belongs to the person whose login is linked to it (`auth_user_id` = the signed-in user). This is the `own` in Section 1. Ownership never changes; a login re-created with the same email links to the same profile.

---

## 3. The people

| Role | Named first holder | Layer | Screens |
|---|---|---|---|
| anon, the public visitor | no name | outside the login | the supplier page (A Path short entry, form, upload, review and confirm), About; the dashboard's Log in screen only |
| ESG lead | Zyad Hatquai, z.hatquai@sustainos.io | business (`profiles.role = esg_lead`) | Log in, Change password, ESG lead review |
| procurement lead | Zyad Hatquai, z.hatquai@gmail.com | business (`profiles.role = procurement_lead`) | Log in, Change password, Procurement actions |
| platform owner | Zyad Hatquai (own Supabase and Netlify accounts) | outside the app | Supabase and Netlify dashboards |

**No in-app admin** (builder, 07 December 2026; still true in v3.1). The admin work happens in the Supabase dashboard, by the platform owner: create a login and its profile, deactivate and reactivate a user, reset a password (one Claude Code admin command, or delete and re-create the login), edit `programme_settings`, correct a mistaken decision, carry out deletion requests, read everything. **Backlog (builder, 14 December 2026; it was the planned v3.1, which is now the AI check):** the ESG lead also becomes the in-app admin: adding users as ESG lead or procurement lead, resetting passwords, and the rest of the admin list the builder confirms then. That run adds the `is_admin` flag, the admin column of this matrix, the trigger that refuses a change to one's own role, admin flag or active status, and the server function that holds the secret key for the Auth admin actions.

---

## 4. Exceptions (column-level)

| Column | Hidden from | Why | Fix |
|---|---|---|---|
| `submissions.*` except `company_name`, `contact_name`, `contact_email`; all of `submission_answers` | procurement lead | procurement carries actions back to the supplier and needs only who to contact; it must never see a supplier's answers, country, title, declaration or EcoVadis link | **Built in v3.0**, because the procurement screen cannot work without these three fields: procurement has no read on `submissions`, `submission_answers` or `review_decisions` at all; the narrow read function `procurement_action_list` returns each action with only `company_name`, `contact_name`, `contact_email` and the decision's `reason`; `procurement_counts` returns only numbers. Both check first that the caller is an active procurement lead. |

Row-Level Security cannot hide a column; this exception is held by giving procurement no table read and one narrow function instead. Nothing else is column-level in v3.0.

---

## 5. Schema delta (what the access stage adds to supabase-setup.md, in one pass with the login)

Additive only: nothing existing is dropped or renamed. `submissions` and `submission_answers` keep their columns and rules.

| Table | Add | Why |
|---|---|---|
| profiles (new) | `id` (its own uuid, what every `created_by` points to), `auth_user_id` (uuid, unique, empty until the login exists), `email` (lower-cased, unique; the seed key), `display_name`, `role` (`esg_lead` or `procurement_lead`), `active` boolean default true, `created_at`, `updated_at`. Seeded by email before any login exists: z.hatquai@sustainos.io as `esg_lead`, z.hatquai@gmail.com as `procurement_lead`, both "Zyad Hatquai". A trigger on each new login identity matches its email to a profile and sets `auth_user_id`; an identity with no matching profile reaches nothing, because every rule finds the caller through their active profile. Deleting a login never touches the profile or the records. | the people, and how a login finds its person |
| review_decisions (new) | `id`, `submission_id` (FK to submissions, unique), `decision` (`accept`, `ask_clarification`, `ask_for_change`), `reason` (up to 2,000 characters; required for the two asks), `created_by` (FK to profiles), `created_at` | the decision, who made it, when |
| procurement_actions (new) | `id`, `decision_id` (FK, unique), `submission_id` (FK), `action` (`clarification`, `change`), `status` (`open`, `sent_to_supplier`, `resubmitted`; default `open`), `created_by`, `created_at`, `sent_at`, `sent_by`, `resubmitted_at`, `resubmitted_by`, `updated_by`, `updated_at` | the hand-off and its two moves, with who and when on the row |
| programme_settings (new) | `id` (always 1, a check allows one row), `wave_name`, `invited_count` (0 or more), `target_count` (0 to invited_count), `updated_at`. Seeded: Wave 1, 50, 43. | coverage without numbers in the code |
| (grants) | `authenticated`: SELECT on `submissions`, `submission_answers`, `review_decisions`, `procurement_actions`, `programme_settings`, `profiles` (rows filtered by the policies in Section 6); no INSERT, UPDATE or DELETE grant on any table; EXECUTE on the four narrow functions only. `anon` and `public`: nothing on the new tables or functions. | the policies decide the rows; the grants keep writes on the function paths |
| ai_check_runs (new, v3.1) | `id`, `submission_id` (FK to submissions), `model` (text), `outcome` (`flags`, `nothing_to_flag`, `failed`), `flag_count` (0 to 8), `input_tokens`, `output_tokens` (empty on a failure), `created_by` (FK to profiles), `created_at`. No text column for the prompt, the reply or any answer. | the run log: who ran the check on what, when, and how it ended |
| ai_flag_reviews (new, v3.1) | `id`, `submission_id` (FK to submissions), `run_id` (FK to ai_check_runs), `question_id` (`S1-1` to `S7-5`), `kind` (`missing`, `vague`, `inconsistent`, `risky`), `ai_text` (1 to 1,000 characters), `final_text` (up to 1,000; required for accepted and edited), `action` (`accepted`, `edited`, `dismissed`), `dismiss_reason` (1 to 1,000 characters for dismissed, empty otherwise), `created_by` (FK to profiles), `created_at`; unique (`run_id`, `question_id`, `kind`, `ai_text`) so a flag is saved once per run | the reviewed flag, the AI's original and the final text, who and when |
| (grants, v3.1) | `authenticated`: SELECT on `ai_flag_reviews` and `ai_check_runs` (rows filtered by the policies); no INSERT, UPDATE or DELETE grant; EXECUTE on `record_flag_review` and `log_ai_check`. `anon` and `public`: nothing. | the same pattern as v3.0 |

No history table: no row is ever edited (v3.1: a saved flag and a run row are final when written). A submission's history is its superseded rows; a decision is final when saved; an action carries its two moves (`sent_at`/`sent_by`, `resubmitted_at`/`resubmitted_by`) on the row.

---

## 6. Policy plan (login and rules together)

Written in words. Claude Code writes the SQL. Every line names its mechanism and the test that proves it. Lines 1 to 6 are the short run's, unchanged.

"Active ESG lead" and "active procurement lead" mean: the caller's login (`auth.uid()`) is linked to a profile (`profiles.auth_user_id`) with that `role` and `active = true`. One helper, `public.dashboard_role()` (SECURITY DEFINER, `SET search_path = ''`, stable, returns the role of the caller's active profile or nothing; EXECUTE revoked from public and anon), is checked first by every policy and function below, so a deactivated user is refused even while an old session lives.

| # | Table | Action | Role | Rule in words | Mechanism | Test |
|---|---|---|---|---|---|---|
| 1 | submissions, submission_answers | create | anon | the visitor writes only through `submit`: secret key, body at most 300 KB, no file, every field validated (required fields, email shape, 4,000 characters per answer or note, the 30 question ids, the route, the number rule), then `create_submission`. No anon policy, no anon grant. The function is the rule for this path. | the `submit` function; default deny elsewhere | a logged-out visitor submits through the page and one row exists; a direct insert with the publishable key is refused |
| 2 | submissions, submission_answers | read | anon | nothing returned | none (no policy, no grant) | a direct read returns a permission error; no supplier screen shows a stored record |
| 3 | submissions | change state (supersede) | anon | a new submission with the same company key flips the earlier `received` row to `superseded` in the same step; one `received` row per key | the `submit` function (`create_submission`) | submitting twice leaves one `received` and one `superseded` |
| 4 | submissions, submission_answers | update, delete | everyone | no policy anywhere | none (default deny) | no update or delete works from any account |
| 5 | storage | any | everyone | no bucket; no storage call; `file_path` always empty | none; `submit` refuses any file | bucket listing finds nothing |
| 6 | every table, every function | any | anon | nothing except line 1 through `submit` | none (no policy, no grant, EXECUTE revoked) | with the publishable key and with no key, every read, insert, update, delete and RPC is refused |
| 7 | submissions | read | ESG lead | every row, if the caller is an active ESG lead | policy (SELECT) | Zyad (sustainos.io) sees every received submission on the review screen |
| 8 | submission_answers | read | ESG lead | every row, if the caller is an active ESG lead | policy (SELECT) | opening a supplier shows its 30 answers |
| 9 | submissions, submission_answers | read | procurement lead | no policy for this role | none (default deny) | Zyad (gmail.com) reading `submissions` or `submission_answers` through the API gets no rows |
| 10 | review_decisions | create (with its action) | ESG lead | one call, one submission: the caller is an active ESG lead; the submission exists and is `received`; it has no decision yet; the decision is one of three; the reason is 1 to 2,000 characters for the two asks; then inserts the decision with `created_by` = the caller's profile and, for an ask, the action (`open`) in the same transaction. Either both are saved or neither. | narrow function `record_decision(submission_id, decision, reason)`: SECURITY DEFINER, `SET search_path = ''`, checks the caller first, EXECUTE granted to authenticated only; no INSERT policy or grant on either table | an ask creates one decision and one open action; an empty reason, a second decision, a superseded submission or a procurement caller is refused and saves nothing |
| 11 | review_decisions | read | ESG lead | every row, if active ESG lead | policy (SELECT) | the Decided list shows every decision with who and when |
| 12 | review_decisions | read | procurement lead | no policy for this role | none (default deny) | a direct read returns no rows |
| 13 | review_decisions, procurement_actions | create | procurement lead | refused: `record_decision` checks for an active ESG lead | the function's first check; no INSERT grant | a procurement call to `record_decision` is refused |
| 14 | review_decisions, procurement_actions | update, delete | everyone | no policy, no grant | none (default deny) | a direct update or delete from either login is refused |
| 15 | procurement_actions | read | ESG lead | every row, if active ESG lead | policy (SELECT) | the Decided list shows each action's status |
| 16 | procurement_actions | read | procurement lead | every row, if active procurement lead | policy (SELECT) | the actions table lists every action |
| 17 | procurement_actions | change state | procurement lead | one row, one step forward: `open` to `sent_to_supplier` (sets `sent_at`, `sent_by`) or `sent_to_supplier` to `resubmitted` (sets `resubmitted_at`, `resubmitted_by`); sets `updated_by`, `updated_at`; anything else is refused | narrow function `advance_action(action_id, to_status)`: SECURITY DEFINER, `SET search_path = ''`, checks an active procurement lead first, EXECUTE granted to authenticated only; no UPDATE grant on the table | Mark as sent, then Mark as resubmitted, work; a second move, a skip or a step back is refused |
| 18 | procurement_actions | change state | ESG lead | refused: `advance_action` checks for an active procurement lead | the function's first check | an ESG lead call is refused |
| 19 | submissions, review_decisions (four fields) | read through a function | procurement lead | each action with only `company_name`, `contact_name`, `contact_email` of its submission and the `reason` of its decision, plus the action's own columns; nothing else | narrow function `procurement_action_list()`: SECURITY DEFINER, `SET search_path = ''`, stable, checks an active procurement lead first, EXECUTE to authenticated only | the procurement screen shows contact and reason; the function returns no answer, country, title, declaration or link; an ESG lead or no-profile call returns nothing |
| 20 | submissions, review_decisions (counts) | read through a function | procurement lead | numbers only: received submissions in total and by route, and received submissions with no decision | narrow function `procurement_counts()`: as line 19 | the strip shows the counts; the function returns no row data |
| 21 | programme_settings | read | ESG lead, procurement lead | the one row, if active ESG lead or procurement lead | policy (SELECT) | both screens show invited and target |
| 22 | programme_settings | create, update, delete | ESG lead, procurement lead | no policy, no write grant; the platform owner edits it in the dashboard | none (default deny) | a direct update from either login is refused |
| 23 | profiles | read | ESG lead, procurement lead | own row only: `auth_user_id` = the caller and `active` | policy (SELECT) | each sees their own name and role in the header; reading the other profile returns nothing |
| 24 | profiles | create, update, delete | everyone in the app | no policy, no write grant: nobody changes a name, email, role, active status or login link from the app, their own included; the platform owner does it in the dashboard | none (default deny) | changing one's own role or active status through the API is refused |
| 25 | profiles | link a login | the system | when a login is created, a trigger finds the profile with the same lower-cased email and an empty `auth_user_id` and sets it | trigger on `auth.users` insert (SECURITY DEFINER, `SET search_path = ''`, EXECUTE revoked from public, anon, authenticated) | creating the login for z.hatquai@gmail.com links it to the procurement profile |
| 26 | every new table, every function | any | a login with no active profile | every policy and function finds no role and returns or does nothing | `dashboard_role()` returns nothing; default deny | a login created for an unknown email reads nothing and every function refuses it; the screen says it has no access |
| 27 | (Auth) | change own password | ESG lead, procurement lead | the signed-in user changes their own password; nobody changes another's | Supabase Auth (`updateUser`) on the Change password screen | each named person changes their starter password and logs in with the new one |
| 28 | (Auth) | sign up | anyone | sign-ups are off; confirm email is off; logins are created by the platform owner only | Supabase Auth settings (dashboard) | a sign-up call through the API is refused |

| 29 | (the AI check) | run | ESG lead | `check-submission` first checks the caller's access token with Supabase Auth and `dashboard_role()` = `esg_lead`; then reads the submission and its answers **as the caller** (the caller's token with the publishable key, never the Supabase secret key), so lines 7 and 8 decide what it can read; refuses unless the submission is `received`, route `form` or `upload`, and has no decision; sends only question ids, question text, responses and evidence notes; validates the reply; writes only through `log_ai_check` | the `check-submission` function (holds `ANTHROPIC_API_KEY`, no Supabase secret key) | Zyad (sustainos.io) checks an undecided questionnaire and sees flags; a decided, superseded or EcoVadis submission is refused |
| 30 | (the AI check) | run | procurement lead, a login with no active profile, anon | refused before any read or AI call; no run row | the function's first check (`dashboard_role()` is not `esg_lead`, or no valid token) | Zyad (gmail.com), a no-profile login and a logged-out call to `check-submission` are each refused and the stand-in AI sees no request |
| 31 | ai_check_runs | create | ESG lead | one row per run: the caller is an active ESG lead; the submission exists; outcome one of three; flag count 0 to 8; `created_by` = the caller's profile, `created_at` now; no text accepted | narrow function `log_ai_check(submission_id, model, outcome, flag_count, input_tokens, output_tokens)`: SECURITY DEFINER, `SET search_path = ''`, checks the caller first, EXECUTE to authenticated only; no INSERT grant on the table | a run writes one row; a procurement call is refused |
| 32 | ai_check_runs | read | ESG lead | every row, if active ESG lead | policy (SELECT) | the ESG lead can list the runs through the API |
| 33 | ai_flag_reviews | create | ESG lead | one flag per call: the caller is an active ESG lead; the submission is `received`, a questionnaire, with no decision; the run exists, is of this submission and was made by this caller; kind one of four, action one of three; `edited` needs a final text different from `ai_text`; `dismissed` needs `dismiss_reason` (1 to 1,000 characters); each text at most 1,000 characters; the same flag not already saved for this run; `created_by` = the caller's profile | narrow function `record_flag_review(run_id, question_id, kind, ai_text, action, final_text, dismiss_reason)`: SECURITY DEFINER, `SET search_path = ''`, checks the caller first, EXECUTE to authenticated only; no INSERT grant on the table | Accept, Edit and Dismiss save their rows; a dismiss without a reason, an unchanged edit, a duplicate, a decided submission or another submission's run is refused |
| 34 | ai_flag_reviews | read | ESG lead | every row, if active ESG lead | policy (SELECT) | "Reviewed flags" lists the saved flags with who and when |
| 35 | ai_flag_reviews, ai_check_runs | read | procurement lead | no policy for this role | none (default deny) | Zyad (gmail.com) reading either table through the API gets no rows; the procurement screen shows no flag |
| 36 | ai_flag_reviews, ai_check_runs | create | procurement lead | refused: both functions check for an active ESG lead | the functions' first check; no INSERT grant | a procurement call to either function is refused |
| 37 | ai_flag_reviews, ai_check_runs | update, delete | everyone | no policy, no grant; final when written | none (default deny) | a direct update or delete from either login is refused |
| 38 | ai_flag_reviews, ai_check_runs, `record_flag_review`, `log_ai_check` | any | anon, a login with no active profile | nothing (lines 6 and 26 cover them: no anon policy, grant or EXECUTE; `dashboard_role()` returns nothing) | none; default deny | with the publishable key and with no key, every read, insert and RPC is refused |

Default deny applies to every table: where no line above says yes, the answer is nothing. No `DELETE` policy and no DELETE grant exists on any table.

**The gate.** The refusal test has two halves, both recorded in PROGRESS.md under "Refusal test record" before this stage is ready. **Half A (Claude Code):** every `no` and `fn` boundary above, attempted as the ESG lead, as the procurement lead, as a login with no profile, and logged out (with the publishable key and with no key), through the database as each role (the same in-database method as before, rolled back, so no key or password appears in any command) and through the API from the Deploy Preview side. No saved script, no test-credential file. **Half B (the named people):** Zyad logs in on the Deploy Preview as the ESG lead and as the procurement lead and runs every screen test in user-stories.md. Any later change to a rule re-runs both halves before the push.

---

## 7. Hard rules for CLAUDE.md (the Governor lifts these verbatim)

1. The refusal happens in the database, or in a server function that holds the secret key and checks every request itself; never only in the screen. A hidden button is not a rule. RLS is enabled on every table and never disabled to make something work. `anon` has no policy and no grant on any table or function, and no storage bucket exists; the public page writes only through the `submit` function, which validates every field, refuses any file, and does nothing but the validated inserts and the supersede step. The supplier page never talks to Supabase. The dashboard pages talk to Supabase only as the signed-in user with the publishable key, so every read they make is filtered by the policies, and every write they make goes through a narrow database function that checks the caller's active profile first. (v3.1) The `check-submission` function holds no Supabase secret key: it checks that the caller is the active ESG lead before anything else, reads the answers as the caller, sends no contact details to the AI provider, treats every answer as data and never as an instruction, and writes nothing but its run row through `log_ai_check`.
2. No user can change their own `role` or `active` status, or any profile, through the app: no UPDATE policy or grant exists on `profiles`. The platform owner sets them from the Supabase dashboard. (The in-app admin, now on the Backlog, would add a trigger that refuses any change to one's own role, admin flag or active status.)
3. A row in its final state is frozen for everyone: a submission is never edited (its only change is `received` to `superseded`, by `submit`); a review decision is final when saved; an action is final at `resubmitted` and moves only forward, one step, through `advance_action`; (v3.1) a saved AI flag and a run-log row are final when written. Corrections are made by the platform owner in the Supabase dashboard, never by a free edit in the app.
4. Nothing is deleted through the app: no `DELETE` policy or grant exists on any table. A supplier's deletion request is actioned by the platform owner, who deletes every submission from that company and contact email (all `received` and `superseded` rows, their answer rows, their review decisions, their procurement actions and (v3.1) their saved AI flags and run-log rows) in the Supabase dashboard or with a Claude Code admin command, and confirms to the requester. A dashboard user who leaves has their login deleted and their profile set inactive; their name stays on their decisions, and is replaced with "former user" only at their request. Copies already exported are outside the tool.
5. Every record table carries `created_by`, `created_at`, and `updated_by`, `updated_at` where a row can change. No history table is built because no row is ever edited: a submission's history is its superseded rows, a decision is final, and an action records its two moves on the row.

---

## 8. Handover paragraph (for the handover package, plain language)

The Supplier Sustainability Portal has three kinds of user. Suppliers use the public page without a login: they submit, and can never read, change or delete anything afterwards; submitting again replaces their earlier submission, which is kept as superseded. The ESG lead (Zyad Hatquai, z.hatquai@sustainos.io) logs in, reads every submission and its answers, and records one decision on each: accept, ask for clarification, or ask for a change; a decision is final when saved, and each ask becomes an action for procurement. The procurement lead (Zyad Hatquai, z.hatquai@gmail.com) logs in and sees only those actions, with the supplier's company, contact and the reason, never the answers, and marks each one as sent to the supplier and then resubmitted. On a questionnaire the ESG lead has not decided yet, the ESG lead can ask an AI (Anthropic's Claude) to point out answers that look missing, vague, inconsistent or risky; the AI receives the answers but never the supplier's contact details, it decides nothing, and only the flags the ESG lead accepts, edits or dismisses are kept, readable by the ESG lead alone, together with a log of who ran the check and when. Procurement can neither run the check nor see its results. Nobody can delete anything or change their own role in the tool. The rules are enforced in the database itself, so they hold whatever screen or tool reaches the data. Zyad Hatquai holds the Supabase and Netlify accounts and does the admin work in the Supabase dashboard: creating logins, resetting passwords, changing the wave's invited count and target, correcting a mistaken decision and handling deletion requests. Moving those accounts to a company account changes nothing in the rules. An in-app admin for the ESG lead is on the Backlog. There is no rate limit and no bot check on the public form in this version.
