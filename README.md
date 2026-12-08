# Supplier Sustainability Portal

A public web page where The Corporate's Tier 1 suppliers learn about the supply chain
sustainability programme and act on it on the page itself: record an EcoVadis scorecard
(the A Path) or answer The Corporate's questionnaire by form or by uploading the filled
Excel workbook (the B Path). Version 3.0, in progress, adds a dashboard behind a login,
where The Corporate's ESG lead reviews the answers and the procurement lead follows up
with suppliers.

**Where it stands** (same values as the top of PROGRESS.md)
- Live: v2.1 at https://supplier-portal-cohort-3.netlify.app/ · Being built: v3.0 (the
  dashboard) on branch `claude/determined-johnson-savqhc` · Stage: business logic and
  database, moving to login and access rules
- Owner: Zyad Hatquai, who holds the GitHub, Netlify and Supabase accounts
- Built with the SustainOS AI Lab system: an AI coding assistant (Claude Code) builds
  from a written spec and a fixed set of rules; a person approves every plan and every
  merge. The mock company "The Corporate" is a teaching case.

## Start here

1. This README, for the map.
2. `docs/product-spec.md` — what the tool is meant to do. The source of truth.
3. `PROGRESS.md` — what exists right now, what is left, and where the last session stopped.
4. `docs/access-matrix.md` — who may see and change which records.
5. `docs/checks.md` — how we prove it works.

## Where things are

| File | What it is | Written by | Changes when |
|------|-----------|------------|--------------|
| `README.md` | This map, for people | Project Governor, kept current by Claude Code | A file, screen, role or stage changes |
| `docs/intent.md`, `docs/intent-[date].md` | Why the tool exists and why each change was asked for, in the requester's words. One note per change; old notes are kept | The builder, with the Tool Architect | A new note per change |
| `docs/product-spec.md` | What to build: screens, fields, rules, who uses it, what is out of scope. Now v3.0 | Tool Architect (an interview skill) | The tool's scope changes (version goes up) |
| `CLAUDE.md` | The rules the AI assistant follows in every session. Read it to see what it may and may not do | Project Governor | The stack or a rule changes |
| `PROGRESS.md` | The live state: what is built, what is left, decisions, known issues, check results, the plan for the current session | Claude Code, at every save point | Every session |
| `docs/checks.md` | The acceptance checks: each row is a test with an expected result and who performs it. Still written against v2.1 until the Governor runs for v3.0 | Project Governor, from the spec | Only when the spec changes; results column at every run |
| `docs/access-matrix.md` | Who may do what to each record: one column per role, one row per action. `no` cells are refusals that get tested | Access Architect | Roles or permissions change |
| `docs/user-stories.md` | Each role and screen in plain language; the reason behind each rule in the matrix | Access Architect | Roles or screens change |
| `docs/supabase-setup.md` | The database as it really is: tables, fields, rules per table, login settings, migrations | Claude Code, at every save point that touches the database | Every database change |
| `supabase/migrations/` | Every database change as a dated SQL file, in order | Claude Code | Every database change |
| `.claude/settings.json` | Makes the assistant start every session in plan mode (it proposes, a person approves, then it builds) | Project Governor | Rarely |
| `.claude/skills/the-corporate-brand/` | The Corporate's brand rules (colours, fonts, logo) the assistant applies | Brand Translator | The brand changes |
| `site/` | The supplier page and the About page (plain HTML, CSS and JavaScript) | Claude Code | Every build |
| `netlify/functions/` | Server-side code: `parse-workbook` reads an uploaded workbook in memory and stores nothing; `submit` checks every answer and saves it. Keys stay here, never in the browser | Claude Code | With the form |
| `fixtures/` | Test files: made-up workbooks with known answers, and the mock Wave 1 seed (28 suppliers on @example.com) | Claude Code | With the data model |
| `reference/` | Source material: the original questionnaire workbook and the two Week 4 dashboard mock-ups the v3.0 screens follow | The builder | Rarely |
| `tools/` | Helper scripts: generate the question list from the workbook, build the fixtures, export the answers as CSV (read only) | Claude Code | Rarely |
| `netlify.toml` | How Netlify publishes the site (`site/`) and the functions | Claude Code | The stack changes |

