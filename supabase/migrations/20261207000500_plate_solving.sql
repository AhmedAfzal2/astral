-- Plate solving: each post's photo is sent to Astrometry.net, which works out exactly where in
-- the sky it points. The plate-solve Edge Function does the work, started every minute by
-- Supabase Cron. Results, and the catalogue objects inside the frame, are saved here. Only the
-- server writes them.

alter table public.posts
  add column solve_requested boolean not null default true,
  add column solve_status text not null default 'pending'
    check (solve_status in ('pending', 'submitting', 'submitted', 'solved', 'failed', 'skipped')),
  add column solve_attempts smallint not null default 0,
  add column solve_error text,
  add column solve_claimed_at timestamptz,
  add column solve_submitted_at timestamptz,
  add column astrometry_submission_id bigint,
  add column astrometry_job_id bigint,
  add column solved_at timestamptz,
  -- Centre of the photo (J2000), its size, scale and rotation as Astrometry.net reports them.
  add column sky_ra_deg double precision check (sky_ra_deg >= 0 and sky_ra_deg < 360),
  add column sky_dec_deg double precision check (sky_dec_deg between -90 and 90),
  add column sky_radius_deg real,
  add column field_width_deg real,
  add column field_height_deg real,
  add column pixel_scale_arcsec real,
  add column orientation_deg real,
  add column parity real,
  -- The full sky mapping (FITS WCS with SIP distortion) for the uploaded image size.
  add column wcs jsonb,
  add check (solve_status <> 'solved' or (sky_ra_deg is not null and sky_dec_deg is not null and wcs is not null));

create index posts_solve_queue_idx on public.posts (solve_status, solve_claimed_at)
  where solve_status in ('pending', 'submitting', 'submitted');

grant insert (solve_requested) on public.posts to authenticated;

-- What the user chose decides the starting state, whatever else is sent.
create function public.set_post_solve_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.solve_status := case when new.solve_requested then 'pending' else 'skipped' end;
  return new;
end;
$$;

create trigger posts_set_solve_status
  before insert on public.posts
  for each row execute function public.set_post_solve_status();

