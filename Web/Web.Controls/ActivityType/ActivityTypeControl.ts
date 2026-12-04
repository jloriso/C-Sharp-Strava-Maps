import '../Shared/legend.css';
import { postToParent } from '../../Web.Pages/Features/Shared/messages';
import type { ActivityTypeColor } from '../../Web.Pages/Features/Shared/types';

export interface ActivityTypeControl {
  getHiddenTypes(): string[];
  /** Applies a selection made on the other map; types not listed are shown. */
  setHiddenTypes(hiddenTypes: string[]): void;
  setTypes(types: ActivityTypeColor[]): void;
}

/** Leaflet control with one checkbox per activity category. */
export function addActivityTypeControl(
  map: L.Map,
  types: ActivityTypeColor[],
  onToggle: (type: string, visible: boolean) => void,
): ActivityTypeControl {
  let currentTypes = types.slice();
  let container: HTMLElement | undefined;
  const hiddenTypes = new Set<string>();
  const checkboxes = new Map<string, HTMLInputElement>();

  const control = new L.Control({ position: 'bottomleft' });
  control.onAdd = () => {
    container = L.DomUtil.create('div', 'legend activity-type-control');
    render();
    L.DomEvent.disableClickPropagation(container);
    return container;
  };
  control.addTo(map);

  return {
    getHiddenTypes: () => [...hiddenTypes],
    setHiddenTypes(nextHiddenTypes) {
      hiddenTypes.clear();
      nextHiddenTypes.forEach(type => hiddenTypes.add(type));
      for (const { type } of currentTypes) {
        const checkbox = checkboxes.get(type);
        const visible = !hiddenTypes.has(type);
        if (checkbox && checkbox.checked !== visible) {
          checkbox.checked = visible;
          onToggle(type, visible);
        }
      }
    },
    setTypes(nextTypes) {
      const currentIds = new Set(nextTypes.map(type => type.type));
      for (const type of hiddenTypes) {
        if (!currentIds.has(type)) hiddenTypes.delete(type);
      }
      currentTypes = nextTypes.slice();
      render();
    },
  };

  function render(): void {
    if (!container) return;
    container.replaceChildren();
    checkboxes.clear();

    const title = document.createElement('strong');
    title.textContent = 'Activity Type';
    container.append(title, document.createElement('br'));

    for (const { type, color, name } of currentTypes) {
      const label = document.createElement('label');
      label.style.display = 'block';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = !hiddenTypes.has(type);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) hiddenTypes.delete(type);
        else hiddenTypes.add(type);
        onToggle(type, checkbox.checked);
        postToParent({ type: 'gpxworldmap-activity-types', hiddenTypes: [...hiddenTypes] });
      });
      checkboxes.set(type, checkbox);

      const swatch = document.createElement('span');
      swatch.className = 'swatch';
      swatch.style.background = color;

      label.append(checkbox, swatch, name ?? type);
      container.append(label);
    }
  }
}
