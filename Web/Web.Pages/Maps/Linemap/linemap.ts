import type { FeatureCollection, LineString } from 'geojson';
import '../Shared/mapPage.css';
import { addActivityTypeControl } from '../../../Web.Controls/ActivityType/ActivityTypeControl';
import { addActivityColorControl } from '../../../Web.Controls/ActivityColor/ActivityColorControl';
import { addActivityCategoryControl } from '../../../Web.Controls/ActivityCategory/ActivityCategoryControl';
import { createActivityDetailsControl } from '../../../Web.Controls/ActivityDetails/ActivityDetailsControl';
import { addBookmarkControl } from '../../../Web.Controls/Bookmark/BookmarkControl';
import { addHomeControl } from '../../../Web.Controls/Home/HomeControl';
import { createTimelineControl } from '../../../Web.Controls/Timeline/TimelineControl';
import {
  postActivityCategoriesToParent, postBookmarkSaveStateToParent, postBookmarksToParent,
} from '../../Features/Shared/messages';
import { readPageData } from '../../Features/Shared/pageData';
import {
  findCategoryForActivityType, getElement, isActivityCategoryList, toActivityTypeColors,
  type ActivityCategory,
} from '../../Features/Shared/types';
import { createBaseMap, type MapPageSettings } from '../Shared/baseMap';
import { loadMapData } from '../Shared/mapData';
import { listenForEditorControl, listenForMapState } from '../Shared/mapState';

interface RouteProperties {
  minCount: number;
  maxCount: number;
  weight: number;
  opacity: number;
}

interface LineActivity {
  id: string;
  date: string | null;
  type: string;
  /** [south, west, north, east] */
  bounds: [number, number, number, number];
  segments: L.LatLngExpression[][];
}

interface DatedLineActivity extends LineActivity {
  date: string;
}

/** Mirrors LineMapHtmlBuilder.BuildHtml. */
interface LineMapPageData {
  /** URL of the LineMapData file, fetched once the map has been created. */
  dataUrl: string;
  /** Served URL of one activity's details JSON, with an "{id}" placeholder. */
  activityDetailsUrl: string;
  settings: MapPageSettings;
}

/** Mirrors LineMapDataBuilder.cs (Api.Processing). */
interface LineMapData {
  /** Only populated when no activities are dated (static, frequency-weighted routes). */
  lineDataByType: Record<string, FeatureCollection<LineString, RouteProperties>>;
  undatedActivities: LineActivity[];
  timelineActivities: DatedLineActivity[];
}

const { dataUrl, activityDetailsUrl, settings } = readPageData<LineMapPageData>();
document.body.classList.toggle('map-editor', new URLSearchParams(location.search).has('editor'));
const isEditor = document.body.classList.contains('map-editor');
const { map, baseLayerControl } = createBaseMap(settings);
const editorActivityLayerGroup = L.featureGroup();
const activityLayerContainer = isEditor ? editorActivityLayerGroup : map;
let categories = cloneCategories(settings.activityCategories);
const sharedRenderer = L.canvas({ padding: 0.5 });
const activityDetails = createActivityDetailsControl(activityDetailsUrl, settings.tileUrlQuery);
const bookmarks = addBookmarkControl(map, settings.locations, {
  editable: isEditor,
  onLocationsChanged: postBookmarksToParent,
  onSaveStateChanged: postBookmarkSaveStateToParent,
});
addHomeControl(map, settings.homeUrl);

const visibleTypes = new Set(categories.map(category => category.id));
const staticLayersByType = new Map<string, L.GeoJSON>();
const activityLayers = new Map<LineActivity, L.Polyline>();
let visibleActivityCount = 0;
let lineDataByType: LineMapData['lineDataByType'] = {};
let undatedActivities: LineActivity[] = [];
let timelineActivities: DatedLineActivity[] = [];

void loadMapData<LineMapData>(dataUrl).then(showActivities);

function addStaticLineLayers(interactive = true): void {
  for (const [rawType, data] of Object.entries(lineDataByType)) {
    const category = categoryForType(rawType);
    if (!category) continue;
    const layer = L.geoJSON(data, {
      renderer: sharedRenderer,
      style: feature => ({
        color: category.color,
        weight: feature?.properties.weight,
        opacity: feature?.properties.opacity,
        lineCap: 'round',
        smoothFactor: 1.5,
      }),
    } as L.GeoJSONOptions<RouteProperties>);

    if (interactive) {
      layer.on('click', (e: L.LeafletMouseEvent) => {
        const clicked = e.propagatedFrom as L.Polyline & { feature: { properties: RouteProperties } };
        const { minCount, maxCount } = clicked.feature.properties;
        const times = minCount === maxCount
          ? `traveled ${minCount} time${minCount === 1 ? '' : 's'}`
          : `traveled ${minCount}-${maxCount} times`;
        clicked.bindPopup(`${category.name} &middot; ${times}`).openPopup(e.latlng);
      });
    }

    staticLayersByType.set(rawType, layer);
    if (visibleTypes.has(category.id)) layer.addTo(map);
  }
}

