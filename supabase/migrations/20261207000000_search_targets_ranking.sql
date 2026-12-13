-- Ranks search results by the single name closest to what was typed, whole words only, then by
-- how well a name begins with it, then brightest first. So "horsehead" and the typo "horseshead"
-- find the Horsehead Nebula before the Blue Horsehead and the Horseshoe Nebula, and "orion"
-- finds the Orion Nebula before the fainter Orion B.

-- Loads pg_trgm in this session; until then the database does not know its settings and
-- refuses the "set pg_trgm..." line below.
select extensions.similarity('', '');

create or replace function public.search_targets(query text, max_results integer default 20)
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
      cardinality(regexp_split_to_array(btrim(query), '\s+')) as words,
      char_length(btrim(query)) >= 3 as fuzzy
  )
  select
    t.id, t.designation, t.type, t.type_label, t.ra_deg, t.dec_deg, t.constellation,
    t.magnitude, t.magnitude_band, t.major_axis_arcmin, t.minor_axis_arcmin,
    t.messier, t.caldwell, t.common_names
  from public.targets t
  cross join q
  cross join lateral (
    select
      max(extensions.strict_word_similarity(q.text, lower(name))) as word_score,
      max(extensions.similarity(
        q.text,
        array_to_string((regexp_split_to_array(lower(name), '\s+'))[1:q.words], ' ')
      )) as start_score
    from unnest(array[t.designation] || t.common_names || t.aliases) as name
  ) s
  where q.key <> ''
    and (t.search_keys @> array[q.key] or (q.fuzzy and q.text operator(extensions.<%) t.search_text))
  order by
    t.search_keys @> array[q.key] desc,
    s.word_score desc,
    s.start_score desc,
    t.magnitude asc nulls last,
    t.id
  limit least(greatest(coalesce(max_results, 20), 1), 50);
$$;
