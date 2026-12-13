-- Community posts: an astrophoto with what it shows, how it was taken and, if the author
-- chooses, roughly where. Images live in the post-images storage bucket.

-- A plain grouping of OpenNGC types, for filters in the feed and elsewhere.
alter table public.targets add column category text generated always as (
  case
    when type in ('G', 'GPair', 'GTrpl', 'GGroup') then 'galaxy'
    when type in ('HII', 'EmN', 'Neb', 'RfN', 'DrkN', 'SNR', 'Cl+N') then 'nebula'
    when type = 'PN' then 'planetary_nebula'
    when type in ('OCl', 'GCl', '*Ass') then 'cluster'
    when type in ('*', '**') then 'star'
    else 'other'
  end
) stored;

create index targets_category_idx on public.targets (category);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  target_id text references public.targets (id),
  caption text check (char_length(caption) <= 2000),
  image_path text not null unique,
  preview_path text not null unique,
  image_width integer not null check (image_width between 1 and 10000),
  image_height integer not null check (image_height between 1 and 10000),
  telescope text check (char_length(telescope) <= 100),
  camera text check (char_length(camera) <= 100),
  mount text check (char_length(mount) <= 100),
  filters text check (char_length(filters) <= 100),
  focal_length_mm integer check (focal_length_mm between 1 and 100000),
  sub_exposure_s real check (sub_exposure_s > 0 and sub_exposure_s <= 86400),
  sub_count integer check (sub_count between 1 and 100000),
  total_exposure_s double precision generated always as (sub_exposure_s * sub_count) stored,
  captured_on date,
  -- One decimal place is about 11 km: enough for a nearby map, too coarse to find a house.
  latitude numeric(3, 1) check (latitude between -90 and 90),
  longitude numeric(4, 1) check (longitude between -180 and 180),
  created_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null)),
  -- Each user's images live in a folder named after their id.
  check (split_part(image_path, '/', 1) = user_id::text),
  check (split_part(preview_path, '/', 1) = user_id::text)
);

create index posts_feed_idx on public.posts (created_at desc, id desc);
create index posts_target_idx on public.posts (target_id, created_at desc);
create index posts_user_idx on public.posts (user_id, created_at desc);

alter table public.posts enable row level security;

revoke all on public.posts from anon, authenticated;
grant select, delete on public.posts to authenticated;
grant insert (
  id, target_id, caption, image_path, preview_path, image_width, image_height, telescope, camera,
  mount, filters, focal_length_mm, sub_exposure_s, sub_count, captured_on, latitude, longitude
) on public.posts to authenticated;

create policy "Signed-in users can read posts"
  on public.posts for select
  to authenticated
  using (true);

create policy "Users can create their own posts"
  on public.posts for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own posts"
  on public.posts for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Images are served from public links with unguessable names, so the feed can cache them.
-- Only JPEGs up to 5 MB, and each user can only add or remove files in their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images', 'post-images', true, 5242880, array['image/jpeg']);

create policy "Users can upload post images to their folder"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'post-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can see their own post image files"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'post-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can delete their own post images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'post-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- The feed, newest first, a page at a time. Pass the created_at and id of the last post shown to
-- get the next page. Every filter is optional. Runs with the caller's rights, so the rules above
-- still apply.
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
  longitude numeric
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
    p.sub_exposure_s, p.sub_count, p.total_exposure_s, p.captured_on, p.latitude, p.longitude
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