Nothing secret is in this repo. Keys live in Netlify's environment settings and in
Supabase; `docs/supabase-setup.md` names them, never their values.

## How a change travels

1. Someone writes down the idea in their own words (an intent note in `docs/`).
2. **Tool Architect** turns it into a new version of `docs/product-spec.md`.
3. **Access Architect** updates who may do what: `docs/access-matrix.md` and
   `docs/user-stories.md`.
4. **Project Governor** rewrites the rules (`CLAUDE.md`), adds the work to
   `PROGRESS.md`, and regenerates `docs/checks.md` and this README.
5. Claude Code proposes a plan; a person approves it; it builds on a separate branch,
   never on `main`.
6. Claude Code runs its checks; the **verifier** (a second assistant with fresh eyes)
   re-runs them; the **reviewer** reads the branch for security problems.
7. A person performs their own checks on the preview site and merges the pull request
   on GitHub. `main` is what is live.

A **fix** (the tool does not yet do what the spec says) skips steps 1 to 4. A
**change** (the tool should do something the spec does not say) starts at step 1.
For v3.0, steps 1 to 3 are done (7 December 2026); step 4 is next.

## Words used in this repo

- **Tier 1 / 2 / 3** — how much the tool needs. Tier 1: no database. Tier 2: a database,
  no login (v2.1). Tier 3: a database and a login (v3.0).
- **D1 / D2 / D3** (data model, in the spec) — D1: the content is written into the
  code. D2: data lives only while the browser tab is open. D3: data is saved in a
  database (Supabase). This tool is D3.
- **A1 / A2 / A3** (access model) — A1: public, no login. A2: login, everyone sees the
  same. A3: login with roles that see or do different things. v3.0 is A3: suppliers
  stay public, two named people log in.
- **A Path / B Path** — the supplier's two routes: A, they already have an EcoVadis
  scorecard; B, they answer the questionnaire here.
- **Arms** — optional capabilities (AI, email, export, scheduled jobs). This tool has
  none: no email is sent, and the CSV export is a script in `tools/`, outside the tool.
- **P1** (population pattern, in the access matrix) — the public submits without an
  account, forever; only The Corporate's people log in.
- **Roles** — ESG lead (reviews submissions), procurement lead (follows up with
  suppliers), platform owner (runs the Supabase and Netlify accounts; no screen in the
  tool). `anon` is anyone who is not logged in: here, a supplier, who may only submit
  through the `submit` function and never reads anything back.
- **D1, S1, R1, N1 in docs/checks.md** — check row numbers, not the data model: D = data
  check, S = screen check, R = refusal check (someone tries something they must not be
  able to do, and it must fail), N = a system row (netlify.toml).
- **RLS (row-level security)** — the database's own rules on each table; they decide
  which rows a person can read or change, whatever the app does.
- **Fixture data** — made-up records used before real data is allowed on a screen.
- **Save point** — the moment Claude Code updates PROGRESS.md and pushes the branch,
  after every piece of work.
- **Pause** — a session stopped mid-work: the resume steps are in PROGRESS.md ("Notes
  for next session") and at the top of the draft pull request.
- **Plan mode** — the assistant reads and proposes before it changes anything.
- **Deploy Preview** — the temporary copy of the site Netlify builds for a branch,
  where a person checks a change before it goes live.

## Run it locally

```
npx serve site
```
This shows the page. Submitting needs the Netlify functions and the Supabase
environment variables named in `docs/supabase-setup.md` (`netlify dev`); ask the owner
for access.

## Who to ask

Zyad Hatquai, the builder and platform owner.
