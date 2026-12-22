import { QUANG_TRI_BOUNDS } from "@/config/geo";

/**
 * Equirectangular projection of lat/lng into the 0..1 box of the home map teaser.
 * Longitude is scaled by cos(latitude) so the province keeps a realistic aspect ratio.
 */
export const TEASER_BOUNDS = { minLat: 16.25, maxLat: 18.15, minLng: 105.58, maxLng: 107.42 } as const;

const midLatRad = (((TEASER_BOUNDS.minLat + TEASER_BOUNDS.maxLat) / 2) * Math.PI) / 180;
const widthUnits = (TEASER_BOUNDS.maxLng - TEASER_BOUNDS.minLng) * Math.cos(midLatRad);
const heightUnits = TEASER_BOUNDS.maxLat - TEASER_BOUNDS.minLat;

/** Width / height of the projected box (used for the SVG viewBox). */
export const TEASER_ASPECT = widthUnits / heightUnits;

export function projectToTeaser(latitude: number, longitude: number) {
  const x = ((longitude - TEASER_BOUNDS.minLng) * Math.cos(midLatRad)) / widthUnits;
  const y = (TEASER_BOUNDS.maxLat - latitude) / heightUnits;
  return { x: clamp01(x), y: clamp01(y) };
}

export function isInsideProvince(latitude: number, longitude: number) {
  return (
    latitude >= QUANG_TRI_BOUNDS.minLat &&
    latitude <= QUANG_TRI_BOUNDS.maxLat &&
    longitude >= QUANG_TRI_BOUNDS.minLng &&
    longitude <= QUANG_TRI_BOUNDS.maxLng
  );
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

/**
 * Outline of the province (Quảng Trị after the 2025 merger with Quảng Bình): the union of the two former provinces'
 * ADM1 boundaries from geoBoundaries (gbOpen VNM ADM1, public domain), simplified to ~105 points with Douglas-Peucker
 * (tolerance 0.006°). Illustration only, not a survey boundary. [latitude, longitude].
 */
export const PROVINCE_OUTLINE: Array<[number, number]> = [
  [17.1609, 107.0031],
  [17.0868, 107.1125],
  [17.0643, 107.1179],
  [17.0249, 107.1085],
  [16.9771, 107.1397],
  [16.9119, 107.192],
  [16.7741, 107.3615],
  [16.742, 107.389],
  [16.6466, 107.3147],
  [16.612, 107.3241],
  [16.585, 107.3011],
  [16.5702, 107.2698],
  [16.584, 107.2326],
  [16.5773, 107.1679],
  [16.5368, 107.0742],
  [16.5136, 107.0756],
  [16.4904, 107.1299],
  [16.3929, 107.1638],
  [16.3845, 107.1219],
  [16.3106, 107.1065],
  [16.3044, 107.0835],
  [16.3106, 106.9731],
  [16.3463, 106.9727],
  [16.4091, 106.8988],
  [16.5239, 106.9023],
  [16.5459, 106.8574],
  [16.5426, 106.8387],
  [16.5008, 106.8329],
  [16.4676, 106.8128],
  [16.4264, 106.7628],
  [16.4203, 106.7426],
  [16.4505, 106.6812],
  [16.5291, 106.649],
  [16.5786, 106.6708],
  [16.6207, 106.5883],
  [16.66, 106.5906],
  [16.7069, 106.554],
  [16.8621, 106.5539],
  [16.8932, 106.5264],
  [16.9151, 106.5199],
  [16.9262, 106.5483],
  [16.9922, 106.5494],
  [16.9771, 106.5248],
  [16.9774, 106.5012],
  [17.0171, 106.4309],
  [17.0356, 106.4183],
  [17.0827, 106.4341],
  [17.1153, 106.3874],
  [17.1977, 106.3234],
  [17.2173, 106.3185],
  [17.2314, 106.3422],
  [17.2595, 106.3177],
  [17.2869, 106.3095],
  [17.2955, 106.2865],
  [17.2893, 106.2759],
  [17.2634, 106.2742],
  [17.2501, 106.2636],
  [17.276, 106.2038],
  [17.3292, 106.1284],
  [17.4011, 106.0587],
  [17.5733, 105.9091],
  [17.6233, 105.8761],
  [17.6693, 105.8079],
  [17.6738, 105.7549],
  [17.7167, 105.7476],
  [17.7807, 105.6925],
  [17.8356, 105.6789],
  [17.8875, 105.6193],
  [17.9441, 105.6302],
  [17.9596, 105.6446],
  [17.9831, 105.6431],
  [17.9763, 105.7072],
  [17.9868, 105.7261],
  [18.0247, 105.7429],
  [18.0247, 105.8588],
  [18.0416, 105.8656],
  [18.0596, 105.852],
  [18.0686, 105.8588],
  [18.0895, 105.9102],
  [18.0856, 105.9351],
  [18.0591, 105.9637],
  [18.062, 105.9821],
  [18.0247, 106.0117],
  [18.0263, 106.0328],
  [18.0141, 106.0516],
  [17.9959, 106.0643],
  [17.9529, 106.0459],
  [17.9356, 106.0768],
  [17.9184, 106.1499],
  [17.9286, 106.2167],
  [17.919, 106.2711],
  [17.9544, 106.2832],
  [17.9896, 106.3406],
  [17.957, 106.4527],
  [17.9607, 106.5094],
  [17.9359, 106.5072],
  [17.9088, 106.4726],
  [17.8781, 106.4527],
  [17.8446, 106.4465],
  [17.8043, 106.4538],
  [17.6685, 106.5184],
  [17.4259, 106.697],
  [17.3635, 106.7567],
  [17.183, 106.9894],
  [17.1609, 107.0031]
];
