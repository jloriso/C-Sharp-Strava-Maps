import './EditorControl.css';
import '../Shared/legend.css';
import type { MapEditorControlId } from '../../Web.Pages/Features/Shared/messages';

const controls: { id: MapEditorControlId; label: string }[] = [
  { id: 'bookmark', label: 'Bookmark' },
  { id: 'activity-types', label: 'Activity Types' },
];

export interface EditorControl {
  setDisabled(disabled: boolean): void;
}

/** Dropdown for selecting which map control to edit. */
export function createEditorControl(
  parent: HTMLElement,
  selectedControl: MapEditorControlId,
  onSelect: (control: MapEditorControlId) => void,
): EditorControl {
  const container = document.createElement('label');
  container.className = 'legend editor-control';

  const title = document.createElement('span');
  title.textContent = 'Edit control';

  const select = document.createElement('select');
  select.className = 'editor-control-select';
  select.setAttribute('aria-label', 'Control to edit');
  for (const control of controls) {
    const option = document.createElement('option');
    option.value = control.id;
    option.textContent = control.label;
    select.append(option);
  }
  select.value = selectedControl;
  select.addEventListener('change', () => {
    const selected = controls.find(control => control.id === select.value);
    if (selected) onSelect(selected.id);
  });

  container.append(title, select);
  parent.append(container);
  return {
    setDisabled(disabled) {
      select.disabled = disabled;
    },
  };
}
