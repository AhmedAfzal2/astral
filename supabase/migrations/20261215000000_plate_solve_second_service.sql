-- Steersman becomes the second plate solving service, for photos Astrometry.net cannot take or
-- cannot match. The plate-solve function decides which one to use; this remembers the photos
-- Steersman has already looked at without a match, so it is not asked about them again.

alter table public.posts add column steersman_tried boolean not null default false;

-- Gives up on photos that could not be sent three times. Photos Astrometry.net does not finish
-- in time are now passed to Steersman by the function instead of failing here.
create or replace function public.plate_solve_expire()
returns void
language sql
set search_path = ''
as $$
  update public.posts
  set solve_status = 'failed', solve_error = 'The photo could not be sent to be solved.'
  where solve_status = 'submitting' and solve_attempts >= 3 and solve_claimed_at < now() - interval '10 minutes';
$$;

drop function public.plate_solve_claim_uploads(integer);
drop function public.plate_solve_claim_checks(integer);

-- Takes up to max_posts waiting photos. While Astrometry.net is unavailable, photos Steersman has
-- already tried keep waiting. Locked rows are skipped, so two runs never take the same photo. A
-- run that stopped half way is retried after 10 minutes.
create function public.plate_solve_claim_uploads(max_posts integer, astrometry_available boolean default true)
returns table (id uuid, image_path text, image_width integer, image_height integer, solve_attempts smallint, steersman_tried boolean)
language sql
set search_path = ''
as $$
  update public.posts p
  set solve_status = 'submitting', solve_claimed_at = now(), solve_attempts = p.solve_attempts + 1
  where p.id in (
    select q.id
    from public.posts q
    where q.solve_attempts < 3
      and (astrometry_available or not q.steersman_tried)
      and (q.solve_status = 'pending'
        or (q.solve_status = 'submitting' and q.solve_claimed_at < now() - interval '10 minutes'))
    order by q.created_at
    limit max_posts
    for update skip locked
  )
  returning p.id, p.image_path, p.image_width, p.image_height, p.solve_attempts, p.steersman_tried;
$$;

-- Takes up to max_posts sent photos not checked in the last 45 seconds.
create function public.plate_solve_claim_checks(max_posts integer)
returns table (
  id uuid,
  image_path text,
  image_width integer,
  image_height integer,
  steersman_tried boolean,
  solve_submitted_at timestamptz,
  astrometry_submission_id bigint,
  astrometry_job_id bigint
)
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
  returning p.id, p.image_path, p.image_width, p.image_height, p.steersman_tried, p.solve_submitted_at,
    p.astrometry_submission_id, p.astrometry_job_id;
$$;

-- Saves a solved photo and the objects in it in one step. Steersman answers while the photo is
-- still being sent, so that state is accepted too.
create or replace function public.plate_solve_save(post uuid, result jsonb, objects jsonb)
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
  where id = post and solve_status in ('submitting', 'submitted');
  if not found then
    return;
  end if;

  delete from public.post_targets where post_id = post;
  insert into public.post_targets (post_id, target_id, rank, x, y)
  select post, o ->> 'id', (o ->> 'rank')::smallint, (o ->> 'x')::real, (o ->> 'y')::real
  from jsonb_array_elements(objects) as o;
end;
$$;

revoke execute on function public.plate_solve_claim_uploads(integer, boolean) from public, anon, authenticated;
revoke execute on function public.plate_solve_claim_checks(integer) from public, anon, authenticated;
grant execute on function public.plate_solve_claim_uploads(integer, boolean) to service_role;
grant execute on function public.plate_solve_claim_checks(integer) to service_role;
