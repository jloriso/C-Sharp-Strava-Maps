import type { HeatLatLngTuple } from 'leaflet';

export type HeatPoint = HeatLatLngTuple;
export type RawHeatPoint = [number, number, number, number];
export type HeatNormalization = 'log' | 'sqrt' | 'linear';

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
