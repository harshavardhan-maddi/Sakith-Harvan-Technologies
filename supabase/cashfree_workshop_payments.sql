-- ===================================================================
-- CASHFREE PAYMENTS FOR WORKSHOP REGISTRATIONS
-- Run AFTER the WORKSHOP SESSIONS MODULE section of schema.sql.
--
-- The Cashfree secret key never reaches the browser: it lives in Supabase
-- Vault and is only read by SECURITY DEFINER functions below, which call the
-- Cashfree API from inside Postgres (http extension).
--
-- One-time credential setup (run in the SQL editor, replace the values):
--   insert into private.cashfree_config (id, env, app_id) values ('default', 'sandbox', '<APP_ID>')
--     on conflict (id) do update set env = excluded.env, app_id = excluded.app_id, updated_at = now();
--   select vault.create_secret('<SECRET_KEY>', 'cashfree_secret_key');
--   -- to change it later: select vault.update_secret((select id from vault.secrets where name = 'cashfree_secret_key'), '<NEW_SECRET_KEY>');
-- Use env = 'production' with live keys when going live.
-- ===================================================================

create extension if not exists http with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.cashfree_config (
    id text primary key default 'default',
    env text not null default 'sandbox' check (env in ('sandbox', 'production')),
    app_id text,
    updated_at timestamptz default now()
);

alter table public.workshop_registrations
    add column if not exists payment_gateway text,
    add column if not exists payment_link_id text,
    add column if not exists payment_link_url text,
    add column if not exists payment_attempt integer default 0,
    add column if not exists gateway_status text;

-- UPI settings are replaced by Cashfree
drop table if exists public.workshop_payment_settings;

-- Low-level Cashfree API call. Returns {status, body}.
create or replace function private.cashfree_request(p_method text, p_path text, p_body jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    cfg private.cashfree_config;
    secret text;
    base text;
    resp extensions.http_response;
    body jsonb;
begin
    select * into cfg from private.cashfree_config where id = 'default';
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'cashfree_secret_key' limit 1;
    if cfg.app_id is null or secret is null then
        raise exception 'CASHFREE_NOT_CONFIGURED';
    end if;

    base := case cfg.env when 'production' then 'https://api.cashfree.com/pg' else 'https://sandbox.cashfree.com/pg' end;

    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '15000');
    select * into resp from extensions.http((
        p_method,
        base || p_path,
        array[
            extensions.http_header('x-client-id', cfg.app_id),
            extensions.http_header('x-client-secret', secret),
            extensions.http_header('x-api-version', '2023-08-01')
        ],
        'application/json',
        case when p_body is null then null else p_body::text end
    )::extensions.http_request);

    begin
        body := nullif(resp.content, '')::jsonb;
    exception when others then
        body := jsonb_build_object('raw', left(resp.content, 500));
    end;

    return jsonb_build_object('status', resp.status, 'body', body);
end;
$$;

