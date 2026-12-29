import type { LatLngPoint, StageDoc } from '../types';

const EARTH_RADIUS_M = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(a: LatLngPoint, b: LatLngPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatDistance(meters: number | null | undefined): string {
  if (meters == null || !Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

/**
 * Parses a WKT string (POINT, POLYGON, or MULTIPOLYGON) into an array of LatLng points.
 * For POINT, returns a single-element array. For polygons, returns the outer ring.
 */
export function parseWktToPolygon(wkt: string): LatLngPoint[] {
  if (!wkt || typeof wkt !== 'string') return [];
  const trimmed = wkt.trim();
  const upper = trimmed.toUpperCase();

  // Extract coordinate pairs inside the first innermost polygon/point ring
  if (upper.startsWith('POINT')) {
    const match = trimmed.match(/POINT\s*(?:Z|M|ZM)?\s*\(\s*([-\d.]+)\s+([-\d.]+)/i);
    if (!match) return [];
    const lng = Number(match[1]);
    const lat = Number(match[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    return [{ lat, lng }];
  }

  if (upper.startsWith('MULTIPOLYGON') || upper.startsWith('POLYGON')) {
    // Match first ring enclosed in parentheses with no nested parens
    const ringMatch = trimmed.match(/\(([^()]+)\)/);
    if (!ringMatch) return [];
    const pairs = ringMatch[1].split(',');
    const pts: LatLngPoint[] = [];
    for (const pair of pairs) {
      const parts = pair.trim().split(/\s+/);
      if (parts.length < 2) continue;
      const lng = Number(parts[0]);
      const lat = Number(parts[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        pts.push({ lat, lng });
      }
    }
    return pts;
  }

  return [];
}

/**
 * Builds a clean WKT POLYGON string from LatLng vertices (kept compact for Firestore limits).
 */
export function polygonToWkt(points: LatLngPoint[]): string {
  if (points.length < 3) return '';
  const ring = [...points];
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (Math.abs(first.lat - last.lat) > 1e-7 || Math.abs(first.lng - last.lng) > 1e-7) {
    ring.push(first);
  }
  const coords = ring
    .map((p) => `${p.lng.toFixed(6)} ${p.lat.toFixed(6)}`)
    .join(', ');
  return `POLYGON((${coords}))`;
}

export function computeCentroidAndRadius(points: LatLngPoint[]): {
  lat: number;
  lng: number;
  radiusMeters: number;
} {
  if (points.length === 0) {
    return { lat: 41.6523, lng: -4.7245, radiusMeters: 45 };
  }
  if (points.length === 1) {
    return { lat: points[0].lat, lng: points[0].lng, radiusMeters: 40 };
  }
  let latSum = 0;
  let lngSum = 0;
  // Drop closing duplicate vertex if present
  const unique =
    points.length > 2 &&
    Math.abs(points[0].lat - points[points.length - 1].lat) < 1e-7 &&
    Math.abs(points[0].lng - points[points.length - 1].lng) < 1e-7
      ? points.slice(0, -1)
      : points;

  for (const p of unique) {
    latSum += p.lat;
    lngSum += p.lng;
  }
  const center = { lat: latSum / unique.length, lng: lngSum / unique.length };
  let maxDist = 0;
  for (const p of unique) {
    const d = haversineDistanceMeters(center, p);
    if (d > maxDist) maxDist = d;
  }
  return {
    lat: center.lat,
    lng: center.lng,
    radiusMeters: Math.max(20, Math.min(500, Math.round(maxDist || 40))),
  };
}

/**
 * Ray-casting point-in-polygon check (works accurately at city geofence scale).
 */
export function isPointInPolygon(point: LatLngPoint, polygon: LatLngPoint[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;
    const intersect =
      yi > point.lat !== yj > point.lat &&
      point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isInsideStageGeofence(
  userLoc: LatLngPoint,
  stage: Pick<StageDoc, 'lat' | 'lng' | 'radiusMeters' | 'polygonWkt'>
): { inside: boolean; distanceMeters: number } {
  const distanceMeters = Math.round(
    haversineDistanceMeters(userLoc, { lat: stage.lat, lng: stage.lng })
  );
  if (stage.polygonWkt) {
    const poly = parseWktToPolygon(stage.polygonWkt);
    if (poly.length >= 3) {
      if (isPointInPolygon(userLoc, poly)) {
        return { inside: true, distanceMeters: 0 };
      }
      // Small GPS buffer (8m) near edge of city buildings
      return { inside: distanceMeters <= Math.max(15, stage.radiusMeters * 0.35), distanceMeters };
    }
  }
  return {
    inside: distanceMeters <= stage.radiusMeters,
    distanceMeters,
  };
}