-- Catalogue objects inside a solved photo, most notable first (rank 1), with their pixel position
-- in the uploaded image (FITS convention: the first pixel's centre is 1, 1).
create table public.post_targets (
  post_id uuid not null references public.posts (id) on delete cascade,
  target_id text not null references public.targets (id) on update cascade on delete cascade,
  rank smallint not null check (rank >= 1),
  x real not null,
  y real not null,
  primary key (post_id, target_id)
);

create index post_targets_target_idx on public.post_targets (target_id, post_id);

alter table public.post_targets enable row level security;

revoke all on public.post_targets from anon, authenticated;
grant select on public.post_targets to authenticated;

create policy "Signed-in users can read objects in photos"
  on public.post_targets for select
  to authenticated
  using (true);

-- The steps below are only for the plate-solve function (service role).

-- Gives up on photos that could not be sent three times, or that Astrometry.net has not finished
-- within 30 minutes.
create function public.plate_solve_expire()
returns void
language sql
set search_path = ''
as $$
  update public.posts
  set solve_status = 'failed', solve_error = 'The photo could not be sent to Astrometry.net.'
  where solve_status = 'submitting' and solve_attempts >= 3 and solve_claimed_at < now() - interval '10 minutes';

  update public.posts
  set solve_status = 'failed', solve_error = 'Astrometry.net did not finish within 30 minutes.'
  where solve_status = 'submitted' and solve_submitted_at < now() - interval '30 minutes';
$$;

-- Takes up to max_posts photos waiting to be sent. Locked rows are skipped, so two runs never
-- take the same photo. A run that stopped half way is retried after 10 minutes.
create function public.plate_solve_claim_uploads(max_posts integer)
returns table (id uuid, image_path text, solve_attempts smallint)
language sql
set search_path = ''
as $$
  update public.posts p
  set solve_status = 'submitting', solve_claimed_at = now(), solve_attempts = p.solve_attempts + 1
  where p.id in (
    select q.id
    from public.posts q
    where q.solve_attempts < 3
      and (q.solve_status = 'pending'
        or (q.solve_status = 'submitting' and q.solve_claimed_at < now() - interval '10 minutes'))
    order by q.created_at
    limit max_posts
    for update skip locked
  )
  returning p.id, p.image_path, p.solve_attempts;
$$;

-- Takes up to max_posts sent photos not checked in the last 45 seconds.
create function public.plate_solve_claim_checks(max_posts integer)
returns table (id uuid, astrometry_submission_id bigint, astrometry_job_id bigint, image_width integer, image_height integer)
language sql
set search_path = ''
as $$
  update public.posts p
  set solve_claimed_at = now()
  where p.id in (
    select q.id
    from public.posts q
    where q.solve_status = 'submitted' and q.solve_claimed_at < now() - interval '45 seconds'
    order by q.solve_claimed_at
    limit max_posts
    for update skip locked
  )
  returning p.id, p.astrometry_submission_id, p.astrometry_job_id, p.image_width, p.image_height;
$$;

-- Catalogue objects within radius_deg of a point, most notable first: Messier and Caldwell
-- objects, then named ones, then brightest.
create function public.plate_solve_candidates(center_ra_deg double precision, center_dec_deg double precision, radius_deg double precision)
returns table (id text, ra_deg double precision, dec_deg double precision)
language sql
stable
set search_path = ''
as $$
  with c as (
    select
      cos(radians(center_dec_deg)) * cos(radians(center_ra_deg)) as x,
      cos(radians(center_dec_deg)) * sin(radians(center_ra_deg)) as y,
      sin(radians(center_dec_deg)) as z,
      least(radius_deg, 180) as r
  )
  select t.id, t.ra_deg, t.dec_deg
  from public.targets t
  cross join c
  where t.dec_deg between center_dec_deg - c.r and center_dec_deg + c.r
    and t.x * c.x + t.y * c.y + t.z * c.z >= cos(radians(c.r))
  order by
    (t.messier is not null or t.caldwell is not null) desc,
    cardinality(t.common_names) > 0 desc,
    t.magnitude asc nulls last,
    t.id
  limit 5000;
$$;

-- Saves a solved photo and the objects in it in one step.
create function public.plate_solve_save(post uuid, result jsonb, objects jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.posts
  set
    solve_status = 'solved',
    solve_error = null,
    solved_at = now(),
    sky_ra_deg = (result ->> 'ra_deg')::double precision,
    sky_dec_deg = (result ->> 'dec_deg')::double precision,
    sky_radius_deg = (result ->> 'radius_deg')::real,
    field_width_deg = (result ->> 'width_deg')::real,
    field_height_deg = (result ->> 'height_deg')::real,
    pixel_scale_arcsec = (result ->> 'pixel_scale_arcsec')::real,
    orientation_deg = (result ->> 'orientation_deg')::real,
    parity = (result ->> 'parity')::real,
    wcs = result -> 'wcs'
  where id = post and solve_status = 'submitted';
  if not found then
    return;
  end if;

  delete from public.post_targets where post_id = post;
  insert into public.post_targets (post_id, target_id, rank, x, y)
  select post, o ->> 'id', (o ->> 'rank')::smallint, (o ->> 'x')::real, (o ->> 'y')::real
  from jsonb_array_elements(objects) as o;
end;
$$;

revoke execute on function public.plate_solve_expire() from public, anon, authenticated;
revoke execute on function public.plate_solve_claim_uploads(integer) from public, anon, authenticated;
revoke execute on function public.plate_solve_claim_checks(integer) from public, anon, authenticated;
revoke execute on function public.plate_solve_candidates(double precision, double precision, double precision) from public, anon, authenticated;
revoke execute on function public.plate_solve_save(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.plate_solve_expire() to service_role;
grant execute on function public.plate_solve_claim_uploads(integer) to service_role;
grant execute on function public.plate_solve_claim_checks(integer) to service_role;
grant execute on function public.plate_solve_candidates(double precision, double precision, double precision) to service_role;
grant execute on function public.plate_solve_save(uuid, jsonb, jsonb) to service_role;

-- How many posts show a target (tagged by the author or found in the photo) or are by a person.
create function public.count_posts(target text default null, author uuid default null)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer
  from public.posts p
  where (count_posts.author is null or p.user_id = count_posts.author)
    and (
      count_posts.target is null
      or p.target_id = count_posts.target
      or exists (select 1 from public.post_targets pt where pt.post_id = p.id and pt.target_id = count_posts.target)
    );
$$;

revoke execute on function public.count_posts(text, uuid) from public, anon;
grant execute on function public.count_posts(text, uuid) to authenticated;

-- The feed now also returns the solve result and the objects found in each photo, and a target
-- filter also matches photos where the target was found.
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
      select jsonb_agg(jsonb_build_object('id', ot.id, 'name', coalesce(ot.common_names[1], ot.designation)) order by pt.rank)
      from public.post_targets pt
      join public.targets ot on ot.id = pt.target_id
      where pt.post_id = p.id
    ), '[]'::jsonb)
  from public.posts p
  join public.profiles pr on pr.id = p.user_id
  left join public.targets t on t.id = p.target_id
  cross join f
  where (before_created_at is null or (p.created_at, p.id) < (before_created_at, coalesce(before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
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

revoke execute on function public.feed_posts(timestamptz, uuid, text, text, text, uuid, integer) from public, anon;
grant execute on function public.feed_posts(timestamptz, uuid, text, text, text, uuid, integer) to authenticated;

-- Every minute, while any photo is waiting, Supabase Cron calls the plate-solve function. The
-- project URL and the secret key are read from Vault (entries 'project_url' and
-- 'plate_solve_secret_key'), so neither is stored in this file.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'plate-solve',
  '* * * * *',
  $$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/plate-solve',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'plate_solve_secret_key')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 150000
    )
    where exists (select 1 from public.posts where solve_status in ('pending', 'submitting', 'submitted'))
      and exists (select 1 from vault.decrypted_secrets where name = 'project_url')
      and exists (select 1 from vault.decrypted_secrets where name = 'plate_solve_secret_key');
  $$
);
