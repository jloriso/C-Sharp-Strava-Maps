import './ActivityCategoryControl.css';
import '../Shared/legend.css';
import { findUnusedActivityColor } from '../ActivityColor/ActivityColorPalette';
import type { ActivityCategory } from '../../Web.Pages/Features/Shared/types';

const pageSize = 20;
const baseCategoryIds = new Set(['run', 'bike', 'other']);

interface ActivitySummary {
  id: string;
  type: string;
  name: string;
  date: string | null;
  hasRoute: boolean;
}

interface ActivitySummaryPage {
  activities: ActivitySummary[];
  total: number;
  offset: number;
  limit: number;
}

export interface ActivityCategoryControl {
  setCategories(categories: ActivityCategory[]): void;
  closeActivityList(): void;
}

/** Leaflet control for inspecting raw activity types and assigning them to map categories. */
export function addActivityCategoryControl(
  map: L.Map,
  activityTypes: string[],
  categories: ActivityCategory[],
  onCategoriesChanged: (categories: ActivityCategory[]) => Promise<void>,
  onOpenActivity: (activityId: string) => void,
): ActivityCategoryControl {
  let currentCategories = cloneCategories(categories);
  let container: HTMLElement | undefined;
  let saving = false;
  let activeType: string | undefined;
  let requestId = 0;
  let nextOffset = 0;
  let totalActivities = 0;
  let controlStatus: HTMLElement | undefined;
  let dialogStatus: HTMLElement | undefined;
  let list: HTMLElement | undefined;
  let loadMoreButton: HTMLButtonElement | undefined;
  let categorySelect: HTMLSelectElement | undefined;
  let categoryNameInput: HTMLInputElement | undefined;
  const dialog = document.createElement('dialog');
  dialog.className = 'activity-category-dialog';
  dialog.setAttribute('aria-label', 'Activity type details');
  document.body.append(dialog);

  const control = new L.Control({ position: 'bottomright' });
  control.onAdd = () => {
    container = L.DomUtil.create('div', 'legend activity-category-control');
    render();
    L.DomEvent.disableClickPropagation(container);
    return container;
  };
  control.addTo(map);

  const dialogHeader = document.createElement('header');
  dialogHeader.className = 'activity-category-dialog-header';
  const heading = document.createElement('h2');
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'activity-category-close';
  closeButton.setAttribute('aria-label', 'Close activity list');
  closeButton.textContent = '×';
  closeButton.addEventListener('click', () => dialog.close());
  dialogHeader.append(heading, closeButton);

  const assignment = document.createElement('div');
  assignment.className = 'activity-category-assignment';
  const existingGroup = document.createElement('div');
  existingGroup.className = 'activity-category-assignment-row';
  categorySelect = document.createElement('select');
  categorySelect.setAttribute('aria-label', 'Add activity type to existing category');
  const moveButton = document.createElement('button');
  moveButton.type = 'button';
  moveButton.textContent = 'Add to category';
  moveButton.addEventListener('click', () => {
    if (activeType && categorySelect) moveType(activeType, categorySelect.value);
  });
  existingGroup.append(categorySelect, moveButton);

  const createGroup = document.createElement('div');
  createGroup.className = 'activity-category-assignment-row';
  categoryNameInput = document.createElement('input');
  categoryNameInput.type = 'text';
  categoryNameInput.maxLength = 40;
  categoryNameInput.placeholder = 'New category name';
  categoryNameInput.setAttribute('aria-label', 'New category name');
  const createButton = document.createElement('button');
  createButton.type = 'button';
  createButton.textContent = 'Create category';
  createButton.addEventListener('click', () => {
    if (activeType && categoryNameInput) createCategory(activeType, categoryNameInput.value);
  });
  createGroup.append(categoryNameInput, createButton);
  assignment.append(existingGroup, createGroup);

  list = document.createElement('div');
  list.className = 'activity-category-activity-list';
  list.setAttribute('aria-live', 'polite');
  const footer = document.createElement('footer');
  footer.className = 'activity-category-dialog-footer';
  dialogStatus = document.createElement('span');
  dialogStatus.className = 'activity-category-status';
  dialogStatus.setAttribute('role', 'status');
  loadMoreButton = document.createElement('button');
  loadMoreButton.type = 'button';
  loadMoreButton.textContent = 'Load more activities';
  loadMoreButton.hidden = true;
  loadMoreButton.addEventListener('click', () => void loadActivities(false));
  footer.append(dialogStatus, loadMoreButton);
  dialog.append(dialogHeader, assignment, list, footer);
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    requestId++;
  });

  return {
    setCategories(nextCategories) {
      currentCategories = cloneCategories(nextCategories);
      render();
      if (activeType) renderCategoryOptions(activeType);
    },
    closeActivityList() {
      if (dialog.open) dialog.close();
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

      const itemList = document.createElement('div');
      itemList.className = 'activity-category-items';
      if (category.activityTypes.length === 0) {
        const empty = document.createElement('span');
        empty.className = 'activity-category-empty';
        empty.textContent = 'No activity types';
        itemList.append(empty);
      }

      for (const type of category.activityTypes) {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'activity-category-item';
        item.textContent = type;
        item.setAttribute('aria-label', `View activities for ${type}`);
        item.addEventListener('click', () => void openActivityType(type));
        itemList.append(item);
      }
      details.append(itemList);
      container.append(details);
    }

    controlStatus = document.createElement('div');
    controlStatus.className = 'activity-category-status';
    controlStatus.setAttribute('role', 'status');
    controlStatus.setAttribute('aria-live', 'polite');
    container.append(controlStatus);
  }

  async function openActivityType(type: string): Promise<void> {
    if (!activityTypes.includes(type)) return;
    activeType = type;
    heading.textContent = `${type} activities`;
    renderCategoryOptions(type);
    if (categoryNameInput) categoryNameInput.value = '';
    list?.replaceChildren();
    nextOffset = 0;
    totalActivities = 0;
    if (loadMoreButton) loadMoreButton.hidden = true;
    if (!dialog.open) dialog.showModal();
    await loadActivities(true);
  }

  function renderCategoryOptions(type: string): void {
    if (!categorySelect) return;
    const currentCategory = currentCategories.find(category => category.activityTypes.includes(type));
    categorySelect.replaceChildren();
    for (const category of currentCategories) {
      const option = document.createElement('option');
      option.value = category.id;
      option.textContent = category.name;
      categorySelect.append(option);
    }
    if (currentCategory) categorySelect.value = currentCategory.id;
  }

  async function loadActivities(reset: boolean): Promise<void> {
    if (!activeType || !list || !dialogStatus || !loadMoreButton) return;
    const currentRequest = requestId;
    dialogStatus.textContent = 'Loading activities…';
    loadMoreButton.disabled = true;
    try {
      const params = new URLSearchParams({
        type: activeType,
        offset: String(reset ? 0 : nextOffset),
        limit: String(pageSize),
      });
      const response = await fetch(`/api/activity-categories/activities?${params}`);
      if (!response.ok) throw new Error(await responseError(response));
      const page: unknown = await response.json();
      if (!isActivitySummaryPage(page)) throw new Error('The server returned an invalid activity page.');
      if (page.offset !== Number(params.get('offset')) || page.limit !== pageSize)
        throw new Error('The server returned an unexpected activity page.');
      if (currentRequest !== requestId || activeType !== params.get('type')) return;

      if (reset) list.replaceChildren();
      page.activities.forEach(activity => list?.append(createActivityRow(activity)));
      if (reset && page.activities.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'activity-category-empty';
        empty.textContent = 'No activities were found for this type.';
        list.append(empty);
      }
      totalActivities = page.total;
      nextOffset = page.offset + page.activities.length;
      dialogStatus.textContent = `${totalActivities} ${totalActivities === 1 ? 'activity' : 'activities'}`;
      loadMoreButton.textContent = 'Load more activities';
      loadMoreButton.hidden = nextOffset >= totalActivities;
    } catch (error) {
      if (currentRequest !== requestId) return;
      console.error(`Could not load activities for ${activeType}.`, error);
      dialogStatus.textContent = error instanceof Error ? error.message : 'Could not load activities.';
      loadMoreButton.textContent = nextOffset === 0 ? 'Retry' : 'Retry loading activities';
      loadMoreButton.hidden = false;
    } finally {
      if (currentRequest === requestId) loadMoreButton.disabled = false;
    }
  }

  function createActivityRow(activity: ActivitySummary): HTMLElement {
    const row = document.createElement('article');
    row.className = 'activity-category-activity';
    const content = document.createElement('div');
    content.className = 'activity-category-activity-copy';
    const name = document.createElement('strong');
    name.textContent = activity.name;
    const date = document.createElement('time');
    date.textContent = activity.date
      ? new Date(activity.date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
      : 'No date';
    content.append(name, date);
    row.append(content);

    if (activity.hasRoute) {
      const openButton = document.createElement('button');
      openButton.type = 'button';
      openButton.textContent = 'Details';
      openButton.setAttribute('aria-label', `View details for ${activity.name}`);
      openButton.addEventListener('click', () => {
        dialog.close();
        onOpenActivity(activity.id);
      });
      row.append(openButton);
    } else {
      const noRoute = document.createElement('span');
      noRoute.className = 'activity-category-no-route';
      noRoute.textContent = 'No route';
      row.append(noRoute);
    }
    return row;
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
    removeEmptyCustomCategory(next, source.id);
    void save(next);
  }

  function createCategory(type: string, untrimmedName: string): void {
    const name = untrimmedName.trim();
    if (!name) {
      setStatus('Enter a category name.');
      return;
    }
    if (currentCategories.some(category => category.name.trim().toLowerCase() === name.toLowerCase())) {
      setStatus('A category with that name already exists.');
      return;
    }

    try {
      const color = findUnusedActivityColor(currentCategories.map(category => category.color));
      const next = currentCategories.map(category => ({
        ...category,
        activityTypes: category.activityTypes.filter(item => item !== type),
      }));
      const source = currentCategories.find(category => category.activityTypes.includes(type));
      next.push({ id: `custom-${crypto.randomUUID()}`, name, color, activityTypes: [type] });
      if (source) removeEmptyCustomCategory(next, source.id);
      if (categoryNameInput) categoryNameInput.value = '';
      void save(next);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not create category.');
    }
  }

  function removeEmptyCustomCategory(categories: ActivityCategory[], sourceId: string): void {
    if (baseCategoryIds.has(sourceId)) return;
    const source = categories.find(category => category.id === sourceId);
    if (source?.activityTypes.length === 0) {
      categories.splice(categories.indexOf(source), 1);
    }
  }

  async function save(next: ActivityCategory[]): Promise<void> {
    if (saving) return;
    saving = true;
    moveButton.disabled = true;
    createButton.disabled = true;
    setStatus('Saving categories…');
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
      moveButton.disabled = false;
      createButton.disabled = false;
    }
  }

  function setStatus(message: string): void {
    if (controlStatus) controlStatus.textContent = message;
    if (dialogStatus) dialogStatus.textContent = message;
  }
}

function isActivitySummaryPage(value: unknown): value is ActivitySummaryPage {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<ActivitySummaryPage>;
  return Array.isArray(candidate.activities)
    && typeof candidate.total === 'number' && Number.isInteger(candidate.total)
    && typeof candidate.offset === 'number' && Number.isInteger(candidate.offset)
    && typeof candidate.limit === 'number' && Number.isInteger(candidate.limit)
    && candidate.activities.every(activity => typeof activity === 'object' && activity !== null
      && typeof activity.id === 'string'
      && typeof activity.type === 'string'
      && typeof activity.name === 'string'
      && (typeof activity.date === 'string' || activity.date === null)
      && typeof activity.hasRoute === 'boolean');
}

async function responseError(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => undefined);
  if (typeof body === 'object' && body !== null && 'error' in body
    && typeof body.error === 'string') return body.error;
  return `Request failed (${response.status}).`;
}

function cloneCategories(categories: ActivityCategory[]): ActivityCategory[] {
  return categories.map(category => ({ ...category, activityTypes: category.activityTypes.slice() }));
}
