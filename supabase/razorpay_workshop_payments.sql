-- ===================================================================
-- RAZORPAY STANDARD CHECKOUT FOR WORKSHOP REGISTRATIONS
-- Run AFTER the WORKSHOP SESSIONS MODULE section of schema.sql.
--
-- This site has no Node/Express server, so the two backend endpoints are
-- Supabase RPC functions (called from the browser with the anon key):
--   POST /rest/v1/rpc/create_workshop_razorpay_order   (≈ /api/create-order, step 1a: queue order)
--   POST /rest/v1/rpc/get_workshop_razorpay_order      (≈ /api/create-order, step 1b: read order id)
--   POST /rest/v1/rpc/verify_workshop_razorpay_payment (≈ /api/verify-payment)
--
-- Why two calls for order creation: the synchronous `http` extension cannot read
-- Razorpay's response to POST requests (OpenSSL SSL_read: SSL_ERROR_SYSCALL) even
-- though the order is created, so the POST goes through pg_net (background worker,
-- sends after commit) and the browser collects the order id a moment later.
-- GET requests (order reuse, payment refresh) use the synchronous `http` extension.
-- Errors use PostgREST SQLSTATEs PT400 / PT401 / PT500 → HTTP 400 / 401 / 500.
--
-- The KEY_SECRET lives only in Supabase Vault and is read only by the
-- SECURITY DEFINER functions below. It never reaches the browser.
--
-- One-time credential setup (SQL editor; values come from your Razorpay dashboard):
--   insert into private.razorpay_config (id, key_id) values ('default', '<RAZORPAY_KEY_ID>')
--     on conflict (id) do update set key_id = excluded.key_id, updated_at = now();
--   select vault.create_secret('<RAZORPAY_KEY_SECRET>', 'razorpay_key_secret');
--   -- rotate later: select vault.update_secret((select id from vault.secrets where name = 'razorpay_key_secret'), '<NEW_SECRET>');
-- ===================================================================

create extension if not exists http with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.razorpay_config (
    id text primary key default 'default',
    key_id text,
    updated_at timestamptz default now()
);

-- Remove the earlier Cashfree integration (replaced by Razorpay).
drop function if exists public.create_workshop_payment_link(text, text);
drop function if exists public.verify_workshop_payment(text);
drop function if exists public.get_cashfree_status();
drop function if exists private.workshop_mark_paid(text, text);
drop function if exists private.cashfree_request(text, text, jsonb);
drop table if exists private.cashfree_config;
delete from vault.secrets where name = 'cashfree_secret_key';
alter table public.workshop_registrations
    drop column if exists payment_link_id,
    drop column if exists payment_link_url,
    drop column if exists payment_attempt;

alter table public.workshop_registrations
    add column if not exists payment_gateway text,
    add column if not exists payment_order_id text,
    add column if not exists payment_order_request_id bigint,
    add column if not exists gateway_status text;

-- Low-level Razorpay API call with Basic auth. Returns {status, body}.
create or replace function private.razorpay_request(p_method text, p_path text, p_body jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    cfg private.razorpay_config;
    secret text;
    resp extensions.http_response;
    body jsonb;
begin
    select * into cfg from private.razorpay_config where id = 'default';
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'razorpay_key_secret' limit 1;
    if cfg.key_id is null or secret is null then
        raise exception using errcode = 'PT500', message = 'RAZORPAY_NOT_CONFIGURED';
    end if;

    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '15000');
    select * into resp from extensions.http((
        p_method,
        'https://api.razorpay.com/v1' || p_path,
        array[extensions.http_header(
            'Authorization',
            'Basic ' || replace(encode(convert_to(cfg.key_id || ':' || secret, 'UTF8'), 'base64'), E'\n', '')
        )],
        'application/json',
        case when p_body is null then null else p_body::text end
    )::extensions.http_request);

    begin
        body := nullif(resp.content, '')::jsonb;
    exception when others then
        body := jsonb_build_object('raw', left(resp.content, 500));
    end;

    if resp.status = 401 then
        raise exception using errcode = 'PT401', message = 'RAZORPAY_AUTH_FAILED';
    end if;

    return jsonb_build_object('status', resp.status, 'body', body);
end;
$$;

create or replace function private.workshop_mark_paid_razorpay(p_registration_id text, p_order_id text, p_payment_id text)
returns void
language sql
security definer
set search_path = ''
as $$
    update public.workshop_registrations
    set status = 'Paid',
        payment_gateway = 'Razorpay',
        payment_order_id = p_order_id,
        gateway_status = 'paid',
        utr = p_payment_id,
        payment_submitted_at = coalesce(payment_submitted_at, now()),
        verified_at = now(),
        admin_note = null,
        updated_at = now()
    where id = p_registration_id;
$$;

-- Shape returned to the browser for a usable order.
create or replace function private.workshop_order_payload(p_order_id text, p_amount_paise bigint)
returns jsonb
language sql
security definer
set search_path = ''
as $$
    select jsonb_build_object(
        'status', 'ready',
        'order_id', p_order_id,
        'amount', p_amount_paise,
        'currency', 'INR',
        'key_id', (select key_id from private.razorpay_config where id = 'default')
    );
