import {
  isActivityCategoryList, isBaseLayerId, isMapLocationList, toActivityTypeColors,
  type ActivityCategory,
} from '../../Features/Shared/types';
import {
  isEmbedded,
  isValidLatLng,
  postToParent,
  type MapPageMessage,
  type SetMapStateMessage,
} from '../../Features/Shared/messages';
import type { BaseLayerControl } from './baseMap';
import type { BookmarkControl } from '../../../Web.Controls/Bookmark/BookmarkControl';
import type { ActivityTypeControl } from '../../../Web.Controls/ActivityType/ActivityTypeControl';
import type { TimelineControl } from '../../../Web.Controls/Timeline/TimelineControl';
import type { ActivityColorControl } from '../../../Web.Controls/ActivityColor/ActivityColorControl';
import type { ActivityCategoryControl } from '../../../Web.Controls/ActivityCategory/ActivityCategoryControl';

const tileLoadTimeoutMs = 2000;

/** Applies editor selection, bookmark synchronization, and category updates. */
export function listenForEditorControl(
  bookmarks: BookmarkControl,
  activityTypes?: ActivityTypeControl,
  activityColors?: ActivityColorControl,
  activityCategories?: ActivityCategoryControl,
  onActivityCategoriesChanged?: (categories: ActivityCategory[]) => void,
): void {
  if (!isEmbedded()) return;

  window.addEventListener('message', (event: MessageEvent<MapPageMessage>) => {
    if (event.source !== window.parent || event.origin !== window.location.origin) return;
    const message = event.data;
    if (message?.type === 'gpxworldmap-editor-control') {
      const editingActivityTypes = message.control === 'activity-types';
      document.body.classList.toggle('show-bookmark-control', message.control === 'bookmark');
      document.body.classList.toggle('show-activity-type-control', editingActivityTypes);
      if (!editingActivityTypes) activityCategories?.closeActivityList();
    } else if (message?.type === 'gpxworldmap-set-bookmarks' && isMapLocationList(message.locations)) {
      bookmarks.setLocations(message.locations);
    } else if (message?.type === 'gpxworldmap-set-activity-categories'
      && isActivityCategoryList(message.categories)) {
      const colors = toActivityTypeColors(message.categories);
      activityTypes?.setTypes(colors);
      activityColors?.setTypes(colors);
      activityCategories?.setCategories(message.categories);
      onActivityCategoriesChanged?.(message.categories);
    }
  });
}

/**
 * Connects a map page to the MapSwitcher parent: reports view changes, applies the state
 * sent before the page is revealed, and confirms once that state has rendered.
 */
export function listenForMapState(
  map: L.Map,
  timeline: TimelineControl | undefined,
  activityTypes: ActivityTypeControl | undefined,
  baseLayer: BaseLayerControl,
): void {
  if (!isEmbedded()) return;

  baseLayer.onChange(id => postToParent({ type: 'gpxworldmap-base-layer', baseLayer: id }));
  map.on('moveend', () => {
    const center = map.getCenter();
    postToParent({ type: 'gpxworldmap-map-view', center: { lat: center.lat, lng: center.lng }, zoom: map.getZoom() });
  });

  window.addEventListener('message', (event: MessageEvent<SetMapStateMessage>) => {
    if (event.source !== window.parent || event.origin !== window.location.origin) return;
    const message = event.data;
    if (message?.type !== 'gpxworldmap-set-map-state') return;

    const zoom = Number(message.zoom);
    if (isValidLatLng(message.center) && Number.isFinite(zoom)) {
      map.setView([message.center.lat, message.center.lng], zoom, { animate: false });
    }
    if (isBaseLayerId(message.baseLayer)) baseLayer.setSelected(message.baseLayer);
    activityTypes?.setHiddenTypes(Array.isArray(message.hiddenTypes) ? message.hiddenTypes : []);
    timeline?.setPosition({ count: Number(message.count) || 0, date: message.date ?? null }, false);

    void whenRendered(map).then(() =>
      postToParent({ type: 'gpxworldmap-map-state-applied', requestId: message.requestId }));
  });

  // Sent once the initial view has rendered, so the MapSwitcher can drop its loading screen.
  void whenRendered(map).then(() => postToParent({ type: 'gpxworldmap-map-ready' }));
}

/** Resolves once visible tiles have loaded (or a timeout passes) and canvas layers have painted. */
async function whenRendered(map: L.Map): Promise<void> {
  const loading: L.GridLayer[] = [];
  map.eachLayer(layer => {
    if (layer instanceof L.GridLayer && layer.isLoading()) loading.push(layer);
  });
  await Promise.race([
    Promise.all(loading.map(layer => new Promise<void>(resolve => layer.once('load', () => resolve())))),
    delay(tileLoadTimeoutMs),
  ]);
  await nextFrame();
  await nextFrame();
}

const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

// requestAnimationFrame can be throttled in hidden frames, so fall back to a timer.
const nextFrame = () => new Promise<void>(resolve => {
  const timer = setTimeout(resolve, 50);
  requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
});