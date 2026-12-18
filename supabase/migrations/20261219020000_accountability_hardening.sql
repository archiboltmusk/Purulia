-- Accountability & security hardening for Parishkar
-- 1. Persistent atomic rate-limiting for kasa-ai-assistant (closes Deno cold-start bypass)
-- 2. Append-only moderator audit log (prevents silent status overrides)
-- 3. Overdue SLA view for automated Day 7 / Day 15 / Day 30 escalation & scorecards
-- Safe to re-run (idempotent).

-- ── 1. Persistent rate limiter ───────────────────────────────────────────────
create table if not exists public.kasa_ai_rate_limits (
  bucket_key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (bucket_key, window_start)
);

alter table public.kasa_ai_rate_limits enable row level security;
-- No public select/insert/update policies; only service_role calls kasa_ai_rate_take.

create or replace function public.kasa_ai_rate_take(
  p_key text,
  p_window_seconds integer default 60,
  p_max_hits integer default 10
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz;
  v_hits integer;
begin
  if p_key is null or length(p_key) = 0 then
    return false;
  end if;

  v_window := to_timestamp(
    floor(extract(epoch from now()) / greatest(p_window_seconds, 1)) * greatest(p_window_seconds, 1)
  );

  insert into public.kasa_ai_rate_limits (bucket_key, window_start, hits)
  values (p_key, v_window, 1)
  on conflict (bucket_key, window_start)
  do update set hits = public.kasa_ai_rate_limits.hits + 1
  returning hits into v_hits;

  return v_hits <= greatest(p_max_hits, 1);
end;
$$;

revoke all on function public.kasa_ai_rate_take(text, integer, integer) from public, anon, authenticated;
grant execute on function public.kasa_ai_rate_take(text, integer, integer) to service_role;

-- ── 2. Append-only moderator audit log ───────────────────────────────────────
create table if not exists public.kasa_mod_audit_log (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  actor_tag text not null,
  report_id uuid,
  action text not null,
  reason text not null default '',
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists idx_kasa_mod_audit_report
  on public.kasa_mod_audit_log (report_id, created_at desc);

alter table public.kasa_mod_audit_log enable row level security;

drop policy if exists "Public can read mod audit log" on public.kasa_mod_audit_log;
create policy "Public can read mod audit log"
  on public.kasa_mod_audit_log
  for select
  using (true);

-- Explicitly no UPDATE/DELETE/INSERT policies for anon/authenticated (append-only via service_role).

-- ── 3. Overdue SLA escalation view ───────────────────────────────────────────
create or replace view public.kasa_overdue_reports_view as
select
  r.id,
  r.ward_no,
  r.block_name,
  r.category,
  r.severity,
  r.status,
  r.created_at,
  coalesce(r.sla_days, 7) as sla_days,
  greatest(0, floor(extract(epoch from (now() - r.created_at)) / 86400)::integer - coalesce(r.sla_days, 7)) as days_overdue,
  case
    when floor(extract(epoch from (now() - r.created_at)) / 86400) >= 30 then 'day_30'
    when floor(extract(epoch from (now() - r.created_at)) / 86400) >= 15 then 'day_15'
    when floor(extract(epoch from (now() - r.created_at)) / 86400) >= 7 then 'day_7'
    else 'within_window'
  end as escalation_tier
from public.kasa_public_reports r
where r.status in ('reported', 'claimed')
  and now() > r.created_at + make_interval(days => coalesce(r.sla_days, 7));

grant select on public.kasa_overdue_reports_view to anon, authenticated;
