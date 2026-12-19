import type { HeatLatLngTuple } from 'leaflet';

export type HeatPoint = HeatLatLngTuple;
export type RawHeatPoint = [number, number, number, number];
export type HeatNormalization = 'log' | 'sqrt' | 'linear';
<<<<<<< HEAD
=======
export type HeatPalette = 'classic' | 'fire' | 'ocean' | 'mono';

export interface HeatmapVisualState {
  radius: number;
  blur: number;
  intensity: number;
  contrast: number;
  minOpacity: number;
  maxZoom: number;
  normalization: HeatNormalization;
  palette: HeatPalette;
}
>>>>>>> heatmap-customizations

export interface HeatmapActivity {
  date: string;
  type: string;
  points: HeatPoint[];
}

export interface RawHeatmapActivity {
  date: string;
  type: string;
  points: RawHeatPoint[];
}

export interface HeatmapData {
  undatedPointsByType: Record<string, RawHeatPoint[]>;
  timelineActivities: RawHeatmapActivity[];
}

export interface NormalizedHeatmapData {
  undatedPointsByType: Record<string, HeatPoint[]>;
  timelineActivities: HeatmapActivity[];
}

interface HeatScale {
  clampMax: number;
  denominator: number;
}

<<<<<<< HEAD
=======
export const heatmapPresetKey = 'gpxworldmap-heatmap-preset';

export const defaultHeatmapVisualState: HeatmapVisualState = {
  radius: 8,
  blur: 10,
  intensity: 1,
  contrast: 1,
  minOpacity: 30,
  maxZoom: 15,
  normalization: 'log',
  palette: 'classic',
};

export const heatmapPalettes: Record<HeatPalette, Record<number, string>> = {
  classic: { 0.2: 'blue', 0.4: 'lime', 0.6: 'orange', 0.85: 'red' },
  fire: { 0.2: '#fef3c7', 0.4: '#fb923c', 0.65: '#ef4444', 0.85: '#7f1d1d' },
  ocean: { 0.2: '#dbeafe', 0.4: '#38bdf8', 0.65: '#2563eb', 0.85: '#1e3a8a' },
  mono: { 0.2: '#f8fafc', 0.4: '#94a3b8', 0.65: '#475569', 0.85: '#0f172a' },
};

export function loadHeatmapPreset(): HeatmapVisualState | undefined {
  try {
    const saved = localStorage.getItem(heatmapPresetKey);
    if (!saved) return undefined;
    const parsed: unknown = JSON.parse(saved);
    return isHeatmapVisualState(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function saveHeatmapPreset(state: HeatmapVisualState): void {
  localStorage.setItem(heatmapPresetKey, JSON.stringify(state));
}

export function applyHeatmapVisualState(
  points: HeatPoint[],
  state: HeatmapVisualState,
): HeatPoint[] {
  return points.map(([lat, lon, weight]) => {
    const contrastWeight = Math.pow(weight, state.contrast);
    return [lat, lon, Math.min(1, contrastWeight * state.intensity)];
  });
}

function isHeatmapVisualState(value: unknown): value is HeatmapVisualState {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<HeatmapVisualState>;
  return Number.isFinite(candidate.radius)
    && Number.isFinite(candidate.blur)
    && Number.isFinite(candidate.intensity)
    && Number.isFinite(candidate.contrast)
    && Number.isFinite(candidate.minOpacity)
    && Number.isFinite(candidate.maxZoom)
    && (candidate.normalization === 'log'
      || candidate.normalization === 'sqrt'
      || candidate.normalization === 'linear')
    && (candidate.palette === 'classic'
      || candidate.palette === 'fire'
      || candidate.palette === 'ocean'
      || candidate.palette === 'mono');
}

>>>>>>> heatmap-customizations
export function normalizeHeatData(
  data: HeatmapData,
  normalization: HeatNormalization = 'log',
): NormalizedHeatmapData {
  const totalsByType = new Map<string, Map<string, number>>();
  const collectTotals = (type: string, points: RawHeatPoint[]): void => {
    let totals = totalsByType.get(type);
    if (!totals) {
      totals = new Map<string, number>();
      totalsByType.set(type, totals);
    }
    for (const [lat, lon, , totalCount] of points) {
      totals.set(`${lat},${lon}`, totalCount);
    }
  };

  for (const [type, points] of Object.entries(data.undatedPointsByType)) {
    collectTotals(type, points);
  }
  for (const activity of data.timelineActivities) {
    collectTotals(activity.type, activity.points);
  }

  const scales = new Map<string, HeatScale>();
  for (const [type, totals] of totalsByType) {
    scales.set(type, createHeatScale([...totals.values()]));
  }

  const normalizePoints = (type: string, points: RawHeatPoint[]): HeatPoint[] => {
    const scale = scales.get(type) ?? createHeatScale([]);
    return points.map(([lat, lon, activityCount, totalCount]) => {
      const normalizedTotal = normalizeTotal(totalCount, scale, normalization);
      const weight = Math.max(0.05, normalizedTotal * activityCount / totalCount);
      return [lat, lon, weight];
    });
  };

  return {
    undatedPointsByType: Object.fromEntries(
      Object.entries(data.undatedPointsByType).map(([type, points]) =>
        [type, normalizePoints(type, points)]),
    ),
    timelineActivities: data.timelineActivities.map(activity => ({
      ...activity,
      points: normalizePoints(activity.type, activity.points),
    })),
  };
}

function normalizeTotal(
  totalCount: number,
  scale: HeatScale,
  normalization: HeatNormalization,
): number {
  const clamped = Math.min(totalCount, scale.clampMax);
  if (normalization === 'sqrt') return Math.sqrt(clamped / scale.clampMax);
  if (normalization === 'linear') return clamped / scale.clampMax;
  return Math.log(1 + clamped) / scale.denominator;
}

function createHeatScale(totalCounts: number[]): HeatScale {
  const values = totalCounts.sort((a, b) => a - b);
  let clampMax = 1;
  if (values.length > 0) {
    const percentile = 95;
    const rank = (percentile / 100) * (values.length - 1);
    const low = Math.floor(rank);
    const high = Math.ceil(rank);
    const percentileValue = low === high
      ? values[low]
      : values[low] + (values[high] - values[low]) * (rank - low);
    clampMax = Math.max(1, percentileValue);
  }
  const denominator = Math.log(1 + clampMax);
  return { clampMax, denominator: denominator > 0 ? denominator : 1 };
}
