-- Deep-sky objects that posts can be tagged with. Built from OpenNGC (CC-BY-SA-4.0) by
-- scripts/targets/build.js; the rows are loaded by the next migration.

create extension if not exists pg_trgm with schema extensions;

-- Search keys ignore case, spaces, punctuation and leading zeros, so "M 31", "m31", "NGC 224"
-- and "ngc0224" all match.
create function public.target_search_key(value text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select regexp_replace(regexp_replace(lower(value), '[^a-z0-9]+', '', 'g'), '(^|[^0-9])0+([0-9])', '\1\2', 'g');
$$;

create function public.target_search_keys(designation text, common_names text[], aliases text[])
returns text[]
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(array_agg(distinct key), '{}')
  from (
    select public.target_search_key(value) as key
    from unnest(array[designation] || common_names || aliases) as value
  ) keys
  where key <> '';
$$;

create function public.target_search_text(designation text, common_names text[], aliases text[])
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(array_to_string(array[designation] || common_names || aliases, ' | '));
$$;

create table public.targets (
  id text primary key,
  designation text not null,
  type text not null,
  type_label text not null,
  ra_deg double precision not null check (ra_deg >= 0 and ra_deg < 360),
  dec_deg double precision not null check (dec_deg between -90 and 90),
  constellation text,
  magnitude real,
  magnitude_band text check (magnitude_band in ('V', 'B')),
  major_axis_arcmin real,
  minor_axis_arcmin real,
  messier smallint check (messier between 1 and 110),
  caldwell smallint check (caldwell between 1 and 109),
  common_names text[] not null default '{}',
  aliases text[] not null default '{}',
  -- Position as a unit vector, for finding objects near a point on the sky.
  x double precision generated always as (cos(radians(dec_deg)) * cos(radians(ra_deg))) stored,
  y double precision generated always as (cos(radians(dec_deg)) * sin(radians(ra_deg))) stored,
  z double precision generated always as (sin(radians(dec_deg))) stored,
  search_keys text[] generated always as (public.target_search_keys(designation, common_names, aliases)) stored,
  search_text text generated always as (public.target_search_text(designation, common_names, aliases)) stored
);

create unique index targets_messier_key on public.targets (messier) where messier is not null;
create index targets_caldwell_idx on public.targets (caldwell) where caldwell is not null;
create index targets_dec_idx on public.targets (dec_deg);
create index targets_search_keys_idx on public.targets using gin (search_keys);
create index targets_search_text_idx on public.targets using gin (search_text extensions.gin_trgm_ops);

alter table public.targets enable row level security;

revoke all on public.targets from anon, authenticated;
grant select on public.targets to anon, authenticated;

create policy "Targets are readable by everyone"
  on public.targets for select
  to anon, authenticated
  using (true);

-- Finds targets by catalogue number or name. Exact catalogue matches come first, then names
-- that are close to what was typed (typos allowed), brightest first among equals.
create function public.search_targets(query text, max_results integer default 20)
returns table (
  id text,
  designation text,
  type text,
  type_label text,
  ra_deg double precision,
  dec_deg double precision,
  constellation text,
  magnitude real,
  magnitude_band text,
  major_axis_arcmin real,
  minor_axis_arcmin real,
  messier smallint,
  caldwell smallint,
  common_names text[]
)
language sql
stable
set search_path = ''
set pg_trgm.word_similarity_threshold = 0.5
as $$
  with q as (
    select
      public.target_search_key(query) as key,
      lower(btrim(query)) as text,
      char_length(btrim(query)) >= 3 as fuzzy
  )
  select
    t.id, t.designation, t.type, t.type_label, t.ra_deg, t.dec_deg, t.constellation,
    t.magnitude, t.magnitude_band, t.major_axis_arcmin, t.minor_axis_arcmin,
    t.messier, t.caldwell, t.common_names
  from public.targets t, q
  where q.key <> ''
    and (t.search_keys @> array[q.key] or (q.fuzzy and q.text operator(extensions.<%) t.search_text))
  order by
    t.search_keys @> array[q.key] desc,
    extensions.word_similarity(q.text, t.search_text) desc,
    t.magnitude asc nulls last,
    t.id
  limit least(greatest(coalesce(max_results, 20), 1), 50);
$$;

-- Targets within radius_deg of a sky position (J2000), nearest first.
create function public.targets_near(
  center_ra_deg double precision,
  center_dec_deg double precision,
  radius_deg double precision,
  max_results integer default 50
)
returns table (
  id text,
  designation text,
  type text,
  type_label text,
  ra_deg double precision,
  dec_deg double precision,
  constellation text,
  magnitude real,
  magnitude_band text,
  major_axis_arcmin real,
  minor_axis_arcmin real,
  messier smallint,
  caldwell smallint,
  common_names text[],
  distance_deg double precision
)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
declare
  cx double precision;
  cy double precision;
  cz double precision;
begin
  if center_ra_deg is null or center_ra_deg < 0 or center_ra_deg >= 360 then
    raise exception 'center_ra_deg must be at least 0 and less than 360' using errcode = '22023';
  end if;
  if center_dec_deg is null or center_dec_deg < -90 or center_dec_deg > 90 then
    raise exception 'center_dec_deg must be between -90 and 90' using errcode = '22023';
  end if;
  if radius_deg is null or radius_deg <= 0 or radius_deg > 30 then
    raise exception 'radius_deg must be more than 0 and at most 30' using errcode = '22023';
  end if;

  cx := cos(radians(center_dec_deg)) * cos(radians(center_ra_deg));
  cy := cos(radians(center_dec_deg)) * sin(radians(center_ra_deg));
  cz := sin(radians(center_dec_deg));

  return query
  select
    t.id, t.designation, t.type, t.type_label, t.ra_deg, t.dec_deg, t.constellation,
    t.magnitude, t.magnitude_band, t.major_axis_arcmin, t.minor_axis_arcmin,
    t.messier, t.caldwell, t.common_names,
    degrees(acos(least(1, greatest(-1, t.x * cx + t.y * cy + t.z * cz)))) as distance_deg
  from public.targets t
  where t.dec_deg between center_dec_deg - radius_deg and center_dec_deg + radius_deg
    and t.x * cx + t.y * cy + t.z * cz >= cos(radians(radius_deg))
  order by distance_deg, t.id
  limit least(greatest(coalesce(max_results, 50), 1), 200);
end;
$$;

grant execute on function public.search_targets(text, integer) to anon, authenticated;
grant execute on function public.targets_near(double precision, double precision, double precision, integer) to anon, authenticated;
