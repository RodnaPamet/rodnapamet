/** An area as rings of x and y, one after another. A hole is a ring as well. */
export type Rings = readonly Float64Array[];

/** Where a place is, in degrees. */
export interface Point {
  readonly latitude: number;
  readonly longitude: number;
}

/** Bytes before the shape, by the kind of box that the file keeps around it. */
const BOX = [0, 32, 48, 48, 64];
const POLYGON = 3;
const MULTIPOLYGON = 6;

/** Reads an area the way GeoPackage writes it: https://www.geopackage.org/spec/#gpb_format */
export function ringsOf(blob: Uint8Array): Rings {
  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  const rings: Float64Array[] = [];
  let at = 8 + (BOX[(view.getUint8(3) >> 1) & 7] ?? 0);

  const readShape = () => {
    const isLittle = view.getUint8(at) === 1;
    const kind = view.getUint32(at + 1, isLittle);
    const count = view.getUint32(at + 5, isLittle);
    at += 9;
    if (kind === MULTIPOLYGON) {
      for (let part = 0; part < count; part += 1) readShape();
    } else if (kind === POLYGON) {
      for (let part = 0; part < count; part += 1) {
        const ring = new Float64Array(2 * view.getUint32(at, isLittle));
        at += 4;
        for (let n = 0; n < ring.length; n += 1) ring[n] = view.getFloat64(at + 8 * n, isLittle);
        at += 8 * ring.length;
        rings.push(ring);
      }
    } else {
      throw new Error(`An area of the kind ${kind} is not known here.`);
    }
  };
  readShape();
  return rings;
}

/** The official borders are drawn in metres: BGS 2005, UTM zone 35 north (EPSG:9391). */
const ELLIPSOID = { a: 6_378_137, f: 1 / 298.257222101 };
const ZONE = { middle: 27, scale: 0.9996, east: 500_000 };

/** Metres to the east and north for a point in degrees, by the formulas of J. P. Snyder (1987), p. 61. */
export function toMetres({ latitude, longitude }: Point): [x: number, y: number] {
  const { a, f } = ELLIPSOID;
  const e2 = f * (2 - f);
  const second = e2 / (1 - e2);
  const phi = (latitude * Math.PI) / 180;
  const nu = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
  const T = Math.tan(phi) ** 2;
  const C = second * Math.cos(phi) ** 2;
  const A = (((longitude - ZONE.middle) * Math.PI) / 180) * Math.cos(phi);
  const M =
    a *
    ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * phi -
      ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * phi) +
      ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * phi) -
      ((35 * e2 ** 3) / 3072) * Math.sin(6 * phi));
  const x =
    A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T ** 2 + 72 * C - 58 * second) * A ** 5) / 120;
  const y =
    A ** 2 / 2 +
    ((5 - T + 9 * C + 4 * C ** 2) * A ** 4) / 24 +
    ((61 - 58 * T + T ** 2 + 600 * C - 330 * second) * A ** 6) / 720;
  return [ZONE.east + ZONE.scale * nu * x, ZONE.scale * (M + nu * Math.tan(phi) * y)];
}

/** The opposite of `toMetres`, by the formulas on page 63. */
export function toDegrees([x, y]: readonly [x: number, y: number]): Point {
  const { a, f } = ELLIPSOID;
  const e2 = f * (2 - f);
  const second = e2 / (1 - e2);
  const flat = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const mu = y / ZONE.scale / (a * (1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256));
  const phi =
    mu +
    ((3 * flat) / 2 - (27 * flat ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * flat ** 2) / 16 - (55 * flat ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * flat ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * flat ** 4) / 512) * Math.sin(8 * mu);
  const C = second * Math.cos(phi) ** 2;
  const T = Math.tan(phi) ** 2;
  const bend = 1 - e2 * Math.sin(phi) ** 2;
  const nu = a / Math.sqrt(bend);
  const rho = (a * (1 - e2)) / bend ** 1.5;
  const D = (x - ZONE.east) / (nu * ZONE.scale);
  const north =
    D ** 2 / 2 -
    ((5 + 3 * T + 10 * C - 4 * C ** 2 - 9 * second) * D ** 4) / 24 +
    ((61 + 90 * T + 298 * C + 45 * T ** 2 - 252 * second - 3 * C ** 2) * D ** 6) / 720;
  const east =
    D -
    ((1 + 2 * T + C) * D ** 3) / 6 +
    ((5 - 2 * C + 28 * T - 3 * C ** 2 + 8 * second + 24 * T ** 2) * D ** 5) / 120;
  return {
    latitude: ((phi - ((nu * Math.tan(phi)) / rho) * north) * 180) / Math.PI,
    longitude: ZONE.middle + ((east / Math.cos(phi)) * 180) / Math.PI,
  };
}

/** Whether a point lies in an area: from there a line to the east crosses the rings an odd number of times. */
export function contains(rings: Rings, [x, y]: readonly [x: number, y: number]): boolean {
  let isInside = false;
  for (const ring of rings) {
    let [fromX, fromY] = ring.subarray(-2) as unknown as [number, number];
    for (let n = 0; n < ring.length; n += 2) {
      const [toX, toY] = ring.subarray(n, n + 2) as unknown as [number, number];
      const crosses = fromY > y !== toY > y;
      if (crosses && x < ((toX - fromX) * (y - fromY)) / (toY - fromY) + fromX) {
        isInside = !isInside;
      }
      [fromX, fromY] = [toX, toY];
    }
  }
  return isInside;
}
