-- Search as you type: a target also matches when one of its search keys starts with what was
-- typed, so "m" already lists Messier objects and "m2" lists M2 and M20 to M29. An index on the
-- search_keys array can only find whole keys, so each key also gets a row in target_keys, where
-- a B-tree index finds every key with a given start.

create table public.target_keys (
  key text collate "C" not null,
  target_id text not null references public.targets (id) on update cascade on delete cascade,
  primary key (key, target_id)
);

create index target_keys_target_idx on public.target_keys (target_id);

alter table public.target_keys enable row level security;

revoke all on public.target_keys from anon, authenticated;
grant select on public.target_keys to anon, authenticated;

create policy "Target keys are readable by everyone"
  on public.target_keys for select
  to anon, authenticated
  using (true);

-- Keeps target_keys the same as targets.search_keys whenever targets are added or renamed.
create function public.sync_target_keys()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    delete from public.target_keys where target_id = new.id;
  end if;
  insert into public.target_keys (key, target_id)
  select distinct key, new.id from unnest(new.search_keys) as key;
  return null;
end;
$$;

create trigger targets_sync_keys_on_insert
  after insert on public.targets
  for each row execute function public.sync_target_keys();

create trigger targets_sync_keys_on_update
  after update on public.targets
  for each row
  when (old.search_keys is distinct from new.search_keys)
  execute function public.sync_target_keys();

insert into public.target_keys (key, target_id)
select distinct key, t.id from public.targets t cross join unnest(t.search_keys) as key;

-- Loads pg_trgm in this session; until then the database does not know its settings and
-- refuses the "set pg_trgm..." line below.
select extensions.similarity('', '');

-- Same ranking as before (exact key, then closest single name, then how well a name begins with
-- the text, then brightest), now also over targets whose key starts with the text. Keys hold only
-- a to z and 0 to 9, so in the "C" collation every key starting with p lies in [p, p || '~').
-- A leading zero typed last ("ngc0") is dropped so it still finds "ngc70" and the rest.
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
    select distinct k.target_id
    from public.target_keys k
    cross join q
    where k.key >= q.prefix and k.key < q.prefix || '~'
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
    and (
      t.search_keys @> array[q.key]
      or t.id in (select target_id from prefixed)
      or (q.fuzzy and q.text operator(extensions.<%) t.search_text)
    )
  order by
    t.search_keys @> array[q.key] desc,
    s.word_score desc,
    s.start_score desc,
    t.magnitude asc nulls last,
    t.id
  limit least(greatest(coalesce(max_results, 20), 1), 50);
$$;
