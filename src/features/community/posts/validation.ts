/**
 * Checks the new-post form. Limits match the checks on public.posts, so anything that passes
 * here is accepted by the database. Every field except the photo is optional.
 */

export type PostForm = {
  caption: string;
  telescope: string;
  camera: string;
  mount: string;
  filters: string;
  focalLength: string;
  subExposure: string;
  subCount: string;
  capturedOn: string;
};

export type PostDetails = {
  caption: string | null;
  telescope: string | null;
  camera: string | null;
  mount: string | null;
  filters: string | null;
  focal_length_mm: number | null;
  sub_exposure_s: number | null;
  sub_count: number | null;
  captured_on: string | null;
};

export type PostFormErrors = Partial<Record<keyof PostForm, string>>;

export const EMPTY_POST_FORM: PostForm = {
  caption: "",
  telescope: "",
  camera: "",
  mount: "",
  filters: "",
  focalLength: "",
  subExposure: "",
  subCount: "",
  capturedOn: "",
};

export const MAX_CAPTION_LENGTH = 2000;
export const MAX_EQUIPMENT_LENGTH = 100;

function text(value: string, max: number, label: string): { value: string | null; error?: string } {
  const trimmed = value.trim();
  if (trimmed === "") return { value: null };
  if (trimmed.length > max) return { value: null, error: `${label} can be at most ${max} characters.` };
  return { value: trimmed };
}

/** Accepts "8", "8.5" or "8,5" (decimal comma), nothing else. */
function decimal(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : null;
}

function wholeNumber(value: string): number | null {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

/** A real calendar date written YYYY-MM-DD. */
function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Today's date on the phone, as YYYY-MM-DD. */
export function localDate(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** `today` is YYYY-MM-DD on the phone; a photo can't be from later than that. */
export function validatePostForm(form: PostForm, today: string): { details: PostDetails; errors: PostFormErrors } {
  const errors: PostFormErrors = {};

  const caption = text(form.caption, MAX_CAPTION_LENGTH, "The caption");
  const telescope = text(form.telescope, MAX_EQUIPMENT_LENGTH, "Telescope or lens");
  const camera = text(form.camera, MAX_EQUIPMENT_LENGTH, "Camera");
  const mount = text(form.mount, MAX_EQUIPMENT_LENGTH, "Mount");
  const filters = text(form.filters, MAX_EQUIPMENT_LENGTH, "Filters");
  for (const [key, result] of [
    ["caption", caption],
    ["telescope", telescope],
    ["camera", camera],
    ["mount", mount],
    ["filters", filters],
  ] as const) {
    if (result.error) errors[key] = result.error;
  }

  let focalLength: number | null = null;
  if (form.focalLength.trim() !== "") {
    focalLength = wholeNumber(form.focalLength);
    if (focalLength === null || focalLength < 1 || focalLength > 100000) {
      errors.focalLength = "Enter the focal length in mm, as a whole number.";
      focalLength = null;
    }
  }

  let subExposure: number | null = null;
  if (form.subExposure.trim() !== "") {
    subExposure = decimal(form.subExposure);
    if (subExposure === null || subExposure <= 0 || subExposure > 86400) {
      errors.subExposure = "Enter the length of one exposure in seconds.";
      subExposure = null;
    }
  }

  let subCount: number | null = null;
  if (form.subCount.trim() !== "") {
    subCount = wholeNumber(form.subCount);
    if (subCount === null || subCount < 1 || subCount > 100000) {
      errors.subCount = "Enter how many exposures, as a whole number.";
      subCount = null;
    }
  }
  if (form.subExposure.trim() !== "" && form.subCount.trim() === "") errors.subCount = "Enter how many exposures too.";
  if (form.subCount.trim() !== "" && form.subExposure.trim() === "") errors.subExposure = "Enter the length of one exposure too.";

  let capturedOn: string | null = null;
  const date = form.capturedOn.trim();
  if (date !== "") {
    if (!isCalendarDate(date)) errors.capturedOn = "Write the date as YYYY-MM-DD, for example 2026-12-07.";
    else if (date > today) errors.capturedOn = "The date can't be in the future.";
    else if (date < "1900-01-01") errors.capturedOn = "Check the year.";
    else capturedOn = date;
  }

  return {
    details: {
      caption: caption.value,
      telescope: telescope.value,
      camera: camera.value,
      mount: mount.value,
      filters: filters.value,
      focal_length_mm: focalLength,
      sub_exposure_s: subExposure,
      sub_count: subCount,
      captured_on: capturedOn,
    },
    errors,
  };
}

/** "2h 30m", "45m", "30s": total integration time for display. */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.round(totalSeconds);
  if (seconds < 60) return `${seconds}s`;
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

/** Rounds a coordinate to one decimal place (about 11 km), as stored. */
export function roundCoordinate(value: number): number {
  return Math.round(value * 10) / 10;
}
