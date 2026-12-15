-- v3.1: the AI check. ai_check_runs (the run log), ai_flag_reviews (flags the ESG lead acted on),
-- log_ai_check and record_flag_review. Rules from docs/access-matrix.md Section 6 (lines 29 to 38). Additive only.

create table public.ai_check_runs (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id),
  model text not null check (char_length(model) between 1 and 100),
  outcome text not null check (outcome in ('flags', 'nothing_to_flag', 'failed')),
  flag_count smallint not null check (flag_count between 0 and 8),
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint outcome_matches_count check (
    (outcome = 'flags' and flag_count >= 1) or (outcome <> 'flags' and flag_count = 0)
  )
);

create table public.ai_flag_reviews (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id),
  run_id uuid not null references public.ai_check_runs (id),
  question_id text not null check (question_id ~ '^S[1-7]-[0-9]$'),
  kind text not null check (kind in ('missing', 'vague', 'inconsistent', 'risky')),
  ai_text text not null check (char_length(ai_text) between 1 and 1000),
  final_text text check (char_length(final_text) <= 1000),
  action text not null check (action in ('accepted', 'edited', 'dismissed')),
  dismiss_reason text check (char_length(dismiss_reason) <= 1000),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint once_per_run unique (run_id, question_id, kind, ai_text),
  constraint action_fields check (
    (action = 'accepted' and final_text = ai_text and dismiss_reason is null)
    or (action = 'edited' and char_length(btrim(coalesce(final_text, ''))) between 1 and 1000 and final_text <> ai_text and dismiss_reason is null)
    or (action = 'dismissed' and final_text is null and char_length(btrim(coalesce(dismiss_reason, ''))) between 1 and 1000)
  )
);

create index ai_check_runs_submission on public.ai_check_runs (submission_id);
create index ai_flag_reviews_submission on public.ai_flag_reviews (submission_id);

-- RLS on from creation, every grant revoked, then SELECT only where a policy below allows rows
alter table public.ai_check_runs enable row level security;
alter table public.ai_flag_reviews enable row level security;
revoke all on table public.ai_check_runs, public.ai_flag_reviews from anon, authenticated, public;
grant select on table public.ai_check_runs, public.ai_flag_reviews to authenticated;

-- lines 32, 34: the ESG lead reads every row; line 35: no policy for the procurement lead (default deny)
create policy ai_check_runs_select_esg on public.ai_check_runs
  for select to authenticated using ((select public.dashboard_role()) = 'esg_lead');
create policy ai_flag_reviews_select_esg on public.ai_flag_reviews
  for select to authenticated using ((select public.dashboard_role()) = 'esg_lead');

-- line 31: one run row, written by check-submission as the caller
create function public.log_ai_check(p_submission_id uuid, p_model text, p_outcome text, p_flag_count integer,
                                    p_input_tokens integer, p_output_tokens integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile uuid;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select p.id into v_profile
    from public.profiles p
   where p.auth_user_id = v_uid and p.active and p.role = 'esg_lead';
  if v_profile is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.submissions s
                  where s.id = p_submission_id and s.status = 'received' and s.route in ('form', 'upload'))
     or exists (select 1 from public.review_decisions d where d.submission_id = p_submission_id) then
    raise exception 'submission cannot be checked' using errcode = '22023';
  end if;
  insert into public.ai_check_runs (submission_id, model, outcome, flag_count, input_tokens, output_tokens, created_by)
  values (p_submission_id, p_model, p_outcome, p_flag_count, p_input_tokens, p_output_tokens, v_profile)
  returning id into v_id;
  return v_id;
end;
$$;

-- line 33: one flag the ESG lead acted on
create function public.record_flag_review(p_run_id uuid, p_question_id text, p_kind text, p_ai_text text,
                                          p_action text, p_final_text text, p_dismiss_reason text)
returns table (review_id uuid, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile uuid;
  v_submission uuid;
  v_final text := nullif(btrim(coalesce(p_final_text, '')), '');
  v_reason text := nullif(btrim(coalesce(p_dismiss_reason, '')), '');
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select p.id into v_profile
    from public.profiles p
   where p.auth_user_id = v_uid and p.active and p.role = 'esg_lead';
  if v_profile is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select r.submission_id into v_submission
    from public.ai_check_runs r
   where r.id = p_run_id and r.created_by = v_profile;
  if v_submission is null then
    raise exception 'run not found' using errcode = '22023';
  end if;
  perform 1 from public.submissions s where s.id = v_submission for update;
  if not exists (select 1 from public.submissions s
                  where s.id = v_submission and s.status = 'received' and s.route in ('form', 'upload'))
     or exists (select 1 from public.review_decisions d where d.submission_id = v_submission) then
    raise exception 'submission is decided or no longer current' using errcode = '22023';
  end if;
  if not exists (select 1 from public.submission_answers a
                  where a.submission_id = v_submission and a.question_id = p_question_id) then
    raise exception 'question not in this submission' using errcode = '22023';
  end if;
  if p_kind is null or p_kind not in ('missing', 'vague', 'inconsistent', 'risky') then
    raise exception 'unknown kind' using errcode = '22023';
  end if;
  if p_ai_text is null or char_length(p_ai_text) not between 1 and 1000 then
    raise exception 'ai text of 1 to 1,000 characters required' using errcode = '22023';
  end if;
  if p_action = 'accepted' then
    v_final := p_ai_text; v_reason := null;
  elsif p_action = 'edited' then
    if v_final is null or char_length(v_final) > 1000 or v_final = p_ai_text then
      raise exception 'an edited text of 1 to 1,000 characters that differs from the AI text is required' using errcode = '22023';
    end if;
    v_reason := null;
  elsif p_action = 'dismissed' then
    if v_reason is null or char_length(v_reason) > 1000 then
      raise exception 'a reason of 1 to 1,000 characters is required' using errcode = '22023';
    end if;
    v_final := null;
  else
    raise exception 'unknown action' using errcode = '22023';
  end if;

  return query
    insert into public.ai_flag_reviews as f (submission_id, run_id, question_id, kind, ai_text, final_text, action, dismiss_reason, created_by)
    values (v_submission, p_run_id, p_question_id, p_kind, p_ai_text, v_final, p_action, v_reason, v_profile)
    returning f.id, f.created_at;
end;
$$;

revoke execute on function public.log_ai_check(uuid, text, text, integer, integer, integer) from public, anon;
revoke execute on function public.record_flag_review(uuid, text, text, text, text, text, text) from public, anon;
grant execute on function public.log_ai_check(uuid, text, text, integer, integer, integer) to authenticated;
grant execute on function public.record_flag_review(uuid, text, text, text, text, text, text) to authenticated;
