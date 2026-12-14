-- Milestone 3: resident access codes, resident sessions, "I've paid" claims.

alter type jeeran.record_source add value if not exists 'resident';

-- One code per person per flat per role. Only a scrypt hash is kept, so a
-- code can be shown once when it is made and never read back.
create table jeeran.access_codes (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references jeeran.buildings(id) on delete cascade,
  flat_id uuid not null references jeeran.flats(id) on delete cascade,
  contact_id uuid not null references jeeran.contacts(id) on delete cascade,
  role text not null check (role in ('owner', 'tenant')),
  code_hash text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_used_at timestamptz
);
create unique index access_codes_active on jeeran.access_codes (flat_id, contact_id, role) where revoked_at is null;
alter table jeeran.access_codes enable row level security;

-- Signed-in residents. The cookie holds a random token; only its SHA-256 is kept.
create table jeeran.resident_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  access_code_id uuid not null references jeeran.access_codes(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now()
);
alter table jeeran.resident_sessions enable row level security;

-- Failed sign-ins, to slow down guessing (keys are hashed phone or IP).
create table jeeran.sign_in_attempts (
  id bigserial primary key,
  key text not null,
  at timestamptz not null default now()
);
create index sign_in_attempts_key on jeeran.sign_in_attempts (key, at);
alter table jeeran.sign_in_attempts enable row level security;

-- Which code sent an "I've paid".
alter table jeeran.payments add column claimed_by uuid references jeeran.access_codes(id) on delete set null;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on jeeran.access_codes, jeeran.resident_sessions, jeeran.sign_in_attempts from anon, authenticated;
    revoke all on sequence jeeran.sign_in_attempts_id_seq from anon, authenticated;
  end if;
end $$;
