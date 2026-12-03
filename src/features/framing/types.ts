export interface StarRecord {
  i: number; // id
  n?: string; // name
  r: number; // right ascension
  d: number; // declination
  m: number; // apparent magnitude
  c: number; // tint
}

export interface SkyVector {
  id: number;
  name?: string;
  mag: number;
  tint: number;
  vx: number;
  vy: number;
  vz: number;
}

export interface ProjectedStar {
  id: number;
  name?: string;
  x: number;
  y: number;
  radius: number;
  color: string;
  mag: number;
}
