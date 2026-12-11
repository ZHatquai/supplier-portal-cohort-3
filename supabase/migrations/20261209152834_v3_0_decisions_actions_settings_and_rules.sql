-- v3.0 step 2: review_decisions, procurement_actions, programme_settings, the policy plan, the four narrow functions
-- Rules from docs/access-matrix.md Section 6 (lines 7 to 22). Additive only.

create table public.review_decisions (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.submissions (id),
  decision text not null check (decision in ('accept', 'ask_clarification', 'ask_for_change')),
  reason text check (char_length(reason) <= 2000),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint ask_needs_reason check (decision = 'accept' or char_length(btrim(coalesce(reason, ''))) between 1 and 2000)
);

create table public.procurement_actions (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null unique references public.review_decisions (id),
  submission_id uuid not null references public.submissions (id),
  action text not null check (action in ('clarification', 'change')),
  status text not null default 'open' check (status in ('open', 'sent_to_supplier', 'resubmitted')),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  sent_by uuid references public.profiles (id),
  resubmitted_at timestamptz,
  resubmitted_by uuid references public.profiles (id),
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  constraint status_matches_moves check (
    (status = 'open' and sent_at is null and resubmitted_at is null)
    or (status = 'sent_to_supplier' and sent_at is not null and resubmitted_at is null)
    or (status = 'resubmitted' and sent_at is not null and resubmitted_at is not null)
  )
);

create trigger procurement_actions_set_updated_at
  before update on public.procurement_actions
  for each row execute function public.set_updated_at();

create table public.programme_settings (
  id smallint primary key check (id = 1),
  wave_name text not null check (char_length(wave_name) between 1 and 200),
  invited_count integer not null check (invited_count >= 0),
  target_count integer not null check (target_count >= 0),
  updated_at timestamptz not null default now(),
  constraint target_within_invited check (target_count <= invited_count)
);

create trigger programme_settings_set_updated_at
  before update on public.programme_settings
  for each row execute function public.set_updated_at();

insert into public.programme_settings (id, wave_name, invited_count, target_count) values (1, 'Wave 1', 50, 43);

-- RLS on, every grant revoked, then SELECT only where a policy below allows rows
alter table public.review_decisions enable row level security;
alter table public.procurement_actions enable row level security;
alter table public.programme_settings enable row level security;
revoke all on table public.review_decisions, public.procurement_actions, public.programme_settings from anon, authenticated, public;
grant select on table public.submissions, public.submission_answers, public.review_decisions,
  public.procurement_actions, public.programme_settings to authenticated;

-- lines 7, 8, 11: the ESG lead reads every row; lines 9, 12: no policy for the procurement lead (default deny)
create policy submissions_select_esg on public.submissions
  for select to authenticated using ((select public.dashboard_role()) = 'esg_lead');
create policy submission_answers_select_esg on public.submission_answers
  for select to authenticated using ((select public.dashboard_role()) = 'esg_lead');
create policy review_decisions_select_esg on public.review_decisions
  for select to authenticated using ((select public.dashboard_role()) = 'esg_lead');
-- lines 15, 16: both roles read every action
create policy procurement_actions_select_both on public.procurement_actions
  for select to authenticated using ((select public.dashboard_role()) in ('esg_lead', 'procurement_lead'));
-- line 21: both roles read the one settings row
create policy programme_settings_select_both on public.programme_settings
  for select to authenticated using ((select public.dashboard_role()) in ('esg_lead', 'procurement_lead'));

