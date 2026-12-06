-- Name similarity means nothing for one or two letters, yet a single letter starts thousands of
-- keys. So the similarity scores are only worked out from three letters on, and ranking stays as
-- before. Shorter searches rank by each target's shortest key that starts with the text, so "m"
-- lists M1 to M9 before M10 and "m2" lists M2 before M20 to M29, then brightest.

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
      regexp_replace(public.target_search_key(query), '([^0-9])0+$', '\1') collate "C" as prefix,
      lower(btrim(query)) as text,
      cardinality(regexp_split_to_array(btrim(query), '\s+')) as words,
      char_length(btrim(query)) >= 3 as fuzzy
  ),
  prefixed as (
    select k.target_id, min(char_length(k.key)) as key_length
    from public.target_keys k
    cross join q
    where k.key >= q.prefix and k.key < q.prefix || '~'
    group by k.target_id
  )
  select
    t.id, t.designation, t.type, t.type_label, t.ra_deg, t.dec_deg, t.constellation,
    t.magnitude, t.magnitude_band, t.major_axis_arcmin, t.minor_axis_arcmin,
    t.messier, t.caldwell, t.common_names
  from public.targets t
  cross join q
  left join prefixed p on p.target_id = t.id
  cross join lateral (
    select
      coalesce(max(extensions.strict_word_similarity(q.text, lower(name))), 0) as word_score,
      coalesce(max(extensions.similarity(
        q.text,
        array_to_string((regexp_split_to_array(lower(name), '\s+'))[1:q.words], ' ')
      )), 0) as start_score
    from unnest(case when q.fuzzy then array[t.designation] || t.common_names || t.aliases else '{}'::text[] end) as name
  ) s
  where q.key <> ''
    and (
      t.search_keys @> array[q.key]
      or p.target_id is not null
      or (q.fuzzy and q.text operator(extensions.<%) t.search_text)
    )
  order by
    t.search_keys @> array[q.key] desc,
    s.word_score desc,
    s.start_score desc,
    case when not q.fuzzy then p.key_length end asc nulls last,
    t.magnitude asc nulls last,
    t.id
  limit least(greatest(coalesce(max_results, 20), 1), 50);
$$;
