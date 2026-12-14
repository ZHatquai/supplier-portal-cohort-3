# User Stories: Supplier Sustainability Portal

**Written against:** product-spec.md v3.1 · supabase-setup.md as of 09 December 2026 (full run, updated for v3.1 on 14 December 2026: the AI check stories and refusals 18 to 23)
**Date:** 14 December 2026
**Author:** Zyad Hatquai
**Status:** Confirmed
**Population pattern:** P1 public, stays anonymous (as in access-matrix.md)
**Companion file:** access-matrix.md (every story below cites exactly one cell of it: `[table · action · role]`, one of the seven actions; a story that needs two cells is two stories)

> Read by the Project Governor (Iteration Mode) and by Claude Code when it builds the login and the access rules together. Each acceptance line is a screen test or an API test: the named person does the thing and sees the result. Stories whose cell is `no` are refusal tests and are as important as the others. The anonymous visitor's stories are the short run's, unchanged.

---

## The people

| Role | Named first holder | Layer | Opens |
|---|---|---|---|
| anon, the public visitor | no name | outside the login | the supplier page: the A Path short entry, the form, the upload, the review and confirm screen; About; the dashboard's Log in screen only |
| ESG lead | Zyad Hatquai, z.hatquai@sustainos.io | business | Log in, Change password, ESG lead review |
| procurement lead | Zyad Hatquai, z.hatquai@gmail.com | business | Log in, Change password, Procurement actions |
| platform owner | Zyad Hatquai (own Supabase and Netlify accounts) | outside the app | Supabase and Netlify dashboards |

No in-app admin. The ESG lead as in-app admin is on the Backlog (later list).

---

## Stories by role and screen

### anon: the supplier page (section 04)

- **As a visitor, I record a short entry on the EcoVadis route, so that The Corporate knows which suppliers hold a scorecard.** `[submissions · create · anon]`
  Acceptance: a visitor presses Yes, enters company name, contact name and email, presses Save and continue; the page sends it to `submit`; one `submissions` row exists with route `ecovadis`, status `received` and no answer rows; the confirmation reads "One step left" with Go to EcoVadis as the single action and the saved date.
- **As a visitor, I submit the completed questionnaire through the form, so that The Corporate receives my answers.** `[submissions · create · anon]`
  Acceptance: a visitor fills the form, reviews, confirms; `submit` validates every field; one `submissions` row exists with route `form` and status `received`.
- **As a visitor, I submit the answers of the questionnaire, so that each answer is stored with its question.** `[submission_answers · create · anon]`
  Acceptance: after the same confirmation, 30 `submission_answers` rows exist for that submission, one per question id.
- **As a visitor, I upload the filled workbook, check the answers it fills in and confirm, so that my confirmed answers are submitted without retyping them.** `[submissions · create · anon]`
  Acceptance: a visitor uploads the workbook, reviews and corrects the extracted answers, confirms; one `submissions` row exists with route `upload` and `file_path` empty, and no file exists in Supabase storage.
- **As a visitor, I submit again with the same company name and contact email, so that my newer submission replaces the older one.** `[submissions · change state · anon]` (= no for the visitor; `submit` does it)
  Acceptance: the earlier row becomes `superseded` and the new row is `received`; the visitor has no edit screen.
- **As a visitor, I cannot read any submission, mine included, so that nothing leaks.** `[submissions · read · anon]` (= no)
  Acceptance: a direct read from the browser or the API returns a permission error; no supplier screen shows a stored record.
- **As a visitor, I cannot read any answer, so that nothing leaks.** `[submission_answers · read · anon]` (= no)
  Acceptance: a direct read of the answers returns a permission error.
- **As a visitor, I cannot edit a submission; I submit again instead.** `[submissions · update · anon]` (= no)
  Acceptance: no edit screen exists; a direct update is refused.
- **As a visitor, I cannot delete a submission.** `[submissions · delete · anon]` (= no)
  Acceptance: no delete works from any account through the API.
- **As a visitor, I cannot get a file stored, so that no workbook is kept.** `[storage · any · everyone]` (= no; no bucket exists)
  Acceptance: listing buckets finds nothing; a request to `submit` that carries a file is refused and saves nothing.