function syncActivityLayer(activity: LineActivity): void {
  const [south, west, north, east] = activity.bounds;
  const bounds = L.latLngBounds([south, west], [north, east]);
  const category = categoryForType(activity.type);
  const shouldShow = !!category && visibleTypes.has(category.id) && bounds.intersects(map.getBounds());

  let layer = activityLayers.get(activity);
  if (shouldShow && !layer) {
    const created = L.polyline(activity.segments, {
      renderer: sharedRenderer,
      color: category?.color ?? '#000000',
      weight: 2,
      opacity: 0.62,
      lineCap: 'round',
      smoothFactor: 1.5,
    });
    created.on('click', (e: L.LeafletMouseEvent) => {
      created.bindPopup(() => activityPopup(activity)).openPopup(e.latlng);
    });
    activityLayers.set(activity, created);
    layer = created;
  }

  if (!layer) return;
  if (shouldShow && !activityLayerContainer.hasLayer(layer)) activityLayerContainer.addLayer(layer);
  else if (!shouldShow && activityLayerContainer.hasLayer(layer)) activityLayerContainer.removeLayer(layer);
}

/** "Run · 2024-05-01" plus a link that opens the activity's full details. */
function activityPopup(activity: LineActivity): HTMLElement {
  const content = document.createElement('div');
  content.append(`${activity.type} · ${activity.date ?? 'Undated'}`);
  const details = document.createElement('button');
  details.type = 'button';
  details.className = 'activity-popup-details';
  details.textContent = 'View activity details';
  details.addEventListener('click', () => {
    map.closePopup();
    activityDetails.open(activity.id);
  });
  content.append(details);
  return content;
}

function syncVisibleActivities(): void {
  undatedActivities.forEach(syncActivityLayer);
  timelineActivities.slice(0, visibleActivityCount).forEach(syncActivityLayer);
}

function syncAllActivities(): void {
  [...undatedActivities, ...timelineActivities].forEach(syncActivityLayer);
}

function renderTimeline(count: number): void {
  if (count < visibleActivityCount) {
    for (const activity of timelineActivities.slice(count, visibleActivityCount)) {
      const layer = activityLayers.get(activity);
      if (layer && activityLayerContainer.hasLayer(layer)) activityLayerContainer.removeLayer(layer);
    }
  } else {
    timelineActivities.slice(visibleActivityCount, count).forEach(syncActivityLayer);
  }
  visibleActivityCount = count;
}

function showActivities(data: LineMapData): void {
  ({ lineDataByType, undatedActivities, timelineActivities } = data);
  const hasTimeline = timelineActivities.length > 0;
  const activityTypeControl = addActivityTypeControl(map, toActivityTypeColors(categories), (type, visible) => {
    if (visible) visibleTypes.add(type);
    else visibleTypes.delete(type);

    if (isEditor && hasTimeline) {
      syncAllActivities();
      return;
    }

    if (hasTimeline) {
      syncVisibleActivities();
      return;
    }
    for (const [rawType, layer] of staticLayersByType) {
      if (categoryForType(rawType)?.id !== type) continue;
      if (visible) map.addLayer(layer);
      else map.removeLayer(layer);
    }
  });

  if (isEditor) {
    if (hasTimeline) {
      editorActivityLayerGroup.addTo(map);
      syncAllActivities();
      map.on('moveend', syncAllActivities);
    } else {
      addStaticLineLayers(false);
    }

    let activityColorControl: ReturnType<typeof addActivityColorControl>;
    let activityCategoryControl: ReturnType<typeof addActivityCategoryControl>;

    function applyCategories(next: ActivityCategory[]): void {
      const previousIds = new Set(categories.map(category => category.id));
      categories = cloneCategories(next);
      const nextIds = new Set(categories.map(category => category.id));
      for (const id of visibleTypes) {
        if (!nextIds.has(id)) visibleTypes.delete(id);
      }
      for (const id of nextIds) {
        if (!previousIds.has(id)) visibleTypes.add(id);
      }
      const colors = toActivityTypeColors(categories);
      activityTypeControl.setTypes(colors);
      activityColorControl.setTypes(colors);
      activityCategoryControl.setCategories(categories);

      for (const layer of staticLayersByType.values()) map.removeLayer(layer);
      staticLayersByType.clear();
      if (!hasTimeline) addStaticLineLayers(false);
      for (const [activity, layer] of activityLayers) {
        const category = categoryForType(activity.type);
        if (category) layer.setStyle({ color: category.color });
      }
      syncAllActivities();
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

    activityColorControl = addActivityColorControl(
      map,
      toActivityTypeColors(categories),
      async (id, color) => {
        await saveCategories(categories.map(category =>
          category.id === id ? { ...category, color } : category));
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
    listenForEditorControl(bookmarks, activityTypeControl, activityColorControl, activityCategoryControl, applyCategories);
    listenForMapState(map, undefined, activityTypeControl, baseLayerControl);
    return;
  }

  if (hasTimeline) {
    undatedActivities.forEach(syncActivityLayer);
    map.on('moveend', syncVisibleActivities);
  } else {
    addStaticLineLayers();
  }

  const timeline = createTimelineControl(getElement('map'), timelineActivities, renderTimeline);
  map.invalidateSize(); // the timeline bar, added below the map, can shrink it
  listenForMapState(map, timeline, activityTypeControl, baseLayerControl);
}

function categoryForType(type: string): ActivityCategory | undefined {
  return findCategoryForActivityType(categories, type)
    ?? categories.find(category => category.id === 'other');
}

function cloneCategories(source: ActivityCategory[]): ActivityCategory[] {
  return source.map(category => ({ ...category, activityTypes: category.activityTypes.slice() }));
}

async function responseError(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => undefined);
  if (typeof body === 'object' && body !== null && 'error' in body
    && typeof body.error === 'string') return body.error;
  return `Request failed (${response.status}).`;
}
