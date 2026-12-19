import type { ActivityCategory, BaseLayerId, LatLng, MapLocation } from './types';

/** Messages exchanged between the map pages and the MapSwitcher page that hosts them in iframes. */

/** Timeline position: the first `count` activities are shown; `date` is the newest shown (null = none). */
export interface TimelinePosition {
  count: number;
  date: string | null;
}

/** Map page -> parent: the map page has loaded, rendered its initial view, and is listening for state. */
export interface MapReadyMessage {
  type: 'gpxworldmap-map-ready';
}

/** Map page -> parent: the timeline slider moved. */
export interface TimelinePositionMessage extends TimelinePosition {
  type: 'gpxworldmap-timeline-position';
}

/** Map page -> parent: the map was panned or zoomed. */
export interface MapViewMessage {
  type: 'gpxworldmap-map-view';
  center: LatLng;
  zoom: number;
}

/** Map page -> parent: activity type checkboxes changed. */
export interface ActivityTypesMessage {
  type: 'gpxworldmap-activity-types';
  hiddenTypes: string[];
}

/** Map page -> parent: the selected basemap changed. */
export interface BaseLayerMessage {
  type: 'gpxworldmap-base-layer';
  baseLayer: BaseLayerId;
}

export interface ActivityCategoriesChangedMessage {
  type: 'gpxworldmap-activity-categories-changed';
  categories: ActivityCategory[];
}

export interface SetActivityCategoriesMessage {
  type: 'gpxworldmap-set-activity-categories';
  categories: ActivityCategory[];
}

export type MapEditorControlId = 'bookmark' | 'activity-types';

/** Parent -> map page: selects which existing control is shown for editing. */
export interface MapEditorControlMessage {
  type: 'gpxworldmap-editor-control';
  control: MapEditorControlId;
}

/** Map page -> parent: bookmark data was changed and should be shared with the other map. */
export interface BookmarksChangedMessage {
  type: 'gpxworldmap-bookmarks-changed';
  locations: MapLocation[];
}

/** Map page -> MapSwitcher: bookmark persistence has started or completed. */
export interface BookmarksSaveStateMessage {
  type: 'gpxworldmap-bookmarks-save-state';
  state: 'saving' | 'saved' | 'failed';
}

/** Parent -> map page: replace the page's bookmark list with the current shared list. */
export interface SetBookmarksMessage {
  type: 'gpxworldmap-set-bookmarks';
  locations: MapLocation[];
}

/** Map page -> parent: a SetMapStateMessage has been applied and the map has rendered it. */
export interface MapStateAppliedMessage {
  type: 'gpxworldmap-map-state-applied';
  requestId: number;
}

/** Parent -> map page: apply the state of the previously shown map. */
export interface SetMapStateMessage extends TimelinePosition {
  type: 'gpxworldmap-set-map-state';
  requestId: number;
  center: LatLng | null;
  zoom: number | null;
  hiddenTypes: string[];
  baseLayer: BaseLayerId | null;
}

export type MapPageMessage =
  | MapReadyMessage
  | TimelinePositionMessage
  | MapViewMessage
  | ActivityTypesMessage
  | BaseLayerMessage
  | ActivityCategoriesChangedMessage
  | SetActivityCategoriesMessage
  | MapEditorControlMessage
  | BookmarksChangedMessage
  | BookmarksSaveStateMessage
  | SetBookmarksMessage
  | MapStateAppliedMessage;

export const isEmbedded = (): boolean => window.self !== window.top;

export function postToParent(message: MapPageMessage): void {
  if (isEmbedded()) window.parent.postMessage(message, window.location.origin);
}

export function postToFrame(frame: HTMLIFrameElement, message: SetMapStateMessage): void {
  frame.contentWindow?.postMessage(message, window.location.origin);
}

export function postEditorControlToFrame(frame: HTMLIFrameElement, control: MapEditorControlId): void {
  const message: MapEditorControlMessage = { type: 'gpxworldmap-editor-control', control };
  frame.contentWindow?.postMessage(message, window.location.origin);
}

export function postActivityCategoriesToParent(categories: ActivityCategory[]): void {
  postToParent({ type: 'gpxworldmap-activity-categories-changed', categories });
}

export function postActivityCategoriesToFrame(frame: HTMLIFrameElement, categories: ActivityCategory[]): void {
  const message: SetActivityCategoriesMessage = { type: 'gpxworldmap-set-activity-categories', categories };
  frame.contentWindow?.postMessage(message, window.location.origin);
}

export function postBookmarksToParent(locations: MapLocation[]): void {
  postToParent({ type: 'gpxworldmap-bookmarks-changed', locations });
}

export function postBookmarkSaveStateToParent(state: BookmarksSaveStateMessage['state']): void {
  postToParent({ type: 'gpxworldmap-bookmarks-save-state', state });
}

export function postBookmarksToFrame(frame: HTMLIFrameElement, locations: MapLocation[]): void {
  const message: SetBookmarksMessage = { type: 'gpxworldmap-set-bookmarks', locations };
  frame.contentWindow?.postMessage(message, window.location.origin);
}

export function isValidLatLng(value: unknown): value is LatLng {
  const candidate = value as Partial<LatLng> | null;
  return !!candidate && Number.isFinite(candidate.lat) && Number.isFinite(candidate.lng);
}