### anon: the dashboard address

- **As a visitor, I cannot read any decision, so that The Corporate's review stays internal.** `[review_decisions · read · anon]` (= no)
  Acceptance: opening `/dashboard/review.html` without a login shows only the Log in screen; a direct read of `review_decisions` with the publishable key returns a permission error.
- **As a visitor, I cannot read any action.** `[procurement_actions · read · anon]` (= no)
  Acceptance: opening `/dashboard/actions.html` without a login shows only the Log in screen; a direct read returns a permission error.
- **As a visitor, I cannot read the wave settings.** `[programme_settings · read · anon]` (= no)
  Acceptance: a direct read returns a permission error.
- **As a visitor, I cannot read any profile, so that the dashboard users' emails do not leak.** `[profiles · read · anon]` (= no)
  Acceptance: a direct read returns a permission error.
- **As a visitor, I cannot record a decision.** `[review_decisions · create · anon]` (= no)
  Acceptance: calling `record_decision` with the publishable key and no login is refused.
- **As a visitor, I cannot create an account, so that only the people The Corporate names can log in.** `[profiles · create · anon]` (= no)
  Acceptance: the Log in screen has no sign-up link; a sign-up call through the API is refused (sign-ups off).

### ESG lead: Log in and Change password

- **As the ESG lead, I log in with my email and password, so that I reach the review screen.** `[profiles · read · ESG lead]` (own)
  Acceptance: Zyad logs in as z.hatquai@sustainos.io, lands on the review screen, and the header shows "Zyad Hatquai, ESG lead"; reading the procurement profile through the API returns nothing.
- **As the ESG lead, I change my own starter password, so that only I know it.** `[profiles · change own password · ESG lead]`
  Acceptance: Zyad (sustainos.io) changes the password on the Change password screen, logs out and logs in with the new one.
- **As the ESG lead, I cannot change my own role or active status, so that access stays where the platform owner set it.** `[profiles · update · ESG lead]` (= no)
  Acceptance: an update to the own profile's `role` or `active` through the API is refused; no screen offers it.

### ESG lead: the review screen

- **As the ESG lead, I see every received submission with its coverage, queue, flags and matrix, so that I know where to look first.** `[submissions · read · ESG lead]`
  Acceptance: Zyad (sustainos.io) opens the review screen and sees every received questionnaire and EcoVadis submission, the queue ordered Act now, Review, Develop, Keep, and the coverage against the settings.
- **As the ESG lead, I open a supplier and read their answers, so that I can decide on facts.** `[submission_answers · read · ESG lead]`
  Acceptance: opening a queue row shows the supplier's 30 answers with question text and notes.
- **As the ESG lead, I see the wave's invited count and target, so that coverage is measured against the real wave.** `[programme_settings · read · ESG lead]`
  Acceptance: the coverage panel reads "[n] of 50 invited" and the gap to 43, as seeded.
- **As the ESG lead, I record a decision on a received submission (Accept, Ask clarification or Ask for change, with a reason for the asks), so that the review is on record.** `[review_decisions · create · ESG lead]` (fn `record_decision`)
  Acceptance: Zyad accepts one supplier and asks another for a change with a reason; both leave the queue and show in Decided with "Zyad Hatquai" and the date; Ask clarification with an empty reason is blocked.
- **As the ESG lead, my ask passes an action to procurement in the same step, so that nothing is lost between us.** `[procurement_actions · create · ESG lead]` (fn `record_decision`)
  Acceptance: after the ask, one action with status Open exists for that supplier; if the save fails, neither the decision nor the action exists.
- **As the ESG lead, I see every decision, so that I know what has been decided and by whom.** `[review_decisions · read · ESG lead]`
  Acceptance: the Decided list shows every decision, its reason, who decided and when.
- **As the ESG lead, I see each action's status, so that I know what procurement has done.** `[procurement_actions · read · ESG lead]`
  Acceptance: an ask shows Open, then Sent to supplier after procurement marks it.
- **As the ESG lead, I cannot change or delete a decision once saved, so that the record is honest.** `[review_decisions · update · ESG lead]` (= no)
  Acceptance: a decided supplier shows its decision and no buttons; a direct update or delete is refused; a second `record_decision` on the same submission is refused.
