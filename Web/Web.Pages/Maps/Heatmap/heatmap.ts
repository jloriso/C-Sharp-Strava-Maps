import type { HeatLayer, HeatMapOptions } from 'leaflet';
import '../Shared/mapPage.css';
import { addActivityTypeControl } from '../../../Web.Controls/ActivityType/ActivityTypeControl';
import { addActivityColorControl } from '../../../Web.Controls/ActivityColor/ActivityColorControl';
import { addActivityCategoryControl } from '../../../Web.Controls/ActivityCategory/ActivityCategoryControl';
import { addBookmarkControl } from '../../../Web.Controls/Bookmark/BookmarkControl';
import { addHomeControl } from '../../../Web.Controls/Home/HomeControl';
import { createTimelineControl } from '../../../Web.Controls/Timeline/TimelineControl';
import {
  postActivityCategoriesToParent, postBookmarkSaveStateToParent, postBookmarksToParent,
} from '../../Features/Shared/messages';
import { readPageData } from '../../Features/Shared/pageData';
import {
  findCategoryForActivityType, getElement, isActivityCategoryList,
  toActivityTypeColors, type ActivityCategory,
} from '../../Features/Shared/types';
import { createBaseMap, type MapPageSettings } from '../Shared/baseMap';
import { loadMapData } from '../Shared/mapData';
import { listenForEditorControl, listenForMapState } from '../Shared/mapState';
import {
<<<<<<< HEAD
=======
  applyHeatmapVisualState,
  defaultHeatmapVisualState,
  heatmapPalettes,
  loadHeatmapPreset,
>>>>>>> heatmap-customizations
  normalizeHeatData,
  type HeatPoint,
  type HeatmapData,
} from '../Shared/heatmapData';

/** Mirrors HeatmapHtmlBuilder.BuildHtml. */
interface HeatmapPageData {
  dataUrl: string;
  settings: MapPageSettings;
}

<<<<<<< HEAD
const heatOptions: HeatMapOptions = {
  radius: 8,
  blur: 10,
  maxZoom: 15,
  minOpacity: 0.3,
  gradient: { 0.2: 'blue', 0.4: 'lime', 0.6: 'orange', 0.85: 'red' },
};

=======
>>>>>>> heatmap-customizations
const { dataUrl, settings } = readPageData<HeatmapPageData>();
const visualState = loadHeatmapPreset() ?? { ...defaultHeatmapVisualState };
const heatOptions: HeatMapOptions = {
  radius: visualState.radius,
  blur: visualState.blur,
  maxZoom: visualState.maxZoom,
  minOpacity: visualState.minOpacity / 100,
  gradient: heatmapPalettes[visualState.palette],
};
document.body.classList.toggle('map-editor', new URLSearchParams(location.search).has('editor'));
const isEditor = document.body.classList.contains('map-editor');
const { map, baseLayerControl } = createBaseMap(settings);
const bookmarks = addBookmarkControl(map, settings.locations, {
  editable: isEditor,
  onLocationsChanged: postBookmarksToParent,
  onSaveStateChanged: postBookmarkSaveStateToParent,
});
addHomeControl(map, settings.homeUrl);

void loadMapData<HeatmapData>(dataUrl).then(showActivities);

