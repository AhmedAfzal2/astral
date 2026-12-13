-- Reactions to posts: who reacted, with what and when. Each person can give each type once per
-- post. Only 'star' for now; more types are added by widening the check.

create table public.reactions (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  type text not null default 'star' check (type in ('star')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, type)
);

create index reactions_user_idx on public.reactions (user_id, created_at desc);

alter table public.reactions enable row level security;

revoke all on public.reactions from anon, authenticated;
grant select, delete on public.reactions to authenticated;
grant insert (post_id, type) on public.reactions to authenticated;

create policy "Signed-in users can read reactions"
  on public.reactions for select
  to authenticated
  using (true);

create policy "Users can add their own reactions"
  on public.reactions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can remove their own reactions"
  on public.reactions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- The feed now also returns each post's star count and whether the caller starred it.
drop function public.feed_posts(timestamptz, uuid, text, text, text, uuid, integer);

create function public.feed_posts(
  before_created_at timestamptz default null,
  before_id uuid default null,
  target text default null,
  category text default null,
  equipment text default null,
  author uuid default null,
  max_results integer default 20
)
returns table (
  id uuid,
  created_at timestamptz,
  user_id uuid,
  username text,
  target_id text,
  target_designation text,
  target_name text,
  target_type_label text,
  target_category text,
  caption text,
  image_path text,
  preview_path text,
  image_width integer,
  image_height integer,
  telescope text,
  camera text,
  mount text,
  filters text,
  focal_length_mm integer,
  sub_exposure_s real,
  sub_count integer,
  total_exposure_s double precision,
  captured_on date,
  latitude numeric,
  longitude numeric,
  star_count integer,
  starred boolean
)
language sql
stable
set search_path = ''
as $$
  with f as (
    select
      '%' || replace(replace(replace(btrim(equipment), '\', '\\'), '%', '\%'), '_', '\_') || '%' as equipment_pattern
  )
  select
    p.id, p.created_at, p.user_id, pr.username,
    p.target_id, t.designation, t.common_names[1], t.type_label, t.category,
    p.caption, p.image_path, p.preview_path, p.image_width, p.image_height,
    p.telescope, p.camera, p.mount, p.filters, p.focal_length_mm,
    p.sub_exposure_s, p.sub_count, p.total_exposure_s, p.captured_on, p.latitude, p.longitude,
    (select count(*) from public.reactions r where r.post_id = p.id and r.type = 'star')::integer,
    exists (select 1 from public.reactions r where r.post_id = p.id and r.type = 'star' and r.user_id = (select auth.uid()))
  from public.posts p
  join public.profiles pr on pr.id = p.user_id
  left join public.targets t on t.id = p.target_id
  cross join f
  where (before_created_at is null or (p.created_at, p.id) < (before_created_at, coalesce(before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
    and (feed_posts.target is null or p.target_id = feed_posts.target)
    and (feed_posts.category is null or t.category = feed_posts.category)
    and (feed_posts.author is null or p.user_id = feed_posts.author)
    and (
      nullif(btrim(equipment), '') is null
      or p.telescope ilike f.equipment_pattern
      or p.camera ilike f.equipment_pattern
      or p.mount ilike f.equipment_pattern
      or p.filters ilike f.equipment_pattern
    )
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(max_results, 20), 1), 50);
$$;

revoke execute on function public.feed_posts(timestamptz, uuid, text, text, text, uuid, integer) from public, anon;
grant execute on function public.feed_posts(timestamptz, uuid, text, text, text, uuid, integer) to authenticated;
