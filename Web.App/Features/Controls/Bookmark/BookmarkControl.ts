import './BookmarkControl.css';
import '../../Shared/legend.css';
import type { MapLocation } from '../../Shared/types';

/** Max distance in screen pixels between the map center and a location for it to count as "at" it. */
const matchTolerancePx = 2;

export interface BookmarkControlOptions {
  editable?: boolean;
  onLocationsChanged?: (locations: MapLocation[]) => void;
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

  function renderButtons(): void {
    const list = buttonList;
    if (!list) return;
    if (addButton) addButton.disabled = saveInProgress;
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
      button.disabled = saveInProgress;
      button.addEventListener('click', () => map.setView([location.lat, location.lon], location.zoom));
      buttons.set(location, button);
      row.append(button);

      if (options.editable) {
        const removeButton = document.createElement('button');
        removeButton.type = 'button';
        removeButton.className = 'bookmark-remove-btn';
        removeButton.textContent = 'Remove';
        removeButton.setAttribute('aria-label', `Remove bookmark ${location.name}`);
        removeButton.disabled = saveInProgress;
        removeButton.addEventListener('click', () => {
          void saveLocations(currentLocations.filter((_, locationIndex) => locationIndex !== index));
        });
        row.append(removeButton);
      }

      list.append(row);
    });
  }

  function setLocations(nextLocations: MapLocation[]): void {
    currentLocations = nextLocations.slice();
    renderButtons();
    updateHighlight();
  }

  async function saveLocations(nextLocations: MapLocation[]): Promise<void> {
    const status = saveStatus;
    if (!options.editable || !status || saveInProgress) return;
    saveInProgress = true;
    status.textContent = 'Saving…';
    renderButtons();

    try {
      const response = await fetch('/api/bookmarks', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextLocations),
      });
      if (!response.ok) {
        const body: unknown = await response.json();
        const detail = typeof body === 'object' && body !== null && 'error' in body
          && typeof body.error === 'string' ? body.error : `Request failed (${response.status}).`;
        throw new Error(detail);
      }

      setLocations(nextLocations);
      status.textContent = 'Bookmarks saved.';
      status.classList.remove('is-error');
      options.onLocationsChanged?.(currentLocations.slice());
    } catch (error) {
      console.error('Could not save bookmarks.', error);
      status.textContent = error instanceof Error
        ? `Could not save bookmarks: ${error.message}`
        : 'Could not save bookmarks.';
      status.classList.add('is-error');
    } finally {
      saveInProgress = false;
      renderButtons();
    }
  }

  return { setLocations };
}
