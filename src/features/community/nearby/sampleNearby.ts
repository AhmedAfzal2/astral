export type NearbyPhoto = { object: string; image: number };

export type NearbyPerson = {
  id: string;
  username: string;
  avatar_path: string | null;
  latitude: number;
  longitude: number;
  postCount: number;
  /** Their latest photos, newest first. */
  photos: NearbyPhoto[];
};

const ORION = { object: "Orion Nebula", image: require("@/assets/images/sky-map/orion.jpg") };
const ANDROMEDA = { object: "Andromeda Galaxy", image: require("@/assets/images/sky-map/andromeda.jpg") };
const HEART = { object: "Heart Nebula", image: require("@/assets/images/sky-map/heart.jpg") };
const NORTH_AMERICA = { object: "North America Nebula", image: require("@/assets/images/nearby/north-america.jpg") };
const SWAN = { object: "Swan Nebula", image: require("@/assets/images/nearby/swan.jpg") };
const ROSETTE = { object: "Rosette Nebula", image: require("@/assets/images/nearby/rosette.jpg") };
const HERCULES = { object: "Hercules Cluster", image: require("@/assets/images/nearby/hercules.jpg") };
const LAGOON = { object: "Lagoon Nebula", image: require("@/assets/images/nearby/lagoon.jpg") };
const EAGLE = { object: "Eagle Nebula", image: require("@/assets/images/nearby/eagle.jpg") };
const VEIL = { object: "Veil Nebula", image: require("@/assets/images/nearby/veil.jpg") };
const ANTARES = { object: "Antares", image: require("@/assets/images/nearby/antares.jpg") };

/** Sample data for the nearby pages until the backend serves real nearby people. */
export const SAMPLE_CENTER = { latitude: 33.66, longitude: 72.96 };

export const SAMPLE_PEOPLE: NearbyPerson[] = [
  { id: "s1", username: "orionhunter", avatar_path: null, latitude: 33.783, longitude: 73.184, postCount: 14, photos: [NORTH_AMERICA, SWAN, ORION] },
  { id: "s2", username: "m42_fan", avatar_path: null, latitude: 33.583, longitude: 73.235, postCount: 5, photos: [ORION, ANDROMEDA, LAGOON] },
  { id: "s3", username: "nightowl", avatar_path: null, latitude: 33.667, longitude: 72.779, postCount: 21, photos: [ROSETTE, SWAN, HEART] },
  { id: "s4", username: "starlight", avatar_path: null, latitude: 33.405, longitude: 72.788, postCount: 11, photos: [HERCULES, HEART, VEIL] },
  { id: "s5", username: "skywatch", avatar_path: null, latitude: 33.256, longitude: 73.006, postCount: 8, photos: [ANDROMEDA, EAGLE, ANTARES] },
];

const KM_PER_DEGREE = 111.2;

/** East and north offsets in km from `from` to `to`, accurate enough at nearby distances. */
export function offsetKm(from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }) {
  const east = (to.longitude - from.longitude) * KM_PER_DEGREE * Math.cos((from.latitude * Math.PI) / 180);
  const north = (to.latitude - from.latitude) * KM_PER_DEGREE;
  return { east, north, distance: Math.hypot(east, north) };
}

/** Pairs of people who have photographed at least one of the same objects. */
export function sharedObjectLinks(people: NearbyPerson[]) {
  const links: { a: NearbyPerson; b: NearbyPerson }[] = [];
  people.forEach((a, i) => {
    people.slice(i + 1).forEach((b) => {
      if (a.photos.some((photo) => b.photos.some((other) => other.object === photo.object))) links.push({ a, b });
    });
  });
  return links;
}
