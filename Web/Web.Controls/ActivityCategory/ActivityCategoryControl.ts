import './ActivityCategoryControl.css';
import '../Shared/legend.css';
import { findUnusedActivityColor } from '../ActivityColor/ActivityColorPalette';
import { addBaseTiles } from '../../Web.Pages/Maps/Shared/baseMap';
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
  tileUrlQuery: string,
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
  const dialogDocument = window.parent === window ? document : window.parent.document;
  const previewMaps = new Set<L.Map>();
  const previewRequests = new Set<AbortController>();
  const previewActivities = new WeakMap<Element, ActivitySummary>();
  let previewObserver: IntersectionObserver | undefined;
  installParentStyles(dialogDocument);
  const dialog = dialogDocument.createElement('dialog');
  dialog.className = 'activity-category-dialog';
  dialog.setAttribute('aria-label', 'Activity type details');
  dialogDocument.body.append(dialog);

  const control = new L.Control({ position: 'bottomright' });
  control.onAdd = () => {
    container = L.DomUtil.create('div', 'legend activity-category-control');
    render();
    L.DomEvent.disableClickPropagation(container);
    return container;
  };
  control.addTo(map);

  const dialogHeader = dialogDocument.createElement('header');
  dialogHeader.className = 'activity-category-dialog-header';
  const heading = dialogDocument.createElement('h2');
  const closeButton = dialogDocument.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'activity-category-close';
  closeButton.setAttribute('aria-label', 'Close activity list');
  closeButton.textContent = '×';
  closeButton.addEventListener('click', () => dialog.close());
  dialogHeader.append(heading, closeButton);

  const assignment = dialogDocument.createElement('div');
  assignment.className = 'activity-category-assignment';
  const existingGroup = dialogDocument.createElement('div');
  existingGroup.className = 'activity-category-assignment-row';
  categorySelect = dialogDocument.createElement('select');
  categorySelect.setAttribute('aria-label', 'Add activity type to existing category');
  const moveButton = dialogDocument.createElement('button');
  moveButton.type = 'button';
  moveButton.textContent = 'Add to category';
  moveButton.addEventListener('click', () => {
    if (activeType && categorySelect) moveType(activeType, categorySelect.value);
  });
  existingGroup.append(categorySelect, moveButton);

  const createGroup = dialogDocument.createElement('div');
  createGroup.className = 'activity-category-assignment-row';
  categoryNameInput = dialogDocument.createElement('input');
  categoryNameInput.type = 'text';
  categoryNameInput.maxLength = 40;
  categoryNameInput.placeholder = 'New category name';
  categoryNameInput.setAttribute('aria-label', 'New category name');
  const createButton = dialogDocument.createElement('button');
  createButton.type = 'button';
  createButton.textContent = 'Create category';
  createButton.addEventListener('click', () => {
    if (activeType && categoryNameInput) createCategory(activeType, categoryNameInput.value);
  });
  createGroup.append(categoryNameInput, createButton);
  assignment.append(existingGroup, createGroup);

  list = dialogDocument.createElement('div');
  list.className = 'activity-category-activity-list';
  list.setAttribute('aria-live', 'polite');
  const footer = dialogDocument.createElement('footer');
  footer.className = 'activity-category-dialog-footer';
  dialogStatus = dialogDocument.createElement('span');
  dialogStatus.className = 'activity-category-status';
  dialogStatus.setAttribute('role', 'status');
  loadMoreButton = dialogDocument.createElement('button');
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
    previewObserver?.disconnect();
    previewObserver = undefined;
    previewRequests.forEach(controller => controller.abort());
    previewRequests.clear();
    previewMaps.forEach(mapPreview => mapPreview.remove());
    previewMaps.clear();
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
      const visibleTypes = category.activityTypes.filter(type => activityTypes.includes(type));
      count.textContent = String(visibleTypes.length);
      summary.append(color, categoryName, count);
      details.append(summary);

      const itemList = document.createElement('div');
      itemList.className = 'activity-category-items';
      if (visibleTypes.length === 0) {
        const empty = document.createElement('span');
        empty.className = 'activity-category-empty';
        empty.textContent = 'No mapped activity types';
        itemList.append(empty);
      }

      for (const type of visibleTypes) {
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
      const option = dialogDocument.createElement('option');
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
      page.activities.forEach(activity => {
        const row = createActivityRow(activity);
        list?.append(row);
        observeActivityPreview(row, activity);
      });
      if (reset && page.activities.length === 0) {
        const empty = dialogDocument.createElement('p');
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
    const row = dialogDocument.createElement('article');
    row.className = 'activity-category-activity';
    const content = dialogDocument.createElement('div');
    content.className = 'activity-category-activity-copy';
    const name = dialogDocument.createElement('strong');
    name.textContent = activity.name;
    const date = dialogDocument.createElement('time');
    date.textContent = activity.date
      ? new Date(activity.date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
      : 'No date';
    content.append(name, date);
    const preview = dialogDocument.createElement('div');
    preview.className = 'activity-category-map-preview';
    preview.setAttribute('role', 'img');
    preview.setAttribute('aria-label', `Map preview of ${activity.name}`);
    preview.textContent = 'Loading map preview…';
    row.append(content, preview);
    previewActivities.set(preview, activity);
    return row;
  }

  function observeActivityPreview(row: HTMLElement, activity: ActivitySummary): void {
    const preview = row.querySelector<HTMLElement>('.activity-category-map-preview');
    if (!preview) return;
    previewActivities.set(preview, activity);
    if (!previewObserver) {
      const Observer = dialogDocument.defaultView?.IntersectionObserver;
      if (!Observer) {
        void loadMapPreview(preview, activity);
        return;
      }
      previewObserver = new Observer(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          previewObserver?.unobserve(entry.target);
          const item = previewActivities.get(entry.target);
          if (item) void loadMapPreview(entry.target as HTMLElement, item);
        }
      }, { root: dialog, rootMargin: '120px' });
    }
    previewObserver.observe(preview);
  }

  async function loadMapPreview(preview: HTMLElement, activity: ActivitySummary): Promise<void> {
    const currentRequest = requestId;
    const controller = new AbortController();
    let mapPreview: L.Map | undefined;
    previewRequests.add(controller);
    try {
      const response = await fetch(`/activity-feed/activities/${encodeURIComponent(activity.id)}.json`, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const detail: unknown = await response.json();
      if (!isRouteDetails(detail)) throw new Error('The activity has no route map data.');
      if (currentRequest !== requestId || !dialog.open) return;

      preview.replaceChildren();
      const previewMap = L.map(preview, {
        zoomControl: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        boxZoom: false,
        keyboard: false,
        dragging: false,
        touchZoom: false,
      });
      mapPreview = previewMap;
      addBaseTiles(previewMap, tileUrlQuery);
      const color = currentCategories.find(category => category.activityTypes.includes(activity.type))?.color
        ?? '#3388ff';
      const bounds = L.latLngBounds([]);
      for (const segment of detail.segments) {
        const points: L.LatLngTuple[] = [];
        for (let index = 0; index + 1 < segment.length; index += 2) {
          const point: L.LatLngTuple = [segment[index], segment[index + 1]];
          points.push(point);
          bounds.extend(point);
        }
        if (points.length > 1) L.polyline(points, { color, weight: 3, opacity: 0.9 }).addTo(previewMap);
      }
      if (!bounds.isValid()) throw new Error('The activity route is empty.');
      previewMap.fitBounds(bounds, { padding: [8, 8], maxZoom: 14, animate: false });
      previewMaps.add(previewMap);
      requestAnimationFrame(() => previewMap.invalidateSize({ pan: false }));
    } catch (error) {
      if (controller.signal.aborted || currentRequest !== requestId) return;
      mapPreview?.remove();
      console.error(`Could not load map preview for ${activity.name}.`, error);
      preview.textContent = 'Map preview unavailable.';
      preview.classList.add('is-error');
    } finally {
      previewRequests.delete(controller);
    }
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
    void save(next, true);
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
      void save(next, true);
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

  async function save(next: ActivityCategory[], closeAfterSave = false): Promise<void> {
    if (saving) return;
    saving = true;
    moveButton.disabled = true;
    createButton.disabled = true;
    setStatus('Saving categories…');
    try {
      await onCategoriesChanged(next);
      setStatus('Categories saved.');
      if (closeAfterSave) dialog.close();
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

function isRouteDetails(value: unknown): value is { segments: number[][] } {
  if (typeof value !== 'object' || value === null || !('segments' in value) || !Array.isArray(value.segments))
    return false;
  return value.segments.some(segment => Array.isArray(segment)
    && segment.length >= 4
    && segment.length % 2 === 0
    && segment.every(coordinate => typeof coordinate === 'number' && Number.isFinite(coordinate)));
}

function installParentStyles(dialogDocument: Document): void {
  if (dialogDocument.getElementById('activity-category-portal-style')) return;

  const style = dialogDocument.createElement('style');
  style.id = 'activity-category-portal-style';
  let scopedCss = '';
  for (const sheet of Array.from(document.styleSheets)) {
    if (!(sheet.ownerNode instanceof HTMLStyleElement)) continue;
    scopedCss += activityCategoryRules(sheet.cssRules);
  }
  style.textContent = scopedCss;
  dialogDocument.head.append(style);

  const leafletStylesheet = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href*="leaflet.css"]');
  if (leafletStylesheet && !Array.from(dialogDocument.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'))
    .some(link => link.href === leafletStylesheet.href)) {
    const parentLeafletStylesheet = dialogDocument.createElement('link');
    parentLeafletStylesheet.rel = 'stylesheet';
    parentLeafletStylesheet.href = leafletStylesheet.href;
    dialogDocument.head.append(parentLeafletStylesheet);
  }
}

function activityCategoryRules(rules: CSSRuleList): string {
  let result = '';
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSStyleRule) {
      if (rule.selectorText.includes('.activity-category-')) result += `${rule.cssText}\n`;
    } else if (rule instanceof CSSMediaRule) {
      const nestedRules = activityCategoryRules(rule.cssRules);
      if (nestedRules) result += `@media ${rule.conditionText} {${nestedRules}}\n`;
    }
  }
  return result;
}
