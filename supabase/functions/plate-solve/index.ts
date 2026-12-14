/**
 * Plate solving queue, called every minute by Supabase Cron with the project's secret key.
 * Each run sends a few waiting photos to Astrometry.net and checks on photos already sent. A
 * photo Astrometry.net cannot take, match or finish in time goes to Steersman instead. A solved
 * photo gets its sky position and the catalogue objects inside its frame. The work is split into
 * small runs so each one ends well within the Edge Function time limit.
 */
import { withSupabase } from "npm:@supabase/server@1";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import * as astrometry from "./astrometry.ts";
import * as steersman from "./steersman.ts";
import { isInFrame, parseFitsHeader, skyToPixel, type Wcs, wcsFromHeader } from "./wcs.ts";

const MAX_UPLOADS = 3;
const MAX_CHECKS = 10;
const MAX_ATTEMPTS = 3;
const MAX_OBJECTS = 50;
const ASTROMETRY_WAIT_MS = 30 * 60_000;
/** How long a photo Astrometry.net did not solve keeps trying to reach Steersman. */
const GIVE_UP_MS = 60 * 60_000;
const BUCKET = "post-images";

type Photo = { id: string; image_path: string; image_width: number; image_height: number; steersman_tried: boolean };
type Upload = Photo & { solve_attempts: number };
type Check = Photo & {
  solve_submitted_at: string;
  astrometry_submission_id: number;
  astrometry_job_id: number | null;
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

async function download(db: SupabaseClient, post: Photo): Promise<Blob> {
  const { data, error } = await db.storage.from(BUCKET).download(post.image_path);
  if (error) throw new Error(`Reading the photo: ${error.message}`);
  return data;
}

/** Objects inside the frame, most notable first, with their pixel positions. */
async function objectsInFrame(db: SupabaseClient, wcs: Wcs, calibration: astrometry.Calibration) {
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

async function save(db: SupabaseClient, post: Photo, wcs: Wcs, calibration: astrometry.Calibration): Promise<string> {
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

/** Tries Steersman once per photo. Returns null without a match; throws if it is unavailable. */
async function solveWithSteersman(db: SupabaseClient, post: Photo, image: Blob): Promise<string | null> {
  if (post.steersman_tried) return null;
  const reply = await steersman.solve(image);
  await update(db, post.id, { steersman_tried: true });
  if (reply.outcome !== "solved") return null;
  const { wcs, calibration } = steersman.readSolved(reply);
  return `${await save(db, post, wcs, calibration)} (Steersman)`;
}

/** Puts a photo back in the queue, or gives up if it has used all its attempts. */
async function retryLater(db: SupabaseClient, post: Upload, attempts: number, reason: string): Promise<string> {
  const lastTry = attempts >= MAX_ATTEMPTS;
  await update(db, post.id, {
    solve_status: lastTry ? "failed" : "pending",
    solve_attempts: attempts,
    solve_error: lastTry ? "The photo could not be sent to be solved." : reason,
  });
  return `${lastTry ? "failed" : "will retry"}: ${reason}`;
}

async function send(db: SupabaseClient, session: string | null, post: Upload): Promise<string> {
  let image: Blob;
  try {
    image = await download(db, post);
  } catch (error) {
    return await retryLater(db, post, post.solve_attempts, message(error));
  }

  const errors: string[] = [];
  if (session) {
    try {
      const submissionId = await astrometry.upload(session, image, `${post.id}.jpg`);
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
      errors.push(message(error));
    }
  } else {
    errors.push("Astrometry.net is unavailable");
  }

  try {
    const solved = await solveWithSteersman(db, post, image);
    if (solved) return solved;
    errors.push("Steersman found no match");
  } catch (error) {
    errors.push(message(error));
  }

  // Waiting for Astrometry.net to come back does not use up one of the photo's attempts.
  return await retryLater(db, post, session ? post.solve_attempts : post.solve_attempts - 1, errors.join("; "));
}

/** Passes a photo Astrometry.net did not solve to Steersman, and gives up if that fails too. */
async function useSecondService(db: SupabaseClient, post: Check, age: number): Promise<string> {
  try {
    const solved = await solveWithSteersman(db, post, await download(db, post));
    if (solved) return solved;
  } catch (error) {
    if (age < GIVE_UP_MS) throw error;
  }
  await update(db, post.id, {
    solve_status: "failed",
    solve_error: "The stars in this photo could not be matched.",
  });
  return "not solved";
}

async function check(db: SupabaseClient, astrometryAvailable: boolean, post: Check): Promise<string> {
  const age = Date.now() - Date.parse(post.solve_submitted_at);
  if (age > ASTROMETRY_WAIT_MS) return await useSecondService(db, post, age);
  if (!astrometryAvailable) return "waiting for Astrometry.net";

  let jobId = post.astrometry_job_id;
  if (jobId === null) {
    const submission = await astrometry.submissionStatus(post.astrometry_submission_id);
    jobId = submission.jobs.find((job): job is number => typeof job === "number") ?? null;
    if (jobId === null) return "queued";
    await update(db, post.id, { astrometry_job_id: jobId });
  }

  const status = await astrometry.jobStatus(jobId);
  if (status === "solving") return "solving";
  if (status === "failure") return await useSecondService(db, post, age);

  const calibration = await astrometry.calibration(jobId);
  const wcs = wcsFromHeader(parseFitsHeader(await astrometry.wcsHeader(jobId)));
  return await save(db, post, wcs, calibration);
}

export default {
  fetch: withSupabase({ auth: "secret" }, async (_req, ctx) => {
    const db = ctx.supabaseAdmin;
    const apiKey = Deno.env.get("ASTROMETRY_API_KEY");
    if (!apiKey) return Response.json({ error: "ASTROMETRY_API_KEY is not set" }, { status: 500 });

    const results: Record<string, string> = {};
    let session: string | null = null;
    try {
      session = await astrometry.login(apiKey);
    } catch (error) {
      results.login = `failed, using Steersman: ${message(error)}`;
    }

    await rpc(db, "plate_solve_expire");
    const checks = await rpc<Check[]>(db, "plate_solve_claim_checks", { max_posts: MAX_CHECKS });
    for (const post of checks) {
      try {
        results[post.id] = await check(db, session !== null, post);
      } catch (error) {
        results[post.id] = `check failed, will retry: ${message(error)}`;
      }
    }

    const uploads = await rpc<Upload[]>(db, "plate_solve_claim_uploads", {
      max_posts: MAX_UPLOADS,
      astrometry_available: session !== null,
    });
    for (const post of uploads) results[post.id] = await send(db, session, post);

    return Response.json({ results });
  }),
};
