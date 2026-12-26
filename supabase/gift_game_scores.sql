-- Gift Game Global Top-10 Leaderboard (Supabase Free Tier)
-- Paste this into your Supabase Dashboard -> SQL Editor -> Run.
-- Keeps at most 10 rows forever, deduplicates by player name (case-insensitive),
-- always keeps the higher score, and blocks public deletes/clears via RLS.

create table if not exists public.gift_game_scores (
  name_key text primary key,
  display_name text not null check (char_length(display_name) between 1 and 24),
  score integer not null check (score >= 0 and score <= 100000),
  updated_at timestamptz not null default now()
);

alter table public.gift_game_scores enable row level security;

-- Table-level read grant (required alongside RLS for PostgREST GET requests)
grant usage on schema public to anon, authenticated;
grant select on table public.gift_game_scores to anon, authenticated;

-- Public read-only access for Top 10 leaderboard
drop policy if exists "Allow public read of gift scores" on public.gift_game_scores;
create policy "Allow public read of gift scores"
  on public.gift_game_scores
  for select
  to anon, authenticated
  using (true);

-- Optional RPC reader (security definer, works even if direct table SELECT is restricted)
create or replace function public.get_gift_scores()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', t.name_key,
        'name', t.display_name,
        'score', t.score,
        'createdAt', t.updated_at
      )
      order by t.score desc, t.updated_at asc
    ),
    '[]'::jsonb
  )
  from (
    select name_key, display_name, score, updated_at
    from public.gift_game_scores
    order by score desc, updated_at asc
    limit 10
  ) t;
$$;

grant execute on function public.get_gift_scores() to anon, authenticated;

-- Secure RPC to submit a score (keeps higher score for same name + trims to Top 10)
create or replace function public.submit_gift_score(p_name text, p_score integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_name text;
  v_key text;
  v_safe_score integer;
  v_existing integer;
  v_status text;
  v_best integer;
  v_in_top_10 boolean;
  v_top jsonb;
begin
  v_clean_name := left(
    coalesce(
      nullif(btrim(p_name), ''),
      (array['Ganzo', 'Amelia', 'Ella'])[1 + floor(random() * 3)::int]
    ),
    24
  );
  v_key := lower(v_clean_name);
  v_safe_score := greatest(0, least(coalesce(p_score, 0), 100000));

  select score into v_existing
  from public.gift_game_scores
  where name_key = v_key;

  if v_existing is null then
    v_status := 'new';
    v_best := v_safe_score;
    insert into public.gift_game_scores (name_key, display_name, score, updated_at)
    values (v_key, v_clean_name, v_safe_score, now());
  elsif v_safe_score > v_existing then
    v_status := 'improved';
    v_best := v_safe_score;
    update public.gift_game_scores
    set display_name = v_clean_name,
        score = v_safe_score,
        updated_at = now()
    where name_key = v_key;
  else
    v_status := 'kept_higher';
    v_best := v_existing;
  end if;

  -- Prune table so only the Top 10 highest scores remain (tiny free-tier footprint)
  delete from public.gift_game_scores
  where name_key not in (
    select name_key
    from public.gift_game_scores
    order by score desc, updated_at asc
    limit 10
  );

  select exists(
    select 1 from public.gift_game_scores where name_key = v_key
  ) into v_in_top_10;

  if not v_in_top_10 then
    v_status := 'outside_top_10';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', t.name_key,
        'name', t.display_name,
        'score', t.score,
        'createdAt', t.updated_at
      )
      order by t.score desc, t.updated_at asc
    ),
    '[]'::jsonb
  )
  into v_top
  from (
    select name_key, display_name, score, updated_at
    from public.gift_game_scores
    order by score desc, updated_at asc
    limit 10
  ) t;

  return jsonb_build_object(
    'status', v_status,
    'bestForName', v_best,
    'scores', v_top
  );
end;
$$;

grant execute on function public.submit_gift_score(text, integer) to anon, authenticated;