$$;

-- STEP 1a: validate the registration and create (or reuse) a Razorpay order for the
-- amount locked at registration. The amount always comes from the database, never the browser.
-- Returns {status:'ready', order_id, amount, currency, key_id} | {status:'pending'} | {status:'Paid'}.
create or replace function public.create_workshop_razorpay_order(p_registration_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    r public.workshop_registrations;
    amount_paise bigint;
    res jsonb;
    secret text;
    cfg private.razorpay_config;
    request_id bigint;
begin
    if coalesce(p_registration_id, '') = '' then
        raise exception using errcode = 'PT400', message = 'MISSING_FIELDS';
    end if;

    select * into r from public.workshop_registrations where id = p_registration_id for update;
    if not found then
        raise exception using errcode = 'PT400', message = 'REGISTRATION_NOT_FOUND';
    end if;
    if r.status = 'Paid' then
        return jsonb_build_object('status', 'Paid');
    end if;

    amount_paise := round(coalesce(r.amount, 0) * 100);
    if amount_paise < 100 then
        raise exception using errcode = 'PT400', message = 'AMOUNT_TOO_LOW';
    end if;

    select * into cfg from private.razorpay_config where id = 'default';
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'razorpay_key_secret' limit 1;
    if cfg.key_id is null or secret is null then
        raise exception using errcode = 'PT500', message = 'RAZORPAY_NOT_CONFIGURED';
    end if;

    -- Reuse the current order while it is still payable for the same amount.
    if r.payment_order_id is not null then
        res := private.razorpay_request('GET', '/orders/' || r.payment_order_id);
        if (res->>'status')::int = 200
           and res->'body'->>'status' in ('created', 'attempted')
           and (res->'body'->>'amount')::bigint = amount_paise then
            return private.workshop_order_payload(r.payment_order_id, amount_paise);
        end if;
    end if;

    -- Queue the order creation (sent by pg_net right after this transaction commits).
    select net.http_post(
        url := 'https://api.razorpay.com/v1/orders',
        body := jsonb_build_object(
            'amount', amount_paise,
            'currency', 'INR',
            'receipt', left(r.id || '-' || to_char(clock_timestamp(), 'YYMMDDHH24MISS'), 40),
            'notes', jsonb_build_object('registration_id', r.id, 'session', left(coalesce(r.session_name, ''), 200))
        ),
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Basic ' || replace(encode(convert_to(cfg.key_id || ':' || secret, 'UTF8'), 'base64'), E'\n', '')
        ),
        timeout_milliseconds := 15000
    ) into request_id;

    update public.workshop_registrations
    set payment_gateway = 'Razorpay',
        payment_order_id = null,
        payment_order_request_id = request_id,
        gateway_status = 'creating',
        updated_at = now()
    where id = r.id;

    return jsonb_build_object('status', 'pending');
end;
$$;