-- Marks a registration Paid using the Cashfree link + its paid order as reference.
create or replace function private.workshop_mark_paid(p_registration_id text, p_link_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    orders jsonb;
    paid_order text;
begin
    orders := private.cashfree_request('GET', '/links/' || p_link_id || '/orders')->'body';
    if jsonb_typeof(orders) = 'array' then
        select o->>'order_id' into paid_order
        from jsonb_array_elements(orders) o
        where o->>'order_status' = 'PAID'
        limit 1;
    end if;

    update public.workshop_registrations
    set status = 'Paid',
        gateway_status = 'PAID',
        utr = coalesce(paid_order, p_link_id),
        payment_submitted_at = coalesce(payment_submitted_at, now()),
        verified_at = now(),
        admin_note = null,
        updated_at = now()
    where id = p_registration_id;
end;
$$;

-- Checks Cashfree for the registration's current link and updates status.
create or replace function public.verify_workshop_payment(p_registration_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    r public.workshop_registrations;
    res jsonb;
    link_status text;
begin
    select * into r from public.workshop_registrations where id = p_registration_id;
    if not found then
        raise exception 'REGISTRATION_NOT_FOUND';
    end if;
    if r.status = 'Paid' then
        return jsonb_build_object('status', 'Paid', 'link_status', 'PAID');
    end if;
    if r.payment_link_id is null then
        return jsonb_build_object('status', r.status, 'link_status', null);
    end if;

    res := private.cashfree_request('GET', '/links/' || r.payment_link_id);
    link_status := res->'body'->>'link_status';

    if link_status = 'PAID' and coalesce((res->'body'->>'link_amount_paid')::numeric, 0) >= r.amount then
        perform private.workshop_mark_paid(r.id, r.payment_link_id);
        return jsonb_build_object('status', 'Paid', 'link_status', 'PAID');
    end if;

    update public.workshop_registrations
    set gateway_status = link_status, updated_at = now()
    where id = r.id and gateway_status is distinct from link_status;

    return jsonb_build_object('status', r.status, 'link_status', link_status);
end;
$$;

-- Creates (or reuses) a Cashfree payment link for the locked amount.
create or replace function public.create_workshop_payment_link(p_registration_id text, p_return_url text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    r public.workshop_registrations;
    res jsonb;
    link_status text;
    new_link_id text;
    attempt integer;
    meta jsonb := '{}'::jsonb;
begin
    select * into r from public.workshop_registrations where id = p_registration_id for update;
    if not found then
        raise exception 'REGISTRATION_NOT_FOUND';
    end if;
    if r.status = 'Paid' then
        return jsonb_build_object('status', 'Paid');
    end if;
    if coalesce(r.amount, 0) <= 0 then
        raise exception 'NOTHING_TO_PAY';
    end if;

    -- Reuse the existing link while it is still payable.
    if r.payment_link_id is not null then
        res := private.cashfree_request('GET', '/links/' || r.payment_link_id);
        link_status := res->'body'->>'link_status';
        if link_status = 'PAID' then
            perform private.workshop_mark_paid(r.id, r.payment_link_id);
            return jsonb_build_object('status', 'Paid');
        end if;
        if link_status = 'ACTIVE' then
            return jsonb_build_object('status', 'ACTIVE', 'link_url', coalesce(res->'body'->>'link_url', r.payment_link_url));
        end if;
    end if;

    attempt := coalesce(r.payment_attempt, 0) + 1;
    new_link_id := r.id || '-' || attempt;
    if p_return_url like 'https://%' then
        meta := jsonb_build_object('return_url', p_return_url);
    end if;

    res := private.cashfree_request('POST', '/links', jsonb_build_object(
        'link_id', new_link_id,
        'link_amount', r.amount,
        'link_currency', 'INR',
        'link_purpose', left('Workshop: ' || coalesce(r.session_name, 'Session') || ' (' || r.id || ')', 500),
        'customer_details', jsonb_build_object(
            'customer_name', r.name,
            'customer_email', r.email,
            'customer_phone', r.mobile
        ),
        'link_partial_payments', false,
        'link_notify', jsonb_build_object('send_sms', false, 'send_email', false),
        'link_meta', meta
    ));

    if (res->>'status')::int not between 200 and 299 then
        raise exception 'CASHFREE_ERROR: %', coalesce(res->'body'->>'message', res->>'status');
    end if;

    update public.workshop_registrations
    set payment_gateway = 'Cashfree',
        payment_link_id = new_link_id,
        payment_link_url = res->'body'->>'link_url',
        payment_attempt = attempt,
        gateway_status = res->'body'->>'link_status',
        updated_at = now()
    where id = r.id;

    return jsonb_build_object('status', 'ACTIVE', 'link_url', res->'body'->>'link_url');
end;
$$;

-- Lets the admin UI show whether Cashfree is set up (never returns secrets).
create or replace function public.get_cashfree_status()
returns jsonb
language sql
security definer
set search_path = ''
as $$
    select jsonb_build_object(
        'configured', exists (select 1 from private.cashfree_config where id = 'default' and app_id is not null)
                      and exists (select 1 from vault.secrets where name = 'cashfree_secret_key'),
        'env', (select env from private.cashfree_config where id = 'default')
    );
$$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.verify_workshop_payment(text) from public;
revoke all on function public.create_workshop_payment_link(text, text) from public;
revoke all on function public.get_cashfree_status() from public;
grant execute on function public.verify_workshop_payment(text) to anon, authenticated;
grant execute on function public.create_workshop_payment_link(text, text) to anon, authenticated;
grant execute on function public.get_cashfree_status() to anon, authenticated;

notify pgrst, 'reload schema';