- **As the ESG lead, I cannot decide on a superseded submission, so that every decision is on the supplier's latest answers.** `[review_decisions · create · ESG lead]` (= refused case of fn)
  Acceptance: calling `record_decision` for a superseded submission is refused and saves nothing.
- **As the ESG lead, I cannot move an action, so that procurement's record is procurement's.** `[procurement_actions · change state · ESG lead]` (= no)
  Acceptance: the review screen has no status buttons; calling `advance_action` as the ESG lead is refused.
- **As the ESG lead, I cannot edit or delete a submission.** `[submissions · update · ESG lead]` (= no)
  Acceptance: no edit control exists; a direct update or delete is refused.
- **As the ESG lead, I cannot change the wave settings in the tool.** `[programme_settings · update · ESG lead]` (= no)
  Acceptance: no settings screen exists; a direct update is refused; the platform owner changes them in the dashboard.

### ESG lead: the AI check on the review screen (v3.1)

- **As the ESG lead, I run Check with AI on an undecided questionnaire supplier, so that I see what may need a question before I decide.** `[the AI check · run · ESG lead]` (fn `check-submission`)
  Acceptance: Zyad (sustainos.io) opens an undecided questionnaire supplier, clicks Check with AI, and sees at most 8 suggestions, each with the question, the kind as a word, a why sentence quoting the answer and a question to the supplier, or "Nothing to flag in this submission."; the button does not show on EcoVadis or decided suppliers; a direct call for a decided or superseded submission is refused.
- **As the ESG lead, I accept, edit or dismiss each suggestion, so that only what I stand behind is kept.** `[ai_flag_reviews · create · ESG lead]` (fn `record_flag_review`)
  Acceptance: Accept saves the flag as written; Edit saves the changed text; Dismiss needs a reason and saves it; each shows its state and date; a suggestion nobody acts on is not saved.
- **As the ESG lead, my accepted and edited flags prefill the reason of an ask, so that I do not type them twice.** `[review_decisions · create · ESG lead]` (fn `record_decision`, unchanged)
  Acceptance: after two accepted flags, choosing Ask clarification fills the Reason box with their texts; Zyad changes a word and saves; the decision holds the changed text.
- **As the ESG lead, I see the flags I reviewed earlier on this supplier.** `[ai_flag_reviews · read · ESG lead]`
  Acceptance: "Reviewed flags" lists every saved flag with the AI's text, the final text, the action, the reason for a dismissal, who and when.
- **As the ESG lead, I can see that each run is logged, so that the use of the AI is on record.** `[ai_check_runs · read · ESG lead]`
  Acceptance: each click adds one run row (who, when, which submission, model, outcome, flag count) readable through the API; the row holds no AI or supplier text.
- **As the ESG lead, I cannot change or delete a saved flag or a run row.** `[ai_flag_reviews · update · ESG lead]` (= no)
  Acceptance: a saved flag shows no buttons; a direct update or delete on either table is refused.

### procurement lead: Log in and Change password

- **As the procurement lead, I log in with my email and password, so that I reach the actions screen.** `[profiles · read · procurement lead]` (own)
  Acceptance: Zyad logs in as z.hatquai@gmail.com, lands on the actions screen, and the header shows "Zyad Hatquai, procurement lead"; reading the ESG lead profile through the API returns nothing.
- **As the procurement lead, I change my own starter password.** `[profiles · change own password · procurement lead]`
  Acceptance: Zyad (gmail.com) changes the password and logs in with the new one.
- **As the procurement lead, I cannot change my own role, so that I cannot give myself the ESG lead's view.** `[profiles · update · procurement lead]` (= no)
  Acceptance: an update to the own profile's `role` through the API is refused.

### procurement lead: the actions screen

- **As the procurement lead, I see every action with the supplier's company, contact and the reason, so that I can carry it back to the supplier.** `[procurement_actions · read · procurement lead]`
  Acceptance: Zyad (gmail.com) opens the actions screen and sees each action with company name, contact name and email, the reason, the date passed on and the status (through `procurement_action_list`).
