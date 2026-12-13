export type NearbyPerson = {
  id: string;
  username: string;
  avatar_path: string | null;
  latitude: number;
  longitude: number;
  postCount: number;
  targets: string[];
};

/** Sample data for the nearby previews until the backend serves real nearby people. */
export const SAMPLE_CENTER = { latitude: 33.68, longitude: 73.05 };

export const SAMPLE_PEOPLE: NearbyPerson[] = [
  { id: "s1", username: "orion_hunter", avatar_path: null, latitude: 33.76, longitude: 73.17, postCount: 14, targets: ["Orion Nebula", "Pleiades", "Andromeda Galaxy"] },
  { id: "s2", username: "dark_skies_pk", avatar_path: null, latitude: 33.55, longitude: 72.93, postCount: 8, targets: ["Lagoon Nebula", "Trifid Nebula"] },
  { id: "s3", username: "nightowl", avatar_path: null, latitude: 33.82, longitude: 72.86, postCount: 21, targets: ["Andromeda Galaxy", "Triangulum Galaxy"] },
  { id: "s4", username: "m42_fan", avatar_path: null, latitude: 33.55, longitude: 73.2, postCount: 5, targets: ["Orion Nebula"] },
  { id: "s5", username: "astro_ali", avatar_path: null, latitude: 33.9, longitude: 73.35, postCount: 33, targets: ["Pleiades", "Lagoon Nebula", "Eagle Nebula"] },
  { id: "s6", username: "starlight", avatar_path: null, latitude: 33.4, longitude: 72.8, postCount: 11, targets: ["Eagle Nebula", "Trifid Nebula"] },
  { id: "s7", username: "galaxy_gazer", avatar_path: null, latitude: 34.05, longitude: 72.9, postCount: 7, targets: ["Triangulum Galaxy", "Whirlpool Galaxy"] },
  { id: "s8", username: "deep_sky_d", avatar_path: null, latitude: 33.3, longitude: 73.45, postCount: 18, targets: ["Whirlpool Galaxy", "Andromeda Galaxy"] },
];

const KM_PER_DEGREE = 111.2;

/** East and north offsets in km from `from` to `to`, accurate enough at nearby distances. */
export function offsetKm(from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }) {
  const east = (to.longitude - from.longitude) * KM_PER_DEGREE * Math.cos((from.latitude * Math.PI) / 180);
  const north = (to.latitude - from.latitude) * KM_PER_DEGREE;
  return { east, north, distance: Math.hypot(east, north) };
}

/** Pairs of people who have photographed at least one of the same objects. */
export function sharedTargetLinks(people: NearbyPerson[]) {
  const links: { a: NearbyPerson; b: NearbyPerson; shared: string[] }[] = [];
  people.forEach((a, i) => {
    people.slice(i + 1).forEach((b) => {
      const shared = a.targets.filter((target) => b.targets.includes(target));
      if (shared.length > 0) links.push({ a, b, shared });
    });
  });
  return links;
}
