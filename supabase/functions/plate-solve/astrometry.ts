/**
 * Client for the Astrometry.net web API (https://nova.astrometry.net/api_help, reference client
 * net/client/client.py in github.com/dstndstn/astrometry.net). Requests send their arguments as
 * JSON in a form field named request-json; there are no callbacks, so results are polled.
 */

const BASE = "https://nova.astrometry.net";
/** Astrometry.net asks programs that download files to send this Referer. */
const REFERER = `${BASE}/api/login`;
const TIMEOUT_MS = 30_000;

export type Calibration = {
  ra: number;
  dec: number;
  radius: number;
  pixscale: number;
  orientation: number;
  parity: number;
  width_arcsec: number;
  height_arcsec: number;
};

export type SubmissionStatus = { jobs: (number | null)[]; job_calibrations: [number, number][] };
export type JobStatus = "solving" | "success" | "failure";

type Reply = { status?: string; errormessage?: string; [key: string]: unknown };

async function call(path: string, init: RequestInit = {}): Promise<Reply> {
  const response = await fetch(`${BASE}/api/${path}`, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Astrometry.net answered ${response.status} to ${path}`);
  const reply = (await response.json()) as Reply;
  if (reply.status === "error") throw new Error(`Astrometry.net: ${reply.errormessage ?? "unknown error"} (${path})`);
  return reply;
}

function form(args: Record<string, unknown>): URLSearchParams {
  return new URLSearchParams({ "request-json": JSON.stringify(args) });
}

/** Starts a session with the account's API key. */
export async function login(apiKey: string): Promise<string> {
  const reply = await call("login", { method: "POST", body: form({ apikey: apiKey }) });
  if (typeof reply.session !== "string") throw new Error("Astrometry.net did not return a session");
  return reply.session;
}

/**
 * Sends a JPEG to be solved. It is private to our account: not listed publicly, and others may
 * not use or change it.
 */
export async function upload(session: string, image: Blob, filename: string): Promise<number> {
  const body = new FormData();
  body.append(
    "request-json",
    JSON.stringify({ session, publicly_visible: "n", allow_commercial_use: "n", allow_modifications: "n" }),
  );
  body.append("file", image, filename);
  const reply = await call("upload", { method: "POST", body });
  if (typeof reply.subid !== "number") throw new Error("Astrometry.net did not return a submission id");
  return reply.subid;
}

export async function submissionStatus(submissionId: number): Promise<SubmissionStatus> {
  const reply = await call(`submissions/${submissionId}`);
  return {
    jobs: Array.isArray(reply.jobs) ? (reply.jobs as (number | null)[]) : [],
    job_calibrations: Array.isArray(reply.job_calibrations) ? (reply.job_calibrations as [number, number][]) : [],
  };
}

export async function jobStatus(jobId: number): Promise<JobStatus> {
  const reply = await call(`jobs/${jobId}`);
  if (reply.status === "success" || reply.status === "failure") return reply.status;
  return "solving";
}

export async function calibration(jobId: number): Promise<Calibration> {
  const reply = await call(`jobs/${jobId}/calibration/`);
  for (const key of ["ra", "dec", "radius", "pixscale", "orientation", "parity", "width_arcsec", "height_arcsec"]) {
    if (typeof reply[key] !== "number") throw new Error(`Astrometry.net calibration has no ${key}`);
  }
  return reply as unknown as Calibration;
}

/** The solved photo's FITS WCS header, as text. */
export async function wcsHeader(jobId: number): Promise<string> {
  const response = await fetch(`${BASE}/wcs_file/${jobId}`, {
    headers: { Referer: REFERER },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Astrometry.net answered ${response.status} to wcs_file`);
  return new TextDecoder("latin1").decode(await response.arrayBuffer());
}
