/**
 * Plate solving queue, called every minute by Supabase Cron with the project's secret key.
 * Each run sends a few waiting photos to Astrometry.net and checks on photos already sent; a
 * solved photo gets its sky position and the catalogue objects inside its frame. The work is
 * split into small runs so each one ends well within the Edge Function time limit.
 */
import { withSupabase } from "npm:@supabase/server@1";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import * as astrometry from "./astrometry.ts";
import { isInFrame, parseFitsHeader, skyToPixel, wcsFromHeader } from "./wcs.ts";

const MAX_UPLOADS = 3;
const MAX_CHECKS = 10;
const MAX_ATTEMPTS = 3;
const MAX_OBJECTS = 50;
const BUCKET = "post-images";

type Upload = { id: string; image_path: string; solve_attempts: number };
type Check = {
  id: string;
  astrometry_submission_id: number;
  astrometry_job_id: number | null;
  image_width: number;
  image_height: number;
};

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function rpc<T>(db: SupabaseClient, name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data as T;
}

async function update(db: SupabaseClient, id: string, changes: Record<string, unknown>): Promise<void> {
  const { error } = await db.from("posts").update(changes).eq("id", id);
  if (error) throw new Error(`Updating post ${id}: ${error.message}`);
}

async function send(db: SupabaseClient, session: string, post: Upload): Promise<string> {
  try {
    const { data, error } = await db.storage.from(BUCKET).download(post.image_path);
    if (error) throw new Error(`Reading the photo: ${error.message}`);
    const submissionId = await astrometry.upload(session, data, `${post.id}.jpg`);
    const now = new Date().toISOString();
    await update(db, post.id, {
      solve_status: "submitted",
      astrometry_submission_id: submissionId,
      solve_submitted_at: now,
      solve_claimed_at: now,
      solve_error: null,
    });
    return "sent";
  } catch (error) {
    const lastTry = post.solve_attempts >= MAX_ATTEMPTS;
    await update(db, post.id, {
      solve_status: lastTry ? "failed" : "pending",
      solve_error: lastTry ? "The photo could not be sent to Astrometry.net." : message(error),
    });
    return lastTry ? "failed" : "will retry";
  }
}

/** Objects inside the frame, most notable first, with their pixel positions. */
async function objectsInFrame(db: SupabaseClient, wcs: ReturnType<typeof wcsFromHeader>, calibration: astrometry.Calibration) {
  const candidates = await rpc<{ id: string; ra_deg: number; dec_deg: number }[]>(db, "plate_solve_candidates", {
    center_ra_deg: calibration.ra,
    center_dec_deg: calibration.dec,
    radius_deg: calibration.radius * 1.05,
  });
  const found = [];
  for (const candidate of candidates) {
    const position = skyToPixel(wcs, candidate.ra_deg, candidate.dec_deg);
    if (position && isInFrame(wcs, position)) {
      found.push({ id: candidate.id, rank: found.length + 1, x: position.x, y: position.y });
      if (found.length === MAX_OBJECTS) break;
    }
  }
  return found;
}

async function check(db: SupabaseClient, post: Check): Promise<string> {
  let jobId = post.astrometry_job_id;
  if (jobId === null) {
    const submission = await astrometry.submissionStatus(post.astrometry_submission_id);
    jobId = submission.jobs.find((job): job is number => typeof job === "number") ?? null;
    if (jobId === null) return "queued";
    await update(db, post.id, { astrometry_job_id: jobId });
  }

  const status = await astrometry.jobStatus(jobId);
  if (status === "solving") return "solving";
  if (status === "failure") {
    await update(db, post.id, {
      solve_status: "failed",
      solve_error: "Astrometry.net could not match the stars in this photo.",
    });
    return "not solved";
  }

  const calibration = await astrometry.calibration(jobId);
  const wcs = wcsFromHeader(parseFitsHeader(await astrometry.wcsHeader(jobId)));
  if (wcs.imageWidth !== post.image_width || wcs.imageHeight !== post.image_height) {
    throw new Error(`Sky mapping is for ${wcs.imageWidth}x${wcs.imageHeight}, photo is ${post.image_width}x${post.image_height}`);
  }
  const objects = await objectsInFrame(db, wcs, calibration);
  await rpc(db, "plate_solve_save", {
    post: post.id,
    result: {
      ra_deg: calibration.ra,
      dec_deg: calibration.dec,
      radius_deg: calibration.radius,
      width_deg: calibration.width_arcsec / 3600,
      height_deg: calibration.height_arcsec / 3600,
      pixel_scale_arcsec: calibration.pixscale,
      orientation_deg: calibration.orientation,
      parity: calibration.parity,
      wcs,
    },
    objects,
  });
  return `solved, ${objects.length} objects`;
}

export default {
  fetch: withSupabase({ auth: "secret" }, async (_req, ctx) => {
    const db = ctx.supabaseAdmin;
    const apiKey = Deno.env.get("ASTROMETRY_API_KEY");
    if (!apiKey) return Response.json({ error: "ASTROMETRY_API_KEY is not set" }, { status: 500 });

    await rpc(db, "plate_solve_expire");
    const checks = await rpc<Check[]>(db, "plate_solve_claim_checks", { max_posts: MAX_CHECKS });
    const results: Record<string, string> = {};

    for (const post of checks) {
      try {
        results[post.id] = await check(db, post);
      } catch (error) {
        results[post.id] = `check failed, will retry: ${message(error)}`;
      }
    }

    let session: string | null = null;
    try {
      session = await astrometry.login(apiKey);
    } catch (error) {
      results.login = `failed, photos wait for the next run: ${message(error)}`;
    }
    if (session) {
      const uploads = await rpc<Upload[]>(db, "plate_solve_claim_uploads", { max_posts: MAX_UPLOADS });
      for (const post of uploads) results[post.id] = await send(db, session, post);
    }

    return Response.json({ results });
  }),
};
