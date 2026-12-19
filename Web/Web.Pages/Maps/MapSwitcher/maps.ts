import './maps.css';
import { createMapTypeControl, type MapTypeControl } from '../../../Web.Controls/MapType/MapTypeControl';
import { createEditorControl, type EditorControl } from '../../../Web.Controls/EditorControl/EditorControl';
import {
  isValidLatLng, postActivityCategoriesToFrame, postBookmarksToFrame,
  postEditorControlToFrame, postToFrame,
  type MapEditorControlId, type MapPageMessage, type SetMapStateMessage,
} from '../../Features/Shared/messages';
import { readPageData } from '../../Features/Shared/pageData';
import {
  getElement,
  isBaseLayerId,
  isActivityCategoryList,
  isMapLocationList,
  type ActivityCategory,
  type MapKind,
  type MapLocation,
} from '../../Features/Shared/types';

/** Mirrors MapSwitcherHtmlBuilder.cs. */
interface MapSwitcherPageData {
  heatmapHref: string;
  linemapHref: string;
}

interface MapFrame {
  kind: MapKind;
  iframe: HTMLIFrameElement;
  ready: boolean;
}

/** Fallback in case a map page never confirms it applied the state. */
const revealTimeoutMs = 5000;
/** Fallback in case the first map never reports that it is ready. */
const loadingTimeoutMs = 15000;
/** Recover if a newly requested map never reports that it is ready. */
const mapSwitchTimeoutMs = 30000;

const data = readPageData<MapSwitcherPageData>();
document.body.classList.toggle('map-editor', new URLSearchParams(location.search).has('editor'));
const stage = getElement('map-stage');
const mapUrls: Record<MapKind, string> = { heatmap: data.heatmapHref, linemap: data.linemapHref };
const mapTitles: Record<MapKind, string> = { heatmap: 'Heatmap', linemap: 'Line Map' };
const switchLoader = document.createElement('div');
switchLoader.className = 'map-switch-loader';
switchLoader.setAttribute('role', 'status');
switchLoader.setAttribute('aria-live', 'polite');
switchLoader.hidden = true;
const switchSpinner = document.createElement('span');
switchSpinner.className = 'map-switch-spinner';
switchSpinner.setAttribute('aria-hidden', 'true');
const switchLabel = document.createElement('span');
switchLoader.append(switchSpinner, switchLabel);
const switchError = document.createElement('div');
switchError.className = 'map-switch-error';
switchError.setAttribute('role', 'alert');
switchError.hidden = true;
stage.append(switchLoader, switchError);

/** Timeline, view, activity type, and basemap selection carried over when switching maps. */
const state: Omit<SetMapStateMessage, 'type' | 'requestId'> =
  { count: 0, date: null, center: null, zoom: null, hiddenTypes: [], baseLayer: null };
const frames = new Map<MapKind, MapFrame>();
const pendingBookmarkSaves = new Set<MapFrame>();
let selectedEditorControl: MapEditorControlId = 'bookmark';
let currentBookmarks: MapLocation[] | null = null;
let currentActivityCategories: ActivityCategory[] | null = null;
let bookmarkSaveFailed = false;
let activeKind: MapKind = 'linemap';
let targetKind: MapKind | null = null;
let requestId = 0;
let revealTimer: ReturnType<typeof setTimeout> | undefined;
let mapSwitchTimer: ReturnType<typeof setTimeout> | undefined;
let mapTypeControl: MapTypeControl;
let editorControl: EditorControl | undefined;

/** Shows the page (map, toggle) all at once and removes the globe loader from maps.html. */
function finishLoading(): void {
  clearTimeout(loadingTimer);
  document.body.classList.remove('is-loading');
  document.getElementById('page-loader')?.remove();
}
const loadingTimer = setTimeout(finishLoading, loadingTimeoutMs);

function createFrame(kind: MapKind, visible: boolean): MapFrame {
  const iframe = document.createElement('iframe');
  iframe.className = 'map-frame';
  iframe.title = mapTitles[kind];
  iframe.src = mapUrls[kind];
  setFrameVisible(iframe, visible);
  stage.prepend(iframe);
  const frame = { kind, iframe, ready: false };
  frames.set(kind, frame);
  return frame;
}