-- line 10: the ESG lead records a decision and, for an ask, its action, in one transaction
create function public.record_decision(p_submission_id uuid, p_decision text, p_reason text)
returns table (decision_id uuid, action_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile uuid;
  v_status text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_decision uuid;
  v_action uuid;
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
  if p_decision is null or p_decision not in ('accept', 'ask_clarification', 'ask_for_change') then
    raise exception 'unknown decision' using errcode = '22023';
  end if;
  if p_decision <> 'accept' and (v_reason is null or char_length(v_reason) > 2000) then
    raise exception 'a reason of 1 to 2,000 characters is required' using errcode = '22023';
  end if;
  if v_reason is not null and char_length(v_reason) > 2000 then
    raise exception 'reason too long' using errcode = '22023';
  end if;

  select s.status into v_status from public.submissions s where s.id = p_submission_id for update;
  if v_status is null then
    raise exception 'submission not found' using errcode = '22023';
  end if;
  if v_status <> 'received' then
    raise exception 'submission is no longer current' using errcode = '22023';
  end if;
  if exists (select 1 from public.review_decisions d where d.submission_id = p_submission_id) then
    raise exception 'submission already decided' using errcode = '23505';
  end if;

  insert into public.review_decisions (submission_id, decision, reason, created_by)
  values (p_submission_id, p_decision, v_reason, v_profile)
  returning id into v_decision;

  if p_decision <> 'accept' then
    insert into public.procurement_actions (decision_id, submission_id, action, created_by)
    values (v_decision, p_submission_id,
            case p_decision when 'ask_clarification' then 'clarification' else 'change' end,
            v_profile)
    returning id into v_action;
  end if;

  return query select v_decision, v_action;
end;
$$;

-- line 17: the procurement lead moves an action one step forward, never back or skipping
create function public.advance_action(p_action_id uuid, p_to_status text)
returns table (status text, sent_at timestamptz, resubmitted_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile uuid;
  v_current text;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select p.id into v_profile
    from public.profiles p
   where p.auth_user_id = v_uid and p.active and p.role = 'procurement_lead';
  if v_profile is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select a.status into v_current from public.procurement_actions a where a.id = p_action_id for update;
  if v_current is null then
    raise exception 'action not found' using errcode = '22023';
  end if;

  if v_current = 'open' and p_to_status = 'sent_to_supplier' then
    update public.procurement_actions a
       set status = 'sent_to_supplier', sent_at = now(), sent_by = v_profile, updated_by = v_profile
     where a.id = p_action_id;
  elsif v_current = 'sent_to_supplier' and p_to_status = 'resubmitted' then
    update public.procurement_actions a
       set status = 'resubmitted', resubmitted_at = now(), resubmitted_by = v_profile, updated_by = v_profile
     where a.id = p_action_id;
  else
    raise exception 'that move is not allowed' using errcode = '22023';
  end if;

  return query
    select a.status, a.sent_at, a.resubmitted_at from public.procurement_actions a where a.id = p_action_id;
end;
$$;

-- line 19: each action with only the supplier's company name, contact name, contact email and the decision's reason
create function public.procurement_action_list()
returns table (
  action_id uuid, action text, status text, created_at timestamptz, sent_at timestamptz,
  resubmitted_at timestamptz, company_name text, contact_name text, contact_email text, reason text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or (select public.dashboard_role()) is distinct from 'procurement_lead' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select a.id, a.action, a.status, a.created_at, a.sent_at, a.resubmitted_at,
           s.company_name, s.contact_name, s.contact_email, d.reason
      from public.procurement_actions a
      join public.submissions s on s.id = a.submission_id
      join public.review_decisions d on d.id = a.decision_id
     order by a.created_at desc;
end;
$$;

-- line 20: numbers only
create function public.procurement_counts()
returns table (received_total integer, received_ecovadis integer, received_form integer,
               received_upload integer, awaiting_decision integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or (select public.dashboard_role()) is distinct from 'procurement_lead' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select count(*)::integer,
           (count(*) filter (where s.route = 'ecovadis'))::integer,
           (count(*) filter (where s.route = 'form'))::integer,
           (count(*) filter (where s.route = 'upload'))::integer,
           (count(*) filter (where not exists (select 1 from public.review_decisions d where d.submission_id = s.id)))::integer
      from public.submissions s
     where s.status = 'received';
end;
$$;

revoke execute on function public.record_decision(uuid, text, text) from public, anon;
revoke execute on function public.advance_action(uuid, text) from public, anon;
revoke execute on function public.procurement_action_list() from public, anon;
revoke execute on function public.procurement_counts() from public, anon;
grant execute on function public.record_decision(uuid, text, text) to authenticated;
grant execute on function public.advance_action(uuid, text) to authenticated;
grant execute on function public.procurement_action_list() to authenticated;
grant execute on function public.procurement_counts() to authenticated;
