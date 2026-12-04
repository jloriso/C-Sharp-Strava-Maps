import './ActivityCategoryControl.css';
import '../Shared/legend.css';
import { findUnusedActivityColor } from '../ActivityColor/ActivityColorPalette';
import type { ActivityCategory } from '../../Web.Pages/Features/Shared/types';

const baseCategoryIds = new Set(['run', 'bike', 'other']);

export interface ActivityCategoryControl {
  setCategories(categories: ActivityCategory[]): void;
}

/** Leaflet control for moving raw CSV activity types between collapsible categories. */
export function addActivityCategoryControl(
  map: L.Map,
  activityTypes: string[],
  categories: ActivityCategory[],
  onCategoriesChanged: (categories: ActivityCategory[]) => Promise<void>,
): ActivityCategoryControl {
  let currentCategories = cloneCategories(categories);
  let container: HTMLElement | undefined;
  let saving = false;
  let statusText = '';
  let status: HTMLElement | undefined;
  const control = new L.Control({ position: 'bottomright' });

  control.onAdd = () => {
    container = L.DomUtil.create('div', 'legend activity-category-control');
    render();
    L.DomEvent.disableClickPropagation(container);
    return container;
  };
  control.addTo(map);

  return {
    setCategories(nextCategories) {
      currentCategories = cloneCategories(nextCategories);
      render();
    },
  };

  function render(): void {
    if (!container) return;
    container.replaceChildren();

    const title = document.createElement('strong');
    title.textContent = 'Activity categories';
    container.append(title);

    for (const category of currentCategories) {
      const details = document.createElement('details');
      details.className = 'activity-category-group';
      details.open = false;
      details.addEventListener('dragover', acceptDrop);
      details.addEventListener('dragleave', () => details.classList.remove('is-drop-target'));
      details.addEventListener('drop', event => {
        details.classList.remove('is-drop-target');
        const type = readDraggedType(event);
        if (type) moveType(type, category.id);
      });

      const summary = document.createElement('summary');
      const color = document.createElement('span');
      color.className = 'activity-category-swatch';
      color.style.backgroundColor = category.color;
      const categoryName = document.createElement('span');
      categoryName.textContent = category.name;
      const count = document.createElement('span');
      count.className = 'activity-category-count';
      count.textContent = String(category.activityTypes.length);
      summary.append(color, categoryName, count);
      details.append(summary);

      const list = document.createElement('div');
      list.className = 'activity-category-items';
      if (category.activityTypes.length === 0) {
        const empty = document.createElement('span');
        empty.className = 'activity-category-empty';
        empty.textContent = 'Drop an activity type here';
        list.append(empty);
      }

      for (const type of category.activityTypes) {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'activity-category-item';
        item.textContent = type;
        item.draggable = !saving;
        item.setAttribute('aria-label', `Move ${type} to another category`);
        item.addEventListener('dragstart', event => {
          if (!event.dataTransfer || saving) {
            event.preventDefault();
            return;
          }
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', type);
          event.dataTransfer.setData('application/x-gpxworldmap-activity-type', type);
        });
        list.append(item);
      }
      details.append(list);
      container.append(details);
    }

    const newCategory = document.createElement('div');
    newCategory.className = 'activity-category-new';
    newCategory.textContent = 'Drop an activity type here to create a category';
    newCategory.addEventListener('dragover', acceptDrop);
    newCategory.addEventListener('dragleave', () => newCategory.classList.remove('is-drop-target'));
    newCategory.addEventListener('drop', event => {
      newCategory.classList.remove('is-drop-target');
      const type = readDraggedType(event);
      if (type) createCategory(type);
    });
    container.append(newCategory);

    status = document.createElement('div');
    status.className = 'activity-category-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = statusText;
    container.append(status);
  }

  function acceptDrop(event: DragEvent): void {
    if (saving || !event.dataTransfer?.types.includes('application/x-gpxworldmap-activity-type')) return;
    event.preventDefault();
    event.dataTransfer && (event.dataTransfer.dropEffect = 'move');
    (event.currentTarget as HTMLElement).classList.add('is-drop-target');
  }

  function readDraggedType(event: DragEvent): string | undefined {
    if (!event.dataTransfer) return undefined;
    const type = event.dataTransfer.getData('application/x-gpxworldmap-activity-type')
      || event.dataTransfer.getData('text/plain');
    return activityTypes.includes(type) ? type : undefined;
  }

  function moveType(type: string, targetId: string): void {
    const source = currentCategories.find(category => category.activityTypes.includes(type));
    if (!source || source.id === targetId || !currentCategories.some(category => category.id === targetId)) return;

    const next = currentCategories.map(category => ({
      ...category,
      activityTypes: category.activityTypes.filter(item => item !== type),
    }));
    const target = next.find(category => category.id === targetId);
    if (!target) return;
    target.activityTypes.push(type);
    removeEmptyCustomCategories(next, source.id);
    void save(next);
  }

  function createCategory(type: string): void {
    const name = window.prompt(`Name the new category for ${type}:`)?.trim();
    if (!name) return;
    if (currentCategories.some(category => category.name.trim().toLowerCase() === name.toLowerCase())) {
      setStatus('A category with that name already exists.');
      return;
    }

    const color = findUnusedActivityColor(currentCategories.map(category => category.color));
    const next = currentCategories.map(category => ({
      ...category,
      activityTypes: category.activityTypes.filter(item => item !== type),
    }));
    const source = currentCategories.find(category => category.activityTypes.includes(type));
    next.push({
      id: `custom-${crypto.randomUUID()}`,
      name,
      color,
      activityTypes: [type],
    });
    if (source) removeEmptyCustomCategories(next, source.id);
    void save(next);
  }

  function removeEmptyCustomCategories(categories: ActivityCategory[], sourceId: string): void {
    if (baseCategoryIds.has(sourceId)) return;
    const source = categories.find(category => category.id === sourceId);
    if (source?.activityTypes.length === 0) {
      categories.splice(categories.indexOf(source), 1);
    }
  }

  async function save(next: ActivityCategory[]): Promise<void> {
    if (saving) return;
    saving = true;
    setStatus('Saving categories…');
    render();
    try {
      await onCategoriesChanged(next);
      setStatus('Categories saved.');
    } catch (error) {
      console.error('Could not save activity categories.', error);
      setStatus(error instanceof Error
        ? `Could not save categories: ${error.message}`
        : 'Could not save categories.');
    } finally {
      saving = false;
      render();
    }
  }

  function setStatus(message: string): void {
    statusText = message;
    if (status) status.textContent = message;
  }
}

function cloneCategories(categories: ActivityCategory[]): ActivityCategory[] {
  return categories.map(category => ({ ...category, activityTypes: category.activityTypes.slice() }));
}