- **As the procurement lead, I see the counts and the wave, so that I know how many suppliers are still with the ESG lead.** `[programme_settings · read · procurement lead]`
  Acceptance: the strip shows actions open, awaiting ESG lead decision and "[n] of 50" with target 43.
- **As the procurement lead, I mark an action as sent to the supplier, and later as resubmitted, so that the hand-off is tracked.** `[procurement_actions · change state · procurement lead]` (fn `advance_action`)
  Acceptance: Mark as sent to supplier changes Open to Sent to supplier with today's date; Mark as resubmitted changes it to Resubmitted; a resubmitted row has no button.
- **As the procurement lead, I cannot skip, repeat or undo a step, so that the status is honest.** `[procurement_actions · update · procurement lead]` (= no)
  Acceptance: calling `advance_action` from Open straight to Resubmitted, again on a resubmitted action, or back to Open is refused and changes nothing; a direct update is refused.
- **As the procurement lead, I cannot read a supplier's answers, so that the answers stay with the ESG lead.** `[submission_answers · read · procurement lead]` (= no)
  Acceptance: a direct read of `submission_answers` returns no rows; no answer appears anywhere on the actions screen.
- **As the procurement lead, I cannot read the submissions table, so that country, title, declaration and EcoVadis link stay hidden.** `[submissions · read · procurement lead]` (= no)
  Acceptance: a direct read of `submissions` returns no rows; `procurement_action_list` returns only company name, contact name, contact email and the reason.
- **As the procurement lead, I cannot read the decisions table directly.** `[review_decisions · read · procurement lead]` (= no)
  Acceptance: a direct read of `review_decisions` returns no rows.
- **As the procurement lead, I cannot record a decision.** `[review_decisions · create · procurement lead]` (= no)
  Acceptance: the actions screen has no decision buttons; calling `record_decision` is refused.
- **As the procurement lead, I cannot delete an action.** `[procurement_actions · delete · procurement lead]` (= no)
  Acceptance: no delete control; a direct delete is refused.

- **As the procurement lead, I cannot run the AI check, so that the answers it reads stay with the ESG lead.** `[the AI check · run · procurement lead]` (= no)
  Acceptance: the actions screen has no Check with AI button; a call to `check-submission` with Zyad's gmail.com login is refused and no run row is written.
- **As the procurement lead, I cannot read a saved AI flag or the run log, because flags quote the supplier's answers.** `[ai_flag_reviews · read · procurement lead]` (= no)
  Acceptance: direct reads of `ai_flag_reviews` and `ai_check_runs` return no rows; no flag appears anywhere on the actions screen; calling `record_flag_review` or `log_ai_check` is refused.

### a login with no profile (or a deactivated one)

- **As someone with a login whose email has no active profile, I reach nothing, so that a stray or old account is harmless.** `[every new table · read · no role]` (= no)
  Acceptance: after logging in, the screen shows "This account has no access to the dashboard." and signs out; every direct read returns nothing and every function refuses.

### platform owner: the Supabase dashboard (outside the app)

- **As the platform owner, I create the two logins and hand over starter passwords, so that the named people can log in.**
  Acceptance: Zyad creates z.hatquai@sustainos.io and z.hatquai@gmail.com in Authentication with starter passwords (never written in any file); the trigger links each to its seeded profile.
- **As the platform owner, I reset a forgotten password, deactivate a leaver, edit the wave settings, correct a mistaken decision and carry out deletion requests, so that the tool can be run without an admin screen.**
  Acceptance: each is done in the Supabase dashboard or with a Claude Code admin command; none is a button in the tool. Outside the app and outside the matrix.

---

## Stories that are refusals (collected)

The screen and API test list once the login and the rules are on. One line per `no` in the matrix.