function setFrameVisible(iframe: HTMLIFrameElement, visible: boolean): void {
  iframe.classList.toggle('is-hidden', !visible);
  if (visible) iframe.removeAttribute('aria-hidden');
  else iframe.setAttribute('aria-hidden', 'true');
}

/**
 * Switches maps without a blank screen: the current map stays visible while the target loads
 * (in a hidden iframe), applies the current timeline position and view, and renders.
 * Loaded maps are kept, so switching back is immediate.
 */
function selectMap(kind: MapKind): void {
  if (kind === activeKind) {
    mapTypeControl.setActive(activeKind);
    return;
  }

  mapTypeControl.setActive(kind);
  clearTimeout(revealTimer);
  targetKind = kind;
  switchError.hidden = true;
  setMapSwitchLoading(kind);
  clearTimeout(mapSwitchTimer);
  mapSwitchTimer = setTimeout(() => failMapSwitch(kind), mapSwitchTimeoutMs);
  const frame = frames.get(kind) ?? createFrame(kind, false);
  if (frame.ready) syncTarget(frame);
}

function syncTarget(frame: MapFrame): void {
  postCurrentMapState(frame);
  clearTimeout(revealTimer);
  revealTimer = setTimeout(() => reveal(frame.kind), revealTimeoutMs);
}

function postCurrentMapState(frame: MapFrame): void {
  requestId++;
  postToFrame(frame.iframe, { type: 'gpxworldmap-set-map-state', requestId, ...state });
}

function selectEditorControl(control: MapEditorControlId): void {
  selectedEditorControl = control;
  document.body.classList.toggle('editing-activity-types', control === 'activity-types');
  if (control === 'activity-types') selectMap('linemap');
  for (const frame of frames.values()) {
    if (frame.ready) postEditorControlToFrame(frame.iframe, selectedEditorControl);
  }
}

function updateBookmarkSaveState(frame: MapFrame, state: 'saving' | 'saved' | 'failed'): void {
  if (state === 'saving') {
    pendingBookmarkSaves.add(frame);
  } else {
    if (!pendingBookmarkSaves.delete(frame)) return;
    bookmarkSaveFailed ||= state === 'failed';
  }

  const reportedState = pendingBookmarkSaves.size > 0
    ? 'saving'
    : bookmarkSaveFailed ? 'failed' : 'saved';
  if (pendingBookmarkSaves.size === 0) bookmarkSaveFailed = false;

  if (window.parent !== window.top) {
    window.parent.postMessage({
      type: 'gpxworldmap-bookmarks-save-state',
      state: reportedState,
    }, window.location.origin);
  }
}

function reveal(kind: MapKind): void {
  if (targetKind !== kind) return;
  clearTimeout(revealTimer);
  clearTimeout(mapSwitchTimer);
  for (const frame of frames.values()) setFrameVisible(frame.iframe, frame.kind === kind);
  activeKind = kind;
  targetKind = null;
  mapTypeControl.setActive(kind);
  setMapSwitchLoading(null);
}

function setMapSwitchLoading(kind: MapKind | null): void {
  const isLoading = kind !== null;
  stage.setAttribute('aria-busy', String(isLoading));
  switchLoader.hidden = !isLoading;
  if (kind) switchLabel.textContent = `Loading ${mapTitles[kind]}…`;
  mapTypeControl.setDisabled(isLoading);
  editorControl?.setDisabled(isLoading);
  for (const frame of frames.values()) frame.iframe.inert = isLoading;
}

function failMapSwitch(kind: MapKind): void {
  if (targetKind !== kind) return;
  clearTimeout(revealTimer);
  targetKind = null;
  mapTypeControl.setActive(activeKind);
  setMapSwitchLoading(null);
  switchError.textContent = `Could not load ${mapTitles[kind]}. Still showing ${mapTitles[activeKind]}.`;
  switchError.hidden = false;
}

