import './ActivityColorControl.css';
import '../Shared/legend.css';
import type { ActivityTypeColor } from '../../Web.Pages/Features/Shared/types';

const palette = [
  '#fc4c02', '#00b0ff', '#8a8a8a', '#e6194b', '#3cb44b', '#ffe119',
  '#4363d8', '#f58231', '#911eb4', '#46f0f0', '#f032e6', '#bcf60c',
  '#fabebe', '#008080', '#e6beff', '#9a6324', '#800000', '#aaffc3',
  '#808000', '#ffd8b1', '#000075', '#808080', '#ffffff', '#000000',
];

interface ActivityColorRow {
  colorButton: HTMLButtonElement;
  palette: HTMLElement;
  options: HTMLButtonElement[];
}

export interface ActivityColorControl {
  setColor(type: string, color: string): void;
}

/** Leaflet control for choosing activity colors from a compact grid of swatches. */
export function addActivityColorControl(
  map: L.Map,
  types: ActivityTypeColor[],
  onColorChanged: (type: string, color: string) => void,
): ActivityColorControl {
  const rows = new Map<string, ActivityColorRow>();
  const control = new L.Control({ position: 'topright' });

  control.onAdd = () => {
    const container = L.DomUtil.create('div', 'legend activity-color-control');
    const title = document.createElement('strong');
    title.textContent = 'Activity colors';
    container.append(title);

    for (const { type, color } of types) {
      const row = document.createElement('div');
      row.className = 'activity-color-row';

      const label = document.createElement('span');
      label.textContent = type;

      const colorButton = document.createElement('button');
      colorButton.type = 'button';
      colorButton.className = 'activity-color-current';
      colorButton.style.backgroundColor = color;
      colorButton.setAttribute('aria-label', `Choose ${type} color`);
      colorButton.setAttribute('aria-expanded', 'false');
      colorButton.title = `Choose ${type} color`;

      const colorPalette = document.createElement('div');
      colorPalette.className = 'activity-color-palette';
      colorPalette.setAttribute('role', 'group');
      colorPalette.setAttribute('aria-label', `${type} color choices`);
      colorPalette.hidden = true;

      const options: HTMLButtonElement[] = [];
      for (const choice of palette) {
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'activity-color-option';
        option.style.backgroundColor = choice;
        option.setAttribute('aria-label', choice);
        option.setAttribute('aria-pressed', String(choice.toLowerCase() === color.toLowerCase()));
        option.title = choice;
        option.addEventListener('click', () => {
          setColor(type, choice);
          onColorChanged(type, choice);
          colorPalette.hidden = true;
          colorButton.setAttribute('aria-expanded', 'false');
        });
        options.push(option);
        colorPalette.append(option);
      }

      colorButton.addEventListener('click', () => {
        const open = colorPalette.hidden;
        for (const otherRow of rows.values()) {
          otherRow.palette.hidden = true;
          otherRow.colorButton.setAttribute('aria-expanded', 'false');
        }
        colorPalette.hidden = !open;
        colorButton.setAttribute('aria-expanded', String(open));
      });

      row.append(label, colorButton, colorPalette);
      container.append(row);
      rows.set(type, { colorButton, palette: colorPalette, options });
    }

    L.DomEvent.disableClickPropagation(container);
    return container;
  };
  control.addTo(map);

  return {
    setColor,
  };

  function setColor(type: string, color: string): void {
    const row = rows.get(type);
    if (!row) return;
    row.colorButton.style.backgroundColor = color;
    for (const [index, option] of row.options.entries()) {
      option.setAttribute('aria-pressed', String(palette[index]?.toLowerCase() === color.toLowerCase()));
    }
  }
}
