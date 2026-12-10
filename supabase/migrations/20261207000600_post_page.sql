-- The feed can now return a single post (for the post page), and each object found in a photo
-- comes with its type and its position in the photo (for the labels on the full-size photo).
drop function public.feed_posts(timestamptz, uuid, text, text, text, uuid, integer);

create function public.feed_posts(
  before_created_at timestamptz default null,
  before_id uuid default null,
  target text default null,
  category text default null,
  equipment text default null,
  author uuid default null,
  max_results integer default 20,
  post uuid default null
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
  starred boolean,
  solve_status text,
  sky_ra_deg double precision,
  sky_dec_deg double precision,
  field_width_deg real,
  field_height_deg real,
  pixel_scale_arcsec real,
  objects jsonb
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
    exists (select 1 from public.reactions r where r.post_id = p.id and r.type = 'star' and r.user_id = (select auth.uid())),
    p.solve_status, p.sky_ra_deg, p.sky_dec_deg, p.field_width_deg, p.field_height_deg, p.pixel_scale_arcsec,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', ot.id,
          'name', coalesce(ot.common_names[1], ot.designation),
          'type_label', ot.type_label,
          'x', pt.x,
          'y', pt.y
        )
        order by pt.rank
      )
      from public.post_targets pt
      join public.targets ot on ot.id = pt.target_id
      where pt.post_id = p.id
    ), '[]'::jsonb)
  from public.posts p
  join public.profiles pr on pr.id = p.user_id
  left join public.targets t on t.id = p.target_id
  cross join f
  where (feed_posts.post is null or p.id = feed_posts.post)
    and (before_created_at is null or (p.created_at, p.id) < (before_created_at, coalesce(before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
    and (
      feed_posts.target is null
      or p.target_id = feed_posts.target
      or exists (select 1 from public.post_targets pt where pt.post_id = p.id and pt.target_id = feed_posts.target)
    )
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

revoke execute on function public.feed_posts(timestamptz, uuid, text, text, text, uuid, integer, uuid) from public, anon;
grant execute on function public.feed_posts(timestamptz, uuid, text, text, text, uuid, integer, uuid) to authenticated;