| # | Who | Tries | Result | Cell |
|---|---|---|---|---|
| 1 | a logged-out visitor | read any submission or answer | permission error | submissions · read · anon; submission_answers · read · anon |
| 2 | a logged-out visitor | insert, update or delete any row directly | refused; only `submit` writes | submissions · create · anon (direct) |
| 3 | a logged-out visitor | list buckets, or send a file to `submit` | nothing found; the file request is refused | storage · any · everyone |
| 4 | a logged-out visitor | open a dashboard page, read decisions, actions, settings or profiles | Log in screen only; permission errors | review_decisions · read · anon; procurement_actions · read · anon; programme_settings · read · anon; profiles · read · anon |
| 5 | a logged-out visitor | call `record_decision`, `advance_action`, `procurement_action_list` or `procurement_counts` | refused | review_decisions · create · anon |
| 6 | a logged-out visitor | sign up | refused | profiles · create · anon |
| 7 | Zyad as ESG lead | change or delete a saved decision; decide twice; decide on a superseded submission | refused, nothing changes | review_decisions · update · ESG lead |
| 8 | Zyad as ESG lead | move an action | refused | procurement_actions · change state · ESG lead |
| 9 | Zyad as ESG lead | edit or delete a submission; edit the wave settings | refused | submissions · update · ESG lead; programme_settings · update · ESG lead |
| 10 | Zyad as ESG lead | change own role or active status; read the other profile | refused; nothing returned | profiles · update · ESG lead |
| 11 | Zyad as procurement lead | read submissions, answers or decisions directly | no rows | submissions · read · procurement lead; submission_answers · read · procurement lead; review_decisions · read · procurement lead |
| 12 | Zyad as procurement lead | record a decision | refused | review_decisions · create · procurement lead |
| 13 | Zyad as procurement lead | skip, repeat or undo an action step; update or delete an action | refused | procurement_actions · update · procurement lead; procurement_actions · delete · procurement lead |
| 14 | Zyad as procurement lead | change own role; read the other profile | refused; nothing returned | profiles · update · procurement lead |
| 15 | a login with no active profile | read any table or call any function | nothing; "no access" on screen | every new table · read · no role |
| 16 | anyone | delete any row | no delete anywhere | every table · delete · everyone |
| 17 | anyone | change another person's password | not possible; only own, on the Change password screen | profiles · change own password |
| 18 | a logged-out visitor | call `check-submission`, read `ai_flag_reviews` or `ai_check_runs`, call `record_flag_review` or `log_ai_check` | refused; no AI call, no row | the AI check · run · anon; ai_flag_reviews · read · anon; ai_check_runs · read · anon |
| 19 | Zyad as procurement lead | run the AI check | refused before any read or AI call; no run row | the AI check · run · procurement lead |
| 20 | Zyad as procurement lead | read saved flags or the run log; save a flag or a run | no rows; refused | ai_flag_reviews · read · procurement lead; ai_check_runs · read · procurement lead; ai_flag_reviews · create · procurement lead |
| 21 | a login with no active profile | run the AI check, read or save flags or runs | refused; nothing | the AI check · run · no role |
| 22 | Zyad as ESG lead | run the check on a decided, superseded or EcoVadis submission; save a flag on a decided submission, without a dismissal reason, unchanged as an edit, or twice | refused, nothing saved | the AI check · run · ESG lead (refused cases); ai_flag_reviews · create · ESG lead (refused cases) |
| 23 | Zyad as ESG lead | change or delete a saved flag or a run row | refused | ai_flag_reviews · update · ESG lead; ai_check_runs · update · ESG lead |

---

## Later list (not this version)

- **The ESG lead as in-app admin** (builder, 07 December 2026; moved to the Backlog on 14 December 2026, when v3.1 became the AI check): add users as ESG lead or procurement lead, reset passwords, and the rest of the admin list the builder confirms in that change (for example deactivate and reactivate a user, edit the wave settings, withdraw a wrong decision, replace a departed user's name). Needs the `is_admin` flag, the admin column of the matrix, a server function holding the secret key for the Auth admin actions, and the trigger that refuses a change to one's own role, admin flag or active status.
- Withdrawing or changing a review decision in the tool (today: the platform owner, in the dashboard).
- A stored score, once the scoring is validated; reading an EcoVadis scorecard to fill in the questionnaire; procurement checks the EcoVadis links (spec Section 12).
- A bot check on the public form (spec Section 15).
- Draft a follow-up email to the supplier from the ESG lead's ask (builder, 14 December 2026).
