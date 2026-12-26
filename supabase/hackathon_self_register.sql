-- Hackathon participants: branch + section, and public self-registration (QR code /
-- "Register yourself") for hackathons where the admin forms the teams.
-- Run after hackathon_participants.sql.

alter table public.hackathon_participants add column if not exists branch text;
alter table public.hackathon_participants add column if not exists section text;

-- Readable with the public key like the other non-secret columns (password_hash stays hidden).
grant select (branch, section) on public.hackathon_participants to anon, authenticated;

-- Shared insert used by the admin function and by self-registration. Not callable directly.
create or replace function public.hackathon_insert_participant(
  p_hackathon_id text,
  p_name text,
  p_email text,
  p_mobile text,
  p_college text,
  p_roll_number text,
  p_branch text,
  p_section text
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
  insert into hackathon_participants
    (id, hackathon_id, name, email, mobile, college, roll_number, branch, section, password_hash)
  values
    (v_id, p_hackathon_id, left(trim(p_name), 120), left(v_email, 160), left(v_mobile, 20),
     left(trim(coalesce(p_college, '')), 160), left(upper(trim(coalesce(p_roll_number, ''))), 40),
     left(trim(coalesce(p_branch, '')), 80), left(upper(trim(coalesce(p_section, ''))), 20),
     crypt(v_pass, gen_salt('bf')));

  return query select v_id, v_pass;
end
$$;

-- Admin registration (replaces the 6-argument version; branch/section default to '').
drop function if exists public.hackathon_add_participant(text, text, text, text, text, text);
create or replace function public.hackathon_add_participant(
  p_hackathon_id text,
  p_name text,
  p_email text,
  p_mobile text,
  p_college text,
  p_roll_number text,
  p_branch text default '',
  p_section text default ''
)
returns table (participant_id text, participant_password text)
language sql
security definer
set search_path = public, extensions
as $$
  select * from hackathon_insert_participant(p_hackathon_id, p_name, p_email, p_mobile, p_college, p_roll_number, p_branch, p_section);
$$;

-- Public self-registration: only for admin-formed hackathons while registrations are open.
create or replace function public.hackathon_self_register(
  p_hackathon_id text,
  p_name text,
  p_email text,
  p_mobile text,
  p_college text,
  p_roll_number text,
  p_branch text,
  p_section text
)
returns table (participant_id text, participant_password text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  h hackathons;
begin
  select * into h from hackathons where id = p_hackathon_id;
  if not found then
    raise exception 'HACKATHON_NOT_FOUND';
  end if;
  if coalesce(h.raw_data->>'teamFormation', '') <> 'admin' then
    raise exception 'NOT_ADMIN_FORMED';
  end if;
  if coalesce(h.status, 'active') = 'completed'
     or coalesce((h.raw_data->>'registrationsClosed')::boolean, false)
     or (h.registration_deadline is not null and h.registration_deadline < now()) then
    raise exception 'REGISTRATION_CLOSED';
  end if;
  if coalesce(trim(p_roll_number), '') = '' or coalesce(trim(p_branch), '') = '' or coalesce(trim(p_section), '') = ''
     or coalesce(trim(p_email), '') !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$'
     or coalesce(trim(p_mobile), '') !~ '^[6-9][0-9]{9}$' then
    raise exception 'INVALID_DETAILS';
  end if;

  return query select * from hackathon_insert_participant(p_hackathon_id, p_name, p_email, p_mobile, p_college, p_roll_number, p_branch, p_section);
end
$$;

-- Login now also returns branch and section.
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
    'college', r.college, 'rollNumber', r.roll_number, 'branch', r.branch, 'section', r.section,
    'teamId', r.team_id, 'role', r.role
  );
end
$$;

revoke all on function public.hackathon_insert_participant(text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.hackathon_add_participant(text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.hackathon_self_register(text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.hackathon_participant_login(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