-- STEP 1b: return the order once Razorpay has answered the queued request.
-- Returns {status:'ready', ...} | {status:'pending'} | {status:'Paid'}; errors as HTTP 401/500.
create or replace function public.get_workshop_razorpay_order(p_registration_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    r public.workshop_registrations;
    resp record;
    body jsonb;
begin
    select * into r from public.workshop_registrations where id = p_registration_id for update;
    if not found then
        raise exception using errcode = 'PT400', message = 'REGISTRATION_NOT_FOUND';
    end if;
    if r.status = 'Paid' then
        return jsonb_build_object('status', 'Paid');
    end if;
    if r.payment_order_id is not null then
        return private.workshop_order_payload(r.payment_order_id, round(r.amount * 100)::bigint);
    end if;
    if r.payment_order_request_id is null then
        raise exception using errcode = 'PT400', message = 'NO_ORDER_REQUESTED';
    end if;

    select status_code, content, error_msg, timed_out into resp
    from net._http_response where id = r.payment_order_request_id;
    if not found then
        return jsonb_build_object('status', 'pending');
    end if;

    if resp.status_code = 401 then
        raise exception using errcode = 'PT401', message = 'RAZORPAY_AUTH_FAILED';
    end if;
    begin
        body := resp.content::jsonb;
    exception when others then
        body := null;
    end;
    if resp.status_code is null or resp.status_code not between 200 and 299 or body->>'id' is null then
        raise exception using errcode = 'PT500', message = 'RAZORPAY_ERROR: ' || coalesce(
            body->'error'->>'description', resp.error_msg, case when resp.timed_out then 'timed out' end, 'HTTP ' || resp.status_code);
    end if;

    update public.workshop_registrations
    set payment_order_id = body->>'id',
        gateway_status = body->>'status',
        updated_at = now()
    where id = r.id;

    return private.workshop_order_payload(body->>'id', (body->>'amount')::bigint);
end;
$$;

-- STEP 3: verify the checkout signature: HMAC_SHA256(order_id + "|" + payment_id, KEY_SECRET).
-- Only a matching signature for this registration's own order marks it Paid.
create or replace function public.verify_workshop_razorpay_payment(
    p_registration_id text,
    p_razorpay_order_id text,
    p_razorpay_payment_id text,
    p_razorpay_signature text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    r public.workshop_registrations;
    secret text;
    expected text;
begin
    if coalesce(p_registration_id, '') = '' or coalesce(p_razorpay_order_id, '') = ''
       or coalesce(p_razorpay_payment_id, '') = '' or coalesce(p_razorpay_signature, '') = '' then
        raise exception using errcode = 'PT400', message = 'MISSING_FIELDS';
    end if;

    select * into r from public.workshop_registrations where id = p_registration_id for update;
    if not found then
        raise exception using errcode = 'PT400', message = 'REGISTRATION_NOT_FOUND';
    end if;
    if r.status = 'Paid' and r.utr = p_razorpay_payment_id then
        return jsonb_build_object('verified', true, 'status', 'Paid');
    end if;
    if r.payment_order_id is distinct from p_razorpay_order_id then
        raise exception using errcode = 'PT400', message = 'ORDER_MISMATCH';
    end if;

    select decrypted_secret into secret from vault.decrypted_secrets where name = 'razorpay_key_secret' limit 1;
    if secret is null then
        raise exception using errcode = 'PT500', message = 'RAZORPAY_NOT_CONFIGURED';
    end if;

    expected := encode(extensions.hmac(p_razorpay_order_id || '|' || p_razorpay_payment_id, secret, 'sha256'), 'hex');
    if expected <> lower(p_razorpay_signature) then
        raise exception using errcode = 'PT400', message = 'SIGNATURE_MISMATCH';
    end if;

    perform private.workshop_mark_paid_razorpay(r.id, p_razorpay_order_id, p_razorpay_payment_id);
    return jsonb_build_object('verified', true, 'status', 'Paid');
end;
$$;

-- Recovery: if the browser closed before verification, ask Razorpay whether the
-- registration's order has a captured payment and mark it Paid if so.
create or replace function public.refresh_workshop_razorpay_payment(p_registration_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    r public.workshop_registrations;
    res jsonb;
    captured jsonb;
begin
    select * into r from public.workshop_registrations where id = p_registration_id for update;
    if not found then
        raise exception using errcode = 'PT400', message = 'REGISTRATION_NOT_FOUND';
    end if;
    if r.status = 'Paid' or r.payment_order_id is null then
        return jsonb_build_object('status', r.status);
    end if;

    res := private.razorpay_request('GET', '/orders/' || r.payment_order_id || '/payments');
    if jsonb_typeof(res->'body'->'items') = 'array' then
        select p into captured
        from jsonb_array_elements(res->'body'->'items') p
        where p->>'status' = 'captured' and (p->>'amount')::bigint >= round(r.amount * 100)
        limit 1;
    end if;

    if captured is not null then
        perform private.workshop_mark_paid_razorpay(r.id, r.payment_order_id, captured->>'id');
        return jsonb_build_object('status', 'Paid');
    end if;
    return jsonb_build_object('status', r.status);
end;
$$;

-- Lets the admin UI show whether Razorpay is set up (never returns the secret).
create or replace function public.get_payment_gateway_status()
returns jsonb
language sql
security definer
set search_path = ''
as $$
    select jsonb_build_object(
        'gateway', 'Razorpay',
        'configured', exists (select 1 from private.razorpay_config where id = 'default' and key_id is not null)
                      and exists (select 1 from vault.secrets where name = 'razorpay_key_secret'),
        'mode', case when (select key_id from private.razorpay_config where id = 'default') like 'rzp_live_%' then 'live' else 'test' end
    );
$$;

revoke all on all functions in schema private from public, anon, authenticated;
-- Note: pg_net's queue briefly holds the Authorization header (base64 of KEY_ID:KEY_SECRET)
-- until the request is sent. Supabase grants on the `net` schema are owned by supabase_admin
-- (cannot be revoked here); the schema is NOT exposed through the REST API, so keep `net`
-- out of the API's "Exposed schemas" setting.
revoke all on function public.create_workshop_razorpay_order(text) from public;
revoke all on function public.get_workshop_razorpay_order(text) from public;
revoke all on function public.verify_workshop_razorpay_payment(text, text, text, text) from public;
revoke all on function public.refresh_workshop_razorpay_payment(text) from public;
revoke all on function public.get_payment_gateway_status() from public;
grant execute on function public.create_workshop_razorpay_order(text) to anon, authenticated;
grant execute on function public.get_workshop_razorpay_order(text) to anon, authenticated;
grant execute on function public.verify_workshop_razorpay_payment(text, text, text, text) to anon, authenticated;
grant execute on function public.refresh_workshop_razorpay_payment(text) to anon, authenticated;
grant execute on function public.get_payment_gateway_status() to anon, authenticated;

notify pgrst, 'reload schema';
