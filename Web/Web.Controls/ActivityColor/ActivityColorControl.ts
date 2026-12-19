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
  onOrderChanged: (orderedTypes: string[]) => Promise<void>,
): ActivityColorControl {
  let currentTypes = types.slice();
  let container: HTMLElement | undefined;
  let draggedType: string | undefined;
  let saving = false;
  let status: HTMLElement | undefined;
  let statusMessage = '';
  let statusIsError = false;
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
    const controlContainer = container;
    if (!controlContainer) return;
    controlContainer.replaceChildren();
    status = undefined;

    const title = document.createElement('strong');
    title.textContent = 'Activity colors';
    controlContainer.append(title);

    currentTypes.forEach((activity, index) => {
      const row = document.createElement('div');
      row.className = 'activity-color-row';

      const dragHandle = document.createElement('span');
      dragHandle.className = 'activity-color-drag-handle';
      dragHandle.draggable = !saving;
      dragHandle.tabIndex = 0;
      dragHandle.setAttribute('role', 'group');
      dragHandle.setAttribute('aria-roledescription', 'drag handle');
      dragHandle.setAttribute('aria-label',
        `Reorder ${activity.name ?? activity.type}. Use up and down arrow keys.`);
      dragHandle.title = 'Drag to reorder';

      const dragIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      dragIcon.setAttribute('viewBox', '0 0 12 18');
      dragIcon.setAttribute('width', '12');
      dragIcon.setAttribute('height', '18');
      dragIcon.setAttribute('aria-hidden', 'true');
      dragIcon.setAttribute('focusable', 'false');
      for (const x of [3, 9]) {
        for (const y of [3, 9, 15]) {
          const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          dot.setAttribute('cx', String(x));
          dot.setAttribute('cy', String(y));
          dot.setAttribute('r', '1.5');
          dragIcon.append(dot);
        }
      }
      dragHandle.append(dragIcon);
      dragHandle.addEventListener('keydown', event => {
        if (saving) return;
        if (event.key === 'ArrowUp' && index > 0) {
          event.preventDefault();
          moveType(activity.type, currentTypes[index - 1]?.type);
          container?.querySelectorAll<HTMLElement>('.activity-color-drag-handle')[index - 1]?.focus();
        } else if (event.key === 'ArrowDown' && index < currentTypes.length - 1) {
          event.preventDefault();
          moveType(activity.type, currentTypes[index + 1]?.type);
          container?.querySelectorAll<HTMLElement>('.activity-color-drag-handle')[index + 1]?.focus();
        }
      });
      dragHandle.addEventListener('dragstart', event => {
        if (!event.dataTransfer || saving) {
          event.preventDefault();
          return;
        }
        event.stopPropagation();
        draggedType = activity.type;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', activity.type);
        row.classList.add('is-dragging');
      });
      dragHandle.addEventListener('dragend', () => {
        draggedType = undefined;
        row.classList.remove('is-dragging', 'is-drop-target');
      });
      row.addEventListener('dragover', event => {
        if (!draggedType || draggedType === activity.type || saving) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        row.classList.add('is-drop-target');
      });
      row.addEventListener('dragleave', event => {
        if (event.relatedTarget instanceof Node && row.contains(event.relatedTarget)) return;
        row.classList.remove('is-drop-target');
      });
      row.addEventListener('drop', event => {
        if (!draggedType || draggedType === activity.type || saving) return;
        event.preventDefault();
        event.stopPropagation();
        row.classList.remove('is-drop-target');
        const sourceType = draggedType;
        draggedType = undefined;
        moveType(sourceType, activity.type);
      });

      const label = document.createElement('span');
      label.textContent = activity.name ?? activity.type;

      const colorButton = document.createElement('button');
      colorButton.type = 'button';
      colorButton.className = 'activity-color-current';
      colorButton.disabled = saving;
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
        option.disabled = saving || colorUsedByOtherType;
        option.setAttribute('aria-label', optionLabel);
        option.setAttribute('aria-pressed', String(choice.color === activity.color.toLowerCase()));
        option.title = optionLabel;
        option.addEventListener('click', () => {
          void saveColor(activity.type, choice.color);
        });
        colorPalette.append(option);
      }

      colorButton.addEventListener('click', () => {
        const open = colorPalette.hidden;
        for (const otherPalette of controlContainer.querySelectorAll<HTMLElement>('.activity-color-palette')) {
          otherPalette.hidden = true;
          otherPalette.previousElementSibling?.setAttribute('aria-expanded', 'false');
        }
        colorPalette.hidden = !open;
        colorButton.setAttribute('aria-expanded', String(open));
      });

      row.append(dragHandle, label, colorButton, colorPalette);
      controlContainer.append(row);
    });

    status = document.createElement('div');
    status.className = 'activity-color-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.classList.toggle('is-error', statusIsError);
    status.textContent = statusMessage;
    controlContainer.append(status);
  }

  function moveType(type: string, targetType: string | undefined): void {
    if (saving || !targetType || type === targetType) return;
    const sourceIndex = currentTypes.findIndex(item => item.type === type);
    const targetIndex = currentTypes.findIndex(item => item.type === targetType);
    if (sourceIndex < 0 || targetIndex < 0) return;

    const previousTypes = currentTypes.slice();
    const reorderedTypes = currentTypes.slice();
    const [movedType] = reorderedTypes.splice(sourceIndex, 1);
    if (!movedType) return;
    reorderedTypes.splice(targetIndex, 0, movedType);
    currentTypes = reorderedTypes;
    void persistOrder(previousTypes, reorderedTypes);
  }

  async function persistOrder(
    previousTypes: ActivityTypeColor[],
    reorderedTypes: ActivityTypeColor[],
  ): Promise<void> {
    saving = true;
    statusMessage = '';
    statusIsError = false;
    render();
    try {
      await onOrderChanged(reorderedTypes.map(activity => activity.type));
    } catch (error) {
      console.error('Could not save activity category order.', error);
      currentTypes = previousTypes;
      statusMessage = error instanceof Error
        ? `Could not save order: ${error.message}`
        : 'Could not save activity category order.';
      statusIsError = true;
    } finally {
      saving = false;
      render();
    }
  }

  async function saveColor(type: string, color: string): Promise<void> {
    if (saving) return;
    saving = true;
    statusMessage = '';
    statusIsError = false;
    render();
    try {
      await onColorChanged(type, color);
    } catch (error) {
      console.error('Could not save activity category color.', error);
      statusMessage = error instanceof Error
        ? `Could not save color: ${error.message}`
        : 'Could not save color.';
      statusIsError = true;
    } finally {
      saving = false;
      render();
    }
  }
}
