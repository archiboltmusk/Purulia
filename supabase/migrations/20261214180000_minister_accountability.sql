-- Minister Accountability Tracker (India)
-- Neutral, source-cited tracking of Union & State Minister statements and accountability gaps.

create table if not exists public.ministers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  portfolio text not null,
  party text not null,
  constituency text,
  rti_portal_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.minister_statements (
  id uuid primary key default gen_random_uuid(),
  minister_id uuid not null references public.ministers(id) on delete cascade,
  statement_date date not null,
  topic text not null,
  claim_type text not null check (claim_type in ('promise', 'denial', 'statistic', 'commitment')),
  deadline_date date,
  source_url text not null,
  verbatim_quote text not null,
  status text not null default 'pending_verification' check (status in ('pending_verification', 'verified', 'rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.accountability_gaps (
  id uuid primary key default gen_random_uuid(),
  minister_id uuid not null references public.ministers(id) on delete cascade,
  statement_id uuid references public.minister_statements(id) on delete set null,
  gap_type text not null check (gap_type in ('contradiction', 'silence', 'data_mismatch')),
  severity_score int not null check (severity_score between 1 and 10),
  summary text not null,
  source_url text not null,
  verbatim_quote text not null,
  status text not null default 'pending_verification' check (status in ('pending_verification', 'verified', 'rejected')),
  created_at timestamptz not null default now()
);

create index if not exists idx_minister_statements_minister_topic
  on public.minister_statements (minister_id, topic, statement_date desc);

create index if not exists idx_accountability_gaps_minister
  on public.accountability_gaps (minister_id, severity_score desc);