function showActivities(data: HeatmapData): void {
<<<<<<< HEAD
  const { undatedPointsByType, timelineActivities } = normalizeHeatData(data);
=======
  const normalized = normalizeHeatData(data, visualState.normalization);
  const undatedPointsByType = Object.fromEntries(
    Object.entries(normalized.undatedPointsByType).map(([type, points]) =>
      [type, applyHeatmapVisualState(points, visualState)]),
  );
  const timelineActivities = normalized.timelineActivities.map(activity => ({
    ...activity,
    points: applyHeatmapVisualState(activity.points, visualState),
  }));
>>>>>>> heatmap-customizations
  const rawTypes = new Set([
    ...Object.keys(undatedPointsByType),
    ...timelineActivities.map(activity => activity.type),
    ...settings.activityTypeValues.map(activityType => activityType.type),
  ]);
  let categories = cloneCategories(settings.activityCategories);
  const categoryForType = (type: string): ActivityCategory | undefined =>
    findCategoryForActivityType(categories, type)
      ?? categories.find(category => category.id === 'other');

  if (isEditor) {
    const heatLayersByCategory = new Map<string, HeatLayer>();
    let activityTypeControl: ReturnType<typeof addActivityTypeControl>;
    let activityColorControl: ReturnType<typeof addActivityColorControl>;
    let activityCategoryControl: ReturnType<typeof addActivityCategoryControl>;

    function renderEditorLayers(): void {
      heatLayersByCategory.forEach(layer => map.removeLayer(layer));
      heatLayersByCategory.clear();
      const pointsByCategory = new Map(categories.map(category => [category.id, [] as HeatPoint[]]));

      for (const rawType of rawTypes) {
        const category = categoryForType(rawType);
        const points = category ? pointsByCategory.get(category.id) : undefined;
        if (!points) continue;
        for (const point of undatedPointsByType[rawType] ?? []) points.push(point);
      }
      for (const activity of timelineActivities) {
        const category = categoryForType(activity.type);
        const points = category ? pointsByCategory.get(category.id) : undefined;
        if (!points) continue;
        for (const point of activity.points) points.push(point);
      }

      const hidden = new Set(activityTypeControl?.getHiddenTypes() ?? []);
      for (const category of categories) {
        const layer = L.heatLayer(pointsByCategory.get(category.id) ?? [], heatOptions);
        heatLayersByCategory.set(category.id, layer);
        if (!hidden.has(category.id)) layer.addTo(map);
      }
    }

    function applyCategories(next: ActivityCategory[]): void {
      categories = cloneCategories(next);
      const colors = toActivityTypeColors(categories);
      activityTypeControl.setTypes(colors);
      activityColorControl.setTypes(colors);
      activityCategoryControl.setCategories(categories);
      renderEditorLayers();
    }

    async function saveCategories(next: ActivityCategory[]): Promise<void> {
      const response = await fetch('/api/activity-categories', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (!response.ok) throw new Error(await responseError(response));
      const saved: unknown = await response.json();
      if (!isActivityCategoryList(saved))
        throw new Error('The server returned invalid activity categories.');
      applyCategories(saved);
      postActivityCategoriesToParent(saved);
    }

    activityTypeControl = addActivityTypeControl(map, toActivityTypeColors(categories), (type, visible) => {
      const layer = heatLayersByCategory.get(type);
      if (!layer) return;
      if (visible) map.addLayer(layer);
      else map.removeLayer(layer);
    });
    activityColorControl = addActivityColorControl(
      map,
      toActivityTypeColors(categories),
      async (id, color) => {
        const next = categories.map(category => category.id === id ? { ...category, color } : category);
        await saveCategories(next);
      },
      async orderedIds => {
        const categoryById = new Map(categories.map(category => [category.id, category] as const));
        if (orderedIds.length !== categories.length)
          throw new Error('The activity category order is invalid.');
        const next = orderedIds.map(id => {
          const category = categoryById.get(id);
          if (!category) throw new Error('The activity category order is invalid.');
          return category;
        });
        await saveCategories(next);
      },
    );
    activityCategoryControl = addActivityCategoryControl(
      map,
      settings.activityTypeValues.map(activityType => activityType.type),
      categories,
      saveCategories,
      settings.tileUrlQuery,
    );
    renderEditorLayers();
    listenForEditorControl(bookmarks, activityTypeControl, activityColorControl, activityCategoryControl, applyCategories);
    listenForMapState(map, undefined, activityTypeControl, baseLayerControl);
    return;
  }

  const heatLayersByCategory = new Map<string, HeatLayer>();
  const hiddenCategories = new Set<string>();
  const pointsByType = new Map<string, HeatPoint[]>();
  for (const type of rawTypes) pointsByType.set(type, (undatedPointsByType[type] ?? []).slice());

  for (const category of categories) {
    heatLayersByCategory.set(category.id, L.heatLayer([], heatOptions).addTo(map));
  }

  function drawCategory(categoryId: string): void {
    const layer = heatLayersByCategory.get(categoryId);
    if (!layer) return;
    const category = categories.find(item => item.id === categoryId);
    if (!category) return;
    const points = category.activityTypes.flatMap(type => pointsByType.get(type) ?? []);
    layer.setLatLngs(hiddenCategories.has(categoryId) ? [] : points);
  }

  const activityTypeControl = addActivityTypeControl(map, toActivityTypeColors(categories), (categoryId, visible) => {
    if (visible) hiddenCategories.delete(categoryId);
    else hiddenCategories.add(categoryId);
    drawCategory(categoryId);
  });

  /** Length of each raw type's point array just before its activity points are appended. */
  const startIndex = new Array<number>(timelineActivities.length);
  let visibleCount = 0;

  function renderTimeline(count: number): void {
    const changedCategories = new Set<string>();
    if (count > visibleCount) {
      for (let i = visibleCount; i < count; i++) {
        const activity = timelineActivities[i];
        const points = pointsByType.get(activity.type);
        if (!points) continue;
        startIndex[i] = points.length;
        points.push(...activity.points);
        const category = categoryForType(activity.type);
        if (category) changedCategories.add(category.id);
      }
    } else {
      for (let i = visibleCount - 1; i >= count; i--) {
        const activity = timelineActivities[i];
        const points = pointsByType.get(activity.type);
        if (!points) continue;
        points.length = startIndex[i];
        const category = categoryForType(activity.type);
        if (category) changedCategories.add(category.id);
      }
    }
    visibleCount = count;
    changedCategories.forEach(drawCategory);
  }

  heatLayersByCategory.forEach((_, categoryId) => drawCategory(categoryId));
  const timeline = createTimelineControl(getElement('map'), timelineActivities, renderTimeline);
  map.invalidateSize();
  listenForMapState(map, timeline, activityTypeControl, baseLayerControl);
}

async function responseError(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => undefined);
  if (typeof body === 'object' && body !== null && 'error' in body
    && typeof body.error === 'string') return body.error;
  return `Request failed (${response.status}).`;
}

function cloneCategories(categories: ActivityCategory[]): ActivityCategory[] {
  return categories.map(category => ({ ...category, activityTypes: category.activityTypes.slice() }));
}
