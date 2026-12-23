-- Privacy-Friendly Site Metrics for ganzo (Supabase Free Tier)
-- Paste this into Supabase Dashboard -> SQL Editor -> Run.
-- Tracks visits, unique anonymous visitors, traffic sources (referrers),
-- devices, OS, browsers, pages, and regions (timezones) with zero cookies or PII.

create table if not exists public.site_visits (
  id bigint generated always as identity primary key,
  visitor_id text not null check (char_length(visitor_id) between 4 and 64),
  page text not null check (char_length(page) between 1 and 64),
  referrer text not null check (char_length(referrer) between 1 and 120),
  device_type text not null check (device_type in ('Desktop', 'Mobile', 'Tablet')),
  os text not null check (char_length(os) between 1 and 32),
  browser text not null check (char_length(browser) between 1 and 32),
  screen text not null check (char_length(screen) between 1 and 24),
  timezone text not null check (char_length(timezone) between 1 and 64),
  language text not null check (char_length(language) between 1 and 24),
  created_at timestamptz not null default now()
);

create index if not exists idx_site_visits_created_at on public.site_visits (created_at desc);
create index if not exists idx_site_visits_visitor_id on public.site_visits (visitor_id);

alter table public.site_visits enable row level security;

-- Lock down direct table access; all reads & writes go through the RPCs below
drop policy if exists "No direct public access to site_visits" on public.site_visits;

-- Record a single page visit (capped at latest 10,000 rows to stay tiny on free tier)
create or replace function public.record_page_visit(
  p_visitor_id text,
  p_page text,
  p_referrer text,
  p_device_type text,
  p_os text,
  p_browser text,
  p_screen text,
  p_timezone text,
  p_language text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_device text;
begin
  v_device := case
    when p_device_type in ('Desktop', 'Mobile', 'Tablet') then p_device_type
    else 'Desktop'
  end;

  insert into public.site_visits (
    visitor_id,
    page,
    referrer,
    device_type,
    os,
    browser,
    screen,
    timezone,
    language
  )
  values (
    left(coalesce(nullif(btrim(p_visitor_id), ''), 'anon'), 64),
    left(coalesce(nullif(btrim(p_page), ''), '/'), 64),
    left(coalesce(nullif(btrim(p_referrer), ''), 'Direct'), 120),
    v_device,
    left(coalesce(nullif(btrim(p_os), ''), 'Other'), 32),
    left(coalesce(nullif(btrim(p_browser), ''), 'Other'), 32),
    left(coalesce(nullif(btrim(p_screen), ''), 'unknown'), 24),
    left(coalesce(nullif(btrim(p_timezone), ''), 'Unknown'), 64),
    left(coalesce(nullif(btrim(p_language), ''), 'en'), 24)
  );

  -- Keep table comfortably within Supabase free tier (~10,000 latest visits)
  if (select count(*) from public.site_visits) > 10500 then
    delete from public.site_visits
    where id in (
      select id from public.site_visits
      order by created_at asc
      limit 500
    );
  end if;
end;
$$;

-- Aggregated dashboard summary in a single fast RPC call
create or replace function public.get_site_metrics()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer;
  v_unique integer;
  v_24h integer;
  v_7d integer;
  v_by_page jsonb;
  v_by_referrer jsonb;
  v_by_device jsonb;
  v_by_os jsonb;
  v_by_browser jsonb;
  v_by_timezone jsonb;
  v_daily jsonb;
  v_recent jsonb;
begin
  select
    count(*)::int,
    count(distinct visitor_id)::int,
    count(*) filter (where created_at >= now() - interval '24 hours')::int,
    count(*) filter (where created_at >= now() - interval '7 days')::int
  into v_total, v_unique, v_24h, v_7d
  from public.site_visits;

  select coalesce(jsonb_agg(jsonb_build_object('label', page, 'count', c) order by c desc), '[]'::jsonb)
  into v_by_page
  from (select page, count(*)::int as c from public.site_visits group by page order by c desc limit 8) t;

  select coalesce(jsonb_agg(jsonb_build_object('label', referrer, 'count', c) order by c desc), '[]'::jsonb)
  into v_by_referrer
  from (select referrer, count(*)::int as c from public.site_visits group by referrer order by c desc limit 8) t;

  select coalesce(jsonb_agg(jsonb_build_object('label', device_type, 'count', c) order by c desc), '[]'::jsonb)
  into v_by_device
  from (select device_type, count(*)::int as c from public.site_visits group by device_type order by c desc) t;

  select coalesce(jsonb_agg(jsonb_build_object('label', os, 'count', c) order by c desc), '[]'::jsonb)
  into v_by_os
  from (select os, count(*)::int as c from public.site_visits group by os order by c desc limit 6) t;

  select coalesce(jsonb_agg(jsonb_build_object('label', browser, 'count', c) order by c desc), '[]'::jsonb)
  into v_by_browser
  from (select browser, count(*)::int as c from public.site_visits group by browser order by c desc limit 6) t;

  select coalesce(jsonb_agg(jsonb_build_object('label', timezone, 'count', c) order by c desc), '[]'::jsonb)
  into v_by_timezone
  from (select timezone, count(*)::int as c from public.site_visits group by timezone order by c desc limit 8) t;

  select coalesce(
    jsonb_agg(jsonb_build_object('date', to_char(d, 'MM-DD'), 'count', coalesce(v.c, 0)) order by d asc),
    '[]'::jsonb
  )
  into v_daily
  from generate_series(current_date - interval '13 days', current_date, interval '1 day') as d
  left join (
    select created_at::date as day, count(*)::int as c
    from public.site_visits
    where created_at >= current_date - interval '13 days'
    group by day
  ) v on v.day = d::date;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'page', page,
        'referrer', referrer,
        'device', device_type,
        'os', os,
        'browser', browser,
        'timezone', timezone,
        'createdAt', created_at
      )
      order by created_at desc
    ),
    '[]'::jsonb
  )
  into v_recent
  from (
    select page, referrer, device_type, os, browser, timezone, created_at
    from public.site_visits
    order by created_at desc
    limit 15
  ) r;

  return jsonb_build_object(
    'totalVisits', coalesce(v_total, 0),
    'uniqueVisitors', coalesce(v_unique, 0),
    'visitsLast24h', coalesce(v_24h, 0),
    'visitsLast7d', coalesce(v_7d, 0),
    'byPage', v_by_page,
    'byReferrer', v_by_referrer,
    'byDevice', v_by_device,
    'byOS', v_by_os,
    'byBrowser', v_by_browser,
    'byTimezone', v_by_timezone,
    'dailyVisits', v_daily,
    'recentVisits', v_recent
  );
end;
$$;

grant execute on function public.record_page_visit(text, text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.get_site_metrics() to anon, authenticated;
