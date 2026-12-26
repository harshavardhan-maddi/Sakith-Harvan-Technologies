-- Hackathon participants registered by the admin (team formation = "admin").
-- Each participant gets an individual login for the Hackathons page.
-- Passwords are stored only as bcrypt hashes; the hash column is not readable with the
-- public (anon) key. New passwords are generated inside the database and returned once.

create table if not exists public.hackathon_participants (
  id text primary key,
  hackathon_id text not null,
  name text not null,
  email text,
  mobile text,
  college text,
  roll_number text,
  password_hash text not null,
  team_id text,
  role text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists hackathon_participants_hackathon_idx on public.hackathon_participants (hackathon_id);

alter table public.hackathon_participants enable row level security;
drop policy if exists "hackathon_participants read" on public.hackathon_participants;
drop policy if exists "hackathon_participants update" on public.hackathon_participants;
drop policy if exists "hackathon_participants delete" on public.hackathon_participants;
create policy "hackathon_participants read" on public.hackathon_participants for select using (true);
create policy "hackathon_participants update" on public.hackathon_participants for update using (true) with check (true);
create policy "hackathon_participants delete" on public.hackathon_participants for delete using (true);
-- No insert policy: participants are created only through hackathon_add_participant().

-- Column-level access: everything except password_hash.
revoke all on public.hackathon_participants from anon, authenticated;
grant select (id, hackathon_id, name, email, mobile, college, roll_number, team_id, role, created_at, updated_at)
  on public.hackathon_participants to anon, authenticated;
grant update (team_id, role, updated_at) on public.hackathon_participants to anon, authenticated;
grant delete on public.hackathon_participants to anon, authenticated;

-- 10-character password from an unambiguous alphabet (32 symbols, so byte % 32 is uniform).
create or replace function public.hackathon_random_password()
returns text
language plpgsql
volatile
set search_path = public, extensions
as $$
declare
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea := gen_random_bytes(10);
  result text := '';
begin
  for k in 0..9 loop
    result := result || substr(chars, (get_byte(b, k) % 32) + 1, 1);
  end loop;
  return result;
end
$$;

create or replace function public.hackathon_add_participant(
  p_hackathon_id text,
  p_name text,
  p_email text,
  p_mobile text,
  p_college text,
  p_roll_number text
)
returns table (participant_id text, participant_password text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id text;
  v_pass text;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_mobile text := trim(coalesce(p_mobile, ''));
  attempts int := 0;
begin
  if coalesce(trim(p_name), '') = '' then
    raise exception 'NAME_REQUIRED';
  end if;
  if not exists (select 1 from hackathons where id = p_hackathon_id) then
    raise exception 'HACKATHON_NOT_FOUND';
  end if;
  if exists (
    select 1 from hackathon_participants
    where hackathon_id = p_hackathon_id
      and ((v_email <> '' and email = v_email) or (v_mobile <> '' and mobile = v_mobile))
  ) then
    raise exception 'DUPLICATE_PARTICIPANT';
  end if;

  loop
    v_id := 'SHTP' || lpad(floor(random() * 100000)::int::text, 5, '0');
    exit when not exists (select 1 from hackathon_participants where id = v_id);
    attempts := attempts + 1;
    if attempts > 50 then
      raise exception 'ID_GENERATION_FAILED';
    end if;
  end loop;

  v_pass := hackathon_random_password();
  insert into hackathon_participants (id, hackathon_id, name, email, mobile, college, roll_number, password_hash)
  values (v_id, p_hackathon_id, trim(p_name), v_email, v_mobile, trim(coalesce(p_college, '')),
          upper(trim(coalesce(p_roll_number, ''))), crypt(v_pass, gen_salt('bf')));

  return query select v_id, v_pass;
end
$$;

create or replace function public.hackathon_reset_participant_password(p_id text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_pass text := hackathon_random_password();
begin
  update hackathon_participants
     set password_hash = crypt(v_pass, gen_salt('bf')), updated_at = now()
   where id = upper(trim(p_id));
  if not found then
    raise exception 'PARTICIPANT_NOT_FOUND';
  end if;
  return v_pass;
end
$$;

-- Returns the participant (without the hash) when the password matches, otherwise null.
create or replace function public.hackathon_participant_login(p_id text, p_password text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  r hackathon_participants;
begin
  select * into r from hackathon_participants where id = upper(trim(coalesce(p_id, '')));
  if not found or r.password_hash <> crypt(upper(trim(coalesce(p_password, ''))), r.password_hash) then
    perform pg_sleep(0.4);
    return null;
  end if;
  return json_build_object(
    'id', r.id, 'hackathonId', r.hackathon_id, 'name', r.name, 'email', r.email, 'mobile', r.mobile,
    'college', r.college, 'rollNumber', r.roll_number, 'teamId', r.team_id, 'role', r.role
  );
end
$$;

revoke all on function public.hackathon_random_password() from public, anon, authenticated;
grant execute on function public.hackathon_add_participant(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.hackathon_reset_participant_password(text) to anon, authenticated;
grant execute on function public.hackathon_participant_login(text, text) to anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'hackathon_participants'
  ) then
    alter publication supabase_realtime add table public.hackathon_participants;
  end if;
end
$$;
