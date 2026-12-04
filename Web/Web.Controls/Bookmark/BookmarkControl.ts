import './BookmarkControl.css';
import '../Shared/legend.css';
import { isMapLocationList, type MapLocation } from '../../Web.Pages/Features/Shared/types';

/** Max distance in screen pixels between the map center and a location for it to count as "at" it. */
const matchTolerancePx = 2;

export interface BookmarkControlOptions {
  editable?: boolean;
  onLocationsChanged?: (locations: MapLocation[]) => void;
  onSaveStateChanged?: (state: 'saving' | 'saved' | 'failed') => void;
}

export interface BookmarkControl {
  setLocations(locations: MapLocation[]): void;
}

/**
 * Leaflet control with one button per named location that jumps the map there. A location
 * is highlighted only while the map is still showing it; panning or zooming away clears it.
 */
export function addBookmarkControl(
  map: L.Map,
  locations: MapLocation[],
  options: BookmarkControlOptions = {},
): BookmarkControl {
  let currentLocations = locations.slice();
  let saveInProgress = false;
  let isLoading = true;
  let receivedExternalLocationsDuringLoad = false;
  let buttonList: HTMLElement | undefined;
  let saveStatus: HTMLElement | undefined;
  let addButton: HTMLButtonElement | undefined;
  const buttons = new Map<MapLocation, HTMLButtonElement>();

  const isAt = (location: MapLocation) => {
    if (map.getZoom() !== location.zoom) return false;
    const center = map.latLngToContainerPoint(map.getCenter());
    return center.distanceTo(map.latLngToContainerPoint([location.lat, location.lon])) <= matchTolerancePx;
  };
  const updateHighlight = () => {
    for (const [location, button] of buttons) button.classList.toggle('active', isAt(location));
  };

  const control = new L.Control({ position: 'topright' });
  control.onAdd = () => {
    const container = L.DomUtil.create('div', 'legend bookmark-control');
    const title = document.createElement('strong');
    title.textContent = 'Jump to';
    buttonList = document.createElement('div');
    buttonList.className = 'bookmark-buttons';
    container.append(title, document.createElement('br'), buttonList);

    if (options.editable) {
      addButton = document.createElement('button');
      addButton.type = 'button';
      addButton.className = 'bookmark-add-btn';
      addButton.textContent = 'Add current view';
      addButton.addEventListener('click', () => {
        const center = map.getCenter();
        const name = window.prompt('Name this bookmark:')?.trim();
        if (!name) return;
        if (currentLocations.some(location => location.name.trim().toLowerCase() === name.toLowerCase())) {
          showValidationError('A bookmark with that name already exists.');
          return;
        }
        if (currentLocations.some(location => location.lat === center.lat && location.lon === center.lng)) {
          showValidationError('A bookmark already exists at this location.');
          return;
        }

        void saveLocations([...currentLocations, {
          name,
          lat: center.lat,
          lon: center.lng,
          zoom: map.getZoom(),
        }]);
      });

      saveStatus = document.createElement('div');
      saveStatus.className = 'bookmark-save-status';
      saveStatus.setAttribute('role', 'status');
      saveStatus.setAttribute('aria-live', 'polite');
      saveStatus.textContent = 'Loading bookmarks…';
      container.append(addButton, saveStatus);
    }

    L.DomEvent.disableClickPropagation(container);
    renderButtons();
    return container;
  };
  control.addTo(map);

  // Clear as soon as the user starts dragging; moveend re-checks once the map settles.
  map.on('dragstart', () => buttons.forEach(button => button.classList.remove('active')));
  map.on('moveend', updateHighlight);
  updateHighlight();
  void loadLocations();

  function renderButtons(): void {
    const list = buttonList;
    if (!list) return;
    if (addButton) addButton.disabled = saveInProgress || isLoading;
    buttons.clear();
    list.replaceChildren();

    if (currentLocations.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'bookmark-empty';
      empty.textContent = 'No bookmarks saved.';
      list.append(empty);
      return;
    }

    currentLocations.forEach((location, index) => {
      const row = document.createElement('div');
      row.className = 'bookmark-entry';

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bookmark-btn';
      button.textContent = location.name;
      button.disabled = saveInProgress || isLoading;
      button.addEventListener('click', () => map.setView([location.lat, location.lon], location.zoom));
      buttons.set(location, button);

      if (options.editable) {
        const reorderActions = document.createElement('div');
        reorderActions.className = 'bookmark-reorder-actions';

        const moveUpButton = document.createElement('button');
        moveUpButton.type = 'button';
        moveUpButton.className = 'bookmark-move-btn';
        moveUpButton.textContent = '↑';
        moveUpButton.title = 'Move up';
        moveUpButton.setAttribute('aria-label', `Move bookmark ${location.name} up`);
        moveUpButton.disabled = saveInProgress || isLoading || index === 0;
        moveUpButton.addEventListener('click', () => moveLocation(index, -1));

        const moveDownButton = document.createElement('button');
        moveDownButton.type = 'button';
        moveDownButton.className = 'bookmark-move-btn';
        moveDownButton.textContent = '↓';
        moveDownButton.title = 'Move down';
        moveDownButton.setAttribute('aria-label', `Move bookmark ${location.name} down`);
        moveDownButton.disabled = saveInProgress || isLoading || index === currentLocations.length - 1;
        moveDownButton.addEventListener('click', () => moveLocation(index, 1));

        const removeButton = document.createElement('button');
        removeButton.type = 'button';
        removeButton.className = 'bookmark-remove-btn';
        removeButton.textContent = 'Remove';
        removeButton.setAttribute('aria-label', `Remove bookmark ${location.name}`);
        removeButton.disabled = saveInProgress || isLoading;
        removeButton.addEventListener('click', () => {
          void saveLocations(currentLocations.filter((_, locationIndex) => locationIndex !== index));
        });
        reorderActions.append(moveUpButton, moveDownButton);
        row.append(reorderActions, button, removeButton);
      } else {
        row.append(button);
      }

      list.append(row);
    });
  }

  function setLocations(nextLocations: MapLocation[]): void {
    if (isLoading) receivedExternalLocationsDuringLoad = true;
    currentLocations = nextLocations.slice();
    renderButtons();
    updateHighlight();
  }

  function moveLocation(index: number, offset: -1 | 1): void {
    const targetIndex = index + offset;
    if (targetIndex < 0 || targetIndex >= currentLocations.length) return;
    const reordered = currentLocations.slice();
    const location = reordered[index];
    if (!location) return;
    reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, location);
    void saveLocations(reordered);
  }

  function showValidationError(message: string): void {
    if (!saveStatus) return;
    saveStatus.textContent = message;
    saveStatus.classList.add('is-error');
  }

  async function loadLocations(): Promise<void> {
    try {
      const response = await fetch('/api/bookmarks');
      if (!response.ok) throw new Error(`Request failed (${response.status}).`);
      const savedLocations: unknown = await response.json();
      if (!isMapLocationList(savedLocations)) throw new Error('The saved bookmark list is invalid.');

      if (!receivedExternalLocationsDuringLoad) {
        setLocations(savedLocations);
        options.onLocationsChanged?.(currentLocations.slice());
      }
      if (saveStatus) {
        saveStatus.textContent = '';
        saveStatus.classList.remove('is-error');
      }
    } catch (error) {
      console.error('Could not load bookmarks.', error);
      if (saveStatus) {
        saveStatus.textContent = error instanceof Error
          ? `Could not load bookmarks: ${error.message}`
          : 'Could not load bookmarks.';
        saveStatus.classList.add('is-error');
      }
    } finally {
      isLoading = false;
      renderButtons();
    }
  }

  async function saveLocations(nextLocations: MapLocation[]): Promise<void> {
    const status = saveStatus;
    if (!options.editable || !status || isLoading || saveInProgress) return;
    saveInProgress = true;
    options.onSaveStateChanged?.('saving');
    status.textContent = 'Saving…';
    status.classList.remove('is-error');
    const previousLocations = currentLocations.slice();
    setLocations(nextLocations);
    options.onLocationsChanged?.(currentLocations.slice());
    renderButtons();

    let saved = false;
    try {
      const response = await fetch('/api/bookmarks', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextLocations),
        keepalive: true,
      });
      if (!response.ok) {
        const body: unknown = await response.json();
        const detail = typeof body === 'object' && body !== null && 'error' in body
          && typeof body.error === 'string' ? body.error : `Request failed (${response.status}).`;
        throw new Error(detail);
      }

      saved = true;
      status.textContent = 'Bookmarks saved.';
    } catch (error) {
      console.error('Could not save bookmarks.', error);
      setLocations(previousLocations);
      options.onLocationsChanged?.(currentLocations.slice());
      status.textContent = error instanceof Error
        ? `Could not save bookmarks: ${error.message}`
        : 'Could not save bookmarks.';
      status.classList.add('is-error');
    } finally {
      saveInProgress = false;
      renderButtons();
      options.onSaveStateChanged?.(saved ? 'saved' : 'failed');
    }
  }

  return { setLocations };
}
