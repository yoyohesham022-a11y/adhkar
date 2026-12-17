create table if not exists public.user_dashboards (
    user_id uuid primary key references auth.users (id) on delete cascade,
    payload jsonb not null check (jsonb_typeof(payload) = 'object'),
    updated_at timestamptz not null default clock_timestamp()
);

alter table public.user_dashboards enable row level security;

create policy "Users can read their own dashboard"
    on public.user_dashboards for select
    to authenticated
    using ((select auth.uid()) = user_id);

revoke all on public.user_dashboards from anon, authenticated;
grant select on public.user_dashboards to authenticated;

create or replace function public.save_user_dashboard(
    p_payload jsonb,
    p_expected_updated_at timestamptz
)
returns table (saved boolean, updated_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
    saved_at timestamptz;
begin
    if auth.uid() is null then
        raise insufficient_privilege using message = 'Authentication required.';
    end if;

    if jsonb_typeof(p_payload) is distinct from 'object'
        or octet_length(p_payload::text) > 1048576 then
        raise check_violation using message = 'Dashboard payload is invalid or too large.';
    end if;

    if p_expected_updated_at is null then
        insert into public.user_dashboards (user_id, payload)
        values (auth.uid(), p_payload)
        on conflict (user_id) do nothing
        returning public.user_dashboards.updated_at into saved_at;

        if found then
            return query select true, saved_at;
            return;
        end if;
    else
        update public.user_dashboards as dashboard
        set payload = p_payload,
            updated_at = clock_timestamp()
        where dashboard.user_id = auth.uid()
            and dashboard.updated_at = p_expected_updated_at
        returning dashboard.updated_at into saved_at;

        if found then
            return query select true, saved_at;
            return;
        end if;
    end if;

    select dashboard.updated_at
    into saved_at
    from public.user_dashboards as dashboard
    where dashboard.user_id = auth.uid();

    return query select false, saved_at;
end;
$$;

revoke all on function public.save_user_dashboard(jsonb, timestamptz) from public, anon;
grant execute on function public.save_user_dashboard(jsonb, timestamptz) to authenticated;

create table if not exists public.push_subscriptions (
    id bigint generated always as identity primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    endpoint text not null unique check (
        length(endpoint) <= 2048 and endpoint ~ '^https://[^/]+/'
    ),
    p256dh text not null check (length(p256dh) <= 256),
    auth text not null check (length(auth) <= 256),
    timezone text not null check (length(timezone) between 1 and 100),
    morning_time time not null default '05:00',
    evening_time time not null default '21:00',
    enabled boolean not null default true,
    created_at timestamptz not null default clock_timestamp(),
    updated_at timestamptz not null default clock_timestamp(),
    unique (user_id, endpoint)
);

create or replace function public.validate_push_subscription_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if not exists (
        select 1
        from pg_catalog.pg_timezone_names as timezones
        where timezones.name = new.timezone
    ) then
        raise check_violation using message = 'Invalid time zone.';
    end if;
    return new;
end;
$$;

create trigger validate_push_subscription_timezone
    before insert or update of timezone
    on public.push_subscriptions
    for each row
    execute function public.validate_push_subscription_timezone();

create index if not exists push_subscriptions_enabled_user_idx
    on public.push_subscriptions (user_id)
    where enabled;

alter table public.push_subscriptions enable row level security;

create policy "Users can manage their own push subscriptions"
    on public.push_subscriptions for all
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant usage, select on sequence public.push_subscriptions_id_seq to authenticated;
grant select, delete on public.push_subscriptions to service_role;

create table if not exists public.push_delivery_log (
    subscription_id bigint not null references public.push_subscriptions (id) on delete cascade,
    scheduled_date date not null,
    kind text not null check (kind in ('morning', 'evening')),
    status text not null check (status in ('sending', 'sent', 'failed')),
    attempted_at timestamptz not null default clock_timestamp(),
    sent_at timestamptz,
    last_error text,
    primary key (subscription_id, scheduled_date, kind)
);

alter table public.push_delivery_log enable row level security;
revoke all on public.push_delivery_log from public, anon, authenticated;
grant all on public.push_delivery_log to service_role;

create or replace function public.claim_due_push_reminders()
returns table (
    subscription_id bigint,
    user_id uuid,
    endpoint text,
    p256dh text,
    auth text,
    kind text,
    scheduled_date date
)
language sql
security definer
set search_path = ''
as $$
    with local_schedules as (
        select
            subscription.id,
            subscription.user_id,
            subscription.endpoint,
            subscription.p256dh,
            subscription.auth,
            schedule.kind,
            local_clock.local_now::date as scheduled_date,
            local_clock.local_now,
            schedule.reminder_time
        from public.push_subscriptions as subscription
        cross join lateral (
            values
                ('morning'::text, subscription.morning_time),
                ('evening'::text, subscription.evening_time)
        ) as schedule(kind, reminder_time)
        cross join lateral (
            select timezone(subscription.timezone, clock_timestamp()) as local_now
        ) as local_clock
        where subscription.enabled
            and local_clock.local_now >= local_clock.local_now::date + schedule.reminder_time
            and local_clock.local_now < local_clock.local_now::date + schedule.reminder_time + interval '10 minutes'
    ),
    claimed as (
        insert into public.push_delivery_log as delivery (
            subscription_id,
            scheduled_date,
            kind,
            status,
            attempted_at,
            last_error
        )
        select id, scheduled_date, kind, 'sending', clock_timestamp(), null
        from local_schedules
        on conflict (subscription_id, scheduled_date, kind) do update
            set status = 'sending',
                attempted_at = clock_timestamp(),
                last_error = null
            where delivery.status <> 'sent'
                and delivery.attempted_at < clock_timestamp() - interval '2 minutes'
        returning
            delivery.subscription_id,
            delivery.scheduled_date,
            delivery.kind
    )
    select
        local_schedules.id,
        local_schedules.user_id,
        local_schedules.endpoint,
        local_schedules.p256dh,
        local_schedules.auth,
        local_schedules.kind,
        local_schedules.scheduled_date
    from local_schedules
    join claimed
        on claimed.subscription_id = local_schedules.id
        and claimed.scheduled_date = local_schedules.scheduled_date
        and claimed.kind = local_schedules.kind;
$$;

create or replace function public.mark_push_delivery(
    p_subscription_id bigint,
    p_scheduled_date date,
    p_kind text,
    p_status text,
    p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if p_status not in ('sent', 'failed') then
        raise check_violation using message = 'Invalid delivery status.';
    end if;

    update public.push_delivery_log
    set status = p_status,
        sent_at = case when p_status = 'sent' then clock_timestamp() else null end,
        last_error = left(p_error, 500)
    where subscription_id = p_subscription_id
        and scheduled_date = p_scheduled_date
        and kind = p_kind
        and status = 'sending';
end;
$$;

revoke all on function public.claim_due_push_reminders() from public, anon, authenticated;
revoke all on function public.mark_push_delivery(bigint, date, text, text, text) from public, anon, authenticated;
grant execute on function public.claim_due_push_reminders() to service_role;
grant execute on function public.mark_push_delivery(bigint, date, text, text, text) to service_role;
