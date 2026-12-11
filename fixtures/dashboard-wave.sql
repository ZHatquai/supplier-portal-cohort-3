-- dashboard-wave.sql: the v3.0 dashboard fixture for checks D22, D23 and D24 (docs/checks.md).
-- Made-up suppliers, every contact on @example.com, every company name starting "FX ". Never served.
-- Run in the Supabase SQL editor or through the Supabase connector, then open the review screen as the ESG lead.
-- It sits on top of whatever is already in the tables: compare the FX rows only. The clean-up block at the end removes them.
-- The SQL editor bypasses RLS; no rule, grant or policy changes. Nothing here is a score: the quadrant is worked out
-- on screen (site/dashboard/review.js, the MATRIX block) and never stored.
--
-- Scored questions: exposure S3-2, S4-2, S6-1 (exposed at 1 or more Yes); management S2-4, S7-1, S7-2, S7-4 Yes,
-- plus S2-3 holding a number (managed at 3 or more). Blank = Not answered, no point.
--
-- EXPECTED (queue order on the review screen, among the FX rows)
--   1 FX Act Two     exposure 2 (S3-2, S4-2)        management 1 (S2-4)                          Act now
--   2 FX Act One     exposure 1 (S3-2)              management 2 (S2-4, S7-1; S2-3 "approx 5" is not a number)   Act now
--   3 FX Review      exposure 1 (S4-2)              management 4 (S2-4, S7-1, S7-2, S2-3 12345)  Review
--   4 FX Develop     exposure 0 (all blank)         management 0 (all blank)                     Develop
--   5 FX Keep        exposure 0 (S3-2 No)           management 3 (S2-4, S7-1, S7-4)              Keep
--   FX Old Act       superseded: never on the screen
--   FX Eco           route ecovadis: in the EcoVadis list, not scored
-- EXPECTED flags (FX rows only): S3-2 PFAS 2 (2 in Act now, 0 other); S4-2 water stress 2 (1 in Act now, 1 other);
--   S6-1 protected area 0. Base: 5 questionnaire suppliers.
-- EXPECTED coverage (FX rows only, programme_settings at 50 invited, target 43): 6 submitted (5 questionnaire, 1 EcoVadis).

begin;

insert into public.submissions (id, route, company_name, company_country, contact_name, contact_email, company_key, status,
                                declaration_confirmed, declaration_name, declaration_date, reading_status)
values
  ('f1000000-0000-4000-8000-000000000001', 'form',   'FX Act Two', 'Germany', 'Fixture One',   'fx1@example.com', 'fx act two|fx1@example.com', 'received',   true, 'Fixture One',   current_date, 'not_applicable'),
  ('f1000000-0000-4000-8000-000000000002', 'upload', 'FX Act One', 'France',  'Fixture Two',   'fx2@example.com', 'fx act one|fx2@example.com', 'received',   true, 'Fixture Two',   current_date, 'read'),
  ('f1000000-0000-4000-8000-000000000003', 'form',   'FX Review',  'Italy',   'Fixture Three', 'fx3@example.com', 'fx review|fx3@example.com',  'received',   true, 'Fixture Three', current_date, 'not_applicable'),
  ('f1000000-0000-4000-8000-000000000004', 'form',   'FX Develop', 'Spain',   'Fixture Four',  'fx4@example.com', 'fx develop|fx4@example.com', 'received',   true, 'Fixture Four',  current_date, 'not_applicable'),
  ('f1000000-0000-4000-8000-000000000005', 'form',   'FX Keep',    'Austria', 'Fixture Five',  'fx5@example.com', 'fx keep|fx5@example.com',    'received',   true, 'Fixture Five',  current_date, 'not_applicable'),
  ('f1000000-0000-4000-8000-000000000006', 'form',   'FX Old Act', 'Poland',  'Fixture Six',   'fx6@example.com', 'fx old act|fx6@example.com', 'superseded', true, 'Fixture Six',   current_date, 'not_applicable');

insert into public.submissions (id, route, company_name, company_country, contact_name, contact_email, company_key, status, ecovadis_link)
values ('f1000000-0000-4000-8000-000000000007', 'ecovadis', 'FX Eco', 'Netherlands', 'Fixture Seven', 'fx7@example.com', 'fx eco|fx7@example.com', 'received', 'https://ecovadis.example.com/fx-eco');

insert into public.submission_answers (submission_id, question_id, response) values
  ('f1000000-0000-4000-8000-000000000001', 'S3-2', 'Yes'), ('f1000000-0000-4000-8000-000000000001', 'S4-2', 'Yes'),
  ('f1000000-0000-4000-8000-000000000001', 'S6-1', 'No'),  ('f1000000-0000-4000-8000-000000000001', 'S2-4', 'Yes'),
  ('f1000000-0000-4000-8000-000000000002', 'S3-2', 'Yes'), ('f1000000-0000-4000-8000-000000000002', 'S2-3', 'approx 5'),
  ('f1000000-0000-4000-8000-000000000002', 'S2-4', 'Yes'), ('f1000000-0000-4000-8000-000000000002', 'S7-1', 'Yes'),
  ('f1000000-0000-4000-8000-000000000003', 'S4-2', 'Yes'), ('f1000000-0000-4000-8000-000000000003', 'S2-4', 'Yes'),
  ('f1000000-0000-4000-8000-000000000003', 'S7-1', 'Yes'), ('f1000000-0000-4000-8000-000000000003', 'S7-2', 'Yes'),
  ('f1000000-0000-4000-8000-000000000003', 'S2-3', '12345'),
  ('f1000000-0000-4000-8000-000000000005', 'S3-2', 'No'),  ('f1000000-0000-4000-8000-000000000005', 'S2-4', 'Yes'),
  ('f1000000-0000-4000-8000-000000000005', 'S7-1', 'Yes'), ('f1000000-0000-4000-8000-000000000005', 'S7-4', 'Yes'),
  ('f1000000-0000-4000-8000-000000000006', 'S3-2', 'Yes'), ('f1000000-0000-4000-8000-000000000006', 'S4-2', 'Yes');

commit;

-- CLEAN-UP (run after the checks; removes the FX rows and anything recorded on them)
-- begin;
-- delete from public.procurement_actions where submission_id::text like 'f1000000-%';
-- delete from public.review_decisions   where submission_id::text like 'f1000000-%';
-- delete from public.submission_answers where submission_id::text like 'f1000000-%';
-- delete from public.submissions        where id::text like 'f1000000-%';
-- commit;
