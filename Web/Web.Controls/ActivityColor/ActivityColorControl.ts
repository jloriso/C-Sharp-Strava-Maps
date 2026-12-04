import './ActivityColorControl.css';
import '../Shared/legend.css';
import { activityColorPalette } from './ActivityColorPalette';
import type { ActivityTypeColor } from '../../Web.Pages/Features/Shared/types';

export interface ActivityColorControl {
  setTypes(types: ActivityTypeColor[]): void;
}

/** Leaflet control for choosing category colors from a compact grid of swatches. */
export function addActivityColorControl(
  map: L.Map,
  types: ActivityTypeColor[],
  onColorChanged: (type: string, color: string) => Promise<void>,
): ActivityColorControl {
  let currentTypes = types.slice();
  let container: HTMLElement | undefined;
  const control = new L.Control({ position: 'topright' });

  control.onAdd = () => {
    container = L.DomUtil.create('div', 'legend activity-color-control');
    render();
    L.DomEvent.disableClickPropagation(container);
    return container;
  };
  control.addTo(map);

  return {
    setTypes(nextTypes) {
      currentTypes = nextTypes.slice();
      render();
    },
  };

  function render(): void {
    if (!container) return;
    container.replaceChildren();

    const title = document.createElement('strong');
    title.textContent = 'Activity colors';
    container.append(title);

    for (const activity of currentTypes) {
      const row = document.createElement('div');
      row.className = 'activity-color-row';

      const label = document.createElement('span');
      label.textContent = activity.name ?? activity.type;

      const colorButton = document.createElement('button');
      colorButton.type = 'button';
      colorButton.className = 'activity-color-current';
      colorButton.style.backgroundColor = activity.color;
      colorButton.setAttribute('aria-label', `Choose ${activity.name ?? activity.type} color`);
      colorButton.setAttribute('aria-expanded', 'false');
      colorButton.title = `Choose ${activity.name ?? activity.type} color`;

      const colorPalette = document.createElement('div');
      colorPalette.className = 'activity-color-palette';
      colorPalette.setAttribute('role', 'group');
      colorPalette.setAttribute('aria-label', `${activity.name ?? activity.type} color choices`);
      colorPalette.hidden = true;

      const paletteChoices = activityColorPalette.slice(0, 24);
      if (!paletteChoices.some(choice => choice.color === activity.color.toLowerCase())) {
        paletteChoices[paletteChoices.length - 1] = {
          name: 'Current category color',
          color: activity.color.toLowerCase(),
        };
      }

      for (const choice of paletteChoices) {
        const option = document.createElement('button');
        const optionLabel = `${choice.name} (${choice.color})`;
        const colorUsedByOtherType = currentTypes.some(other =>
          other.type !== activity.type && other.color.toLowerCase() === choice.color);
        option.type = 'button';
        option.className = 'activity-color-option';
        option.style.backgroundColor = choice.color;
        option.disabled = colorUsedByOtherType;
        option.setAttribute('aria-label', optionLabel);
        option.setAttribute('aria-pressed', String(choice.color === activity.color.toLowerCase()));
        option.title = optionLabel;
        option.addEventListener('click', () => {
          colorButton.disabled = true;
          void onColorChanged(activity.type, choice.color).catch(error => {
            console.error('Could not save activity category color.', error);
            status.textContent = error instanceof Error
              ? `Could not save color: ${error.message}`
              : 'Could not save color.';
          }).finally(() => {
            colorButton.disabled = false;
          });
        });
        colorPalette.append(option);
      }

      colorButton.addEventListener('click', () => {
        const open = colorPalette.hidden;
        for (const otherPalette of container?.querySelectorAll<HTMLElement>('.activity-color-palette') ?? []) {
          otherPalette.hidden = true;
          otherPalette.previousElementSibling?.setAttribute('aria-expanded', 'false');
        }
        colorPalette.hidden = !open;
        colorButton.setAttribute('aria-expanded', String(open));
      });

      row.append(label, colorButton, colorPalette);
      container.append(row);
    }

    const status = document.createElement('div');
    status.className = 'activity-color-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    container.append(status);
  }
}
