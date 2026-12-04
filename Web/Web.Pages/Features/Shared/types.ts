export interface ActivityTypeColor {
  type: string;
  color: string;
  name?: string;
}

export interface ActivityTypeValue {
  type: string;
  defaultCategoryId: string;
}

export interface ActivityCategory {
  id: string;
  name: string;
  color: string;
  activityTypes: string[];
}

export function toActivityTypeColors(categories: ActivityCategory[]): ActivityTypeColor[] {
  return categories.map(({ id, name, color }) => ({ type: id, name, color }));
}

export function findCategoryForActivityType(
  categories: ActivityCategory[],
  activityType: string,
): ActivityCategory | undefined {
  const normalizedType = activityType.trim().toLowerCase();
  return categories.find(category =>
    category.activityTypes.some(type => type.toLowerCase() === normalizedType));
}

export function isActivityCategoryList(value: unknown): value is ActivityCategory[] {
  if (!Array.isArray(value) || value.length < 3 || value.length > 100) return false;
  const ids = new Set<string>();
  const names = new Set<string>();
  const colors = new Set<string>();
  const activityTypes = new Set<string>();
  return value.every(category => {
    if (typeof category !== 'object' || category === null) return false;
    const candidate = category as Partial<ActivityCategory>;
    if (typeof candidate.id !== 'string' || !/^[a-z0-9-]{1,64}$/i.test(candidate.id)
      || typeof candidate.name !== 'string' || candidate.name.trim().length === 0
      || candidate.name.length > 40
      || typeof candidate.color !== 'string' || !/^#[\da-f]{6}$/i.test(candidate.color)
      || !Array.isArray(candidate.activityTypes)
      || candidate.activityTypes.some(type => typeof type !== 'string' || type.trim().length === 0)) return false;
    if (ids.has(candidate.id) || names.has(candidate.name.trim().toLowerCase())) return false;
    if (colors.has(candidate.color.toLowerCase())) return false;
    ids.add(candidate.id);
    names.add(candidate.name.trim().toLowerCase());
    colors.add(candidate.color.toLowerCase());
    for (const type of candidate.activityTypes) {
      if (activityTypes.has(type.toLowerCase())) return false;
      activityTypes.add(type.toLowerCase());
    }
    return true;
  }) && ['run', 'bike', 'other'].every(id => ids.has(id));
}

export interface MapLocation {
  name: string;
  lat: number;
  lon: number;
  zoom: number;
}

export function isMapLocationList(value: unknown): value is MapLocation[] {
  return Array.isArray(value) && value.every(location => {
    if (typeof location !== 'object' || location === null) return false;
    const candidate = location as Partial<MapLocation>;
    return typeof candidate.name === 'string'
      && typeof candidate.lat === 'number' && Number.isFinite(candidate.lat)
      && candidate.lat >= -90 && candidate.lat <= 90
      && typeof candidate.lon === 'number' && Number.isFinite(candidate.lon)
      && candidate.lon >= -180 && candidate.lon <= 180
      && typeof candidate.zoom === 'number' && Number.isInteger(candidate.zoom)
      && candidate.zoom >= 0 && candidate.zoom <= 19;
  });
}

export type MapKind = 'heatmap' | 'linemap';

export const baseLayerIds = ['light', 'streets', 'dark', 'satellite'] as const;
export type BaseLayerId = typeof baseLayerIds[number];

export const isBaseLayerId = (value: unknown): value is BaseLayerId =>
  baseLayerIds.some(id => id === value);

export interface LatLng {
  lat: number;
  lng: number;
}

export function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id} element.`);
  return element as T;
}

export function toTypeColorLookup(types: ActivityTypeColor[]): Record<string, string> {
  return Object.fromEntries(types.map(t => [t.type, t.color]));
}