window.addEventListener('message', (event: MessageEvent<MapPageMessage>) => {
  if (event.origin !== window.location.origin || !event.data) return;
  const frame = [...frames.values()].find(f => f.iframe.contentWindow === event.source);
  if (!frame) return;
  const message = event.data;

  switch (message.type) {
    case 'gpxworldmap-map-ready':
      frame.ready = true;
      if (document.body.classList.contains('map-editor')) {
        postEditorControlToFrame(frame.iframe, selectedEditorControl);
        if (currentBookmarks) postBookmarksToFrame(frame.iframe, currentBookmarks);
        if (currentActivityCategories)
          postActivityCategoriesToFrame(frame.iframe, currentActivityCategories);
      }
      if (frame.kind === activeKind) {
        if (state.center) postCurrentMapState(frame);
        finishLoading();
      }
      if (frame.kind === targetKind) syncTarget(frame);
      return;
    case 'gpxworldmap-map-state-applied':
      if (frame.kind === targetKind && message.requestId === requestId) reveal(frame.kind);
      return;
    case 'gpxworldmap-bookmarks-changed':
      if (!isMapLocationList(message.locations)) return;
      if (currentBookmarks === null && state.center === null) {
        const firstBookmark = message.locations[0];
        if (firstBookmark) {
          state.center = { lat: firstBookmark.lat, lng: firstBookmark.lon };
          state.zoom = firstBookmark.zoom;
          const activeFrame = frames.get(activeKind);
          if (activeFrame?.ready) postCurrentMapState(activeFrame);
        }
      }
      currentBookmarks = message.locations;
      if (document.body.classList.contains('map-editor')) {
        for (const mapFrame of frames.values()) {
          if (mapFrame.ready) postBookmarksToFrame(mapFrame.iframe, currentBookmarks);
        }
      }
      return;
    case 'gpxworldmap-bookmarks-save-state':
      if (document.body.classList.contains('map-editor')) {
        updateBookmarkSaveState(frame, message.state);
      }
      return;
    case 'gpxworldmap-activity-categories-changed':
      if (!document.body.classList.contains('map-editor')
        || !isActivityCategoryList(message.categories)) return;
      currentActivityCategories = message.categories.map(category => ({
        ...category,
        activityTypes: category.activityTypes.slice(),
      }));
      state.hiddenTypes = state.hiddenTypes.filter(type =>
        currentActivityCategories?.some(category => category.id === type));
      for (const target of frames.values()) {
        if (target.ready && target !== frame)
          postActivityCategoriesToFrame(target.iframe, currentActivityCategories);
      }
      return;
  }

  // Position and view updates only come from the visible map.
  if (frame.kind !== activeKind) return;
  if (message.type === 'gpxworldmap-timeline-position') {
    state.count = Math.max(0, Number(message.count) || 0);
    state.date = typeof message.date === 'string' ? message.date : null;
  } else if (message.type === 'gpxworldmap-map-view') {
    if (!isValidLatLng(message.center) || !Number.isFinite(Number(message.zoom))) return;
    state.center = { lat: message.center.lat, lng: message.center.lng };
    state.zoom = Number(message.zoom);
  } else if (message.type === 'gpxworldmap-activity-types') {
    if (!Array.isArray(message.hiddenTypes)) return;
    state.hiddenTypes = message.hiddenTypes.filter(type => typeof type === 'string');
  } else if (message.type === 'gpxworldmap-base-layer') {
    if (!isBaseLayerId(message.baseLayer)) return;
    state.baseLayer = message.baseLayer;
  }

  // The visible map changed while the target was still preparing; resend the latest state.
  const target = targetKind ? frames.get(targetKind) : undefined;
  if (target?.ready) syncTarget(target);
});

mapTypeControl = createMapTypeControl(stage, activeKind, selectMap);
if (document.body.classList.contains('map-editor')) {
  editorControl = createEditorControl(stage, selectedEditorControl, selectEditorControl);
}
createFrame(activeKind, true);