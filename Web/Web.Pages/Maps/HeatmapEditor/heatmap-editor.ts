import type { HeatLayer, HeatMapOptions } from 'leaflet';
import '../Shared/mapPage.css';
import './heatmap-editor.css';
import { readPageData } from '../../Features/Shared/pageData';
import { getElement } from '../../Features/Shared/types';
import { createBaseMap, type MapPageSettings } from '../Shared/baseMap';
import { loadMapData } from '../Shared/mapData';
import {
<<<<<<< HEAD
  normalizeHeatData,
  type HeatNormalization,
=======
  applyHeatmapVisualState,
  defaultHeatmapVisualState,
  heatmapPalettes,
  loadHeatmapPreset,
  normalizeHeatData,
  saveHeatmapPreset,
  type HeatNormalization,
  type HeatPalette,
>>>>>>> heatmap-customizations
  type HeatPoint,
  type HeatmapData,
} from '../Shared/heatmapData';

interface HeatmapEditorPageData {
  dataUrl: string;
  settings: MapPageSettings;
}

<<<<<<< HEAD
interface VisualState {
  radius: number;
  blur: number;
  intensity: number;
  contrast: number;
  minOpacity: number;
  maxZoom: number;
  normalization: HeatNormalization;
  palette: PaletteId;
}

type PaletteId = 'classic' | 'fire' | 'ocean' | 'mono';
=======
>>>>>>> heatmap-customizations
type SliderKey = 'radius' | 'blur' | 'intensity' | 'contrast' | 'minOpacity' | 'maxZoom';

interface SliderDefinition {
  key: SliderKey;
  label: string;
  min: number;
  max: number;
  step: number;
  description: string;
  format(value: number): string;
}

<<<<<<< HEAD
const defaults: VisualState = {
  radius: 8,
  blur: 10,
  intensity: 1,
  contrast: 1,
  minOpacity: 30,
  maxZoom: 15,
  normalization: 'log',
  palette: 'classic',
};

const palettes: Record<PaletteId, Record<number, string>> = {
  classic: { 0.2: 'blue', 0.4: 'lime', 0.6: 'orange', 0.85: 'red' },
  fire: { 0.2: '#fef3c7', 0.4: '#fb923c', 0.65: '#ef4444', 0.85: '#7f1d1d' },
  ocean: { 0.2: '#dbeafe', 0.4: '#38bdf8', 0.65: '#2563eb', 0.85: '#1e3a8a' },
  mono: { 0.2: '#f8fafc', 0.4: '#94a3b8', 0.65: '#475569', 0.85: '#0f172a' },
};

=======
>>>>>>> heatmap-customizations
const sliderDefinitions: SliderDefinition[] = [
  {
    key: 'radius',
    label: 'Radius',
    min: 4,
    max: 30,
    step: 1,
    description: 'Changes the size of each activity point on the map.',
    format: value => `${value}px`,
  },
  {
    key: 'blur',
    label: 'Blur',
    min: 0,
    max: 40,
    step: 1,
    description: 'Softens the edges of heat so nearby points blend together.',
    format: value => `${value}px`,
  },
  {
    key: 'intensity',
    label: 'Intensity',
    min: 0.5,
    max: 3,
    step: 0.1,
    description: 'Raises or lowers the overall strength of the heat peaks.',
    format: value => value.toFixed(1),
  },
  {
    key: 'contrast',
    label: 'Contrast',
    min: 0.5,
    max: 3,
    step: 0.1,
    description: 'Makes busy areas stand out more or flattens differences between areas.',
    format: value => value.toFixed(1),
  },
  {
    key: 'minOpacity',
    label: 'Minimum opacity',
    min: 0,
    max: 100,
    step: 1,
    description: 'Controls how visible low-density heat remains on the map.',
    format: value => `${value}%`,
  },
  {
    key: 'maxZoom',
    label: 'Zoom influence',
    min: 10,
    max: 19,
    step: 1,
    description: 'Sets the zoom level where heat point size stops growing.',
    format: value => `z${value}`,
  },
];

const { dataUrl, settings } = readPageData<HeatmapEditorPageData>();
const { map } = createBaseMap(settings);
const sliderContainer = getElement('heatmap-editor-sliders');
const selectContainer = getElement('heatmap-editor-selects');
const status = getElement('heatmap-editor-status');
const resetButton = getElement<HTMLButtonElement>('reset-heatmap');
const saveButton = getElement<HTMLButtonElement>('save-heatmap-preset');
const tooltip = createTooltip();
<<<<<<< HEAD
let state = loadPreset() ?? { ...defaults };
=======
let state = loadHeatmapPreset() ?? { ...defaultHeatmapVisualState };
>>>>>>> heatmap-customizations
let rawData: HeatmapData | undefined;
let basePoints: HeatPoint[] = [];
let heatLayer: HeatLayer | undefined;
let updateTimer: ReturnType<typeof setTimeout> | undefined;
let pendingDataRebuild = false;

createSliderControls();
createSelectControls();
bindActions();
applyStateToControls();

void loadMapData<HeatmapData>(dataUrl).then(data => {
  rawData = data;
  rebuildData();
  heatLayer = L.heatLayer([], heatOptions()).addTo(map);
  applyHeatData();
  applyHeatOptions();
});

function createSliderControls(): void {
  for (const definition of sliderDefinitions) {
    const control = document.createElement('div');
    control.className = 'heatmap-editor-control';

    const label = document.createElement('div');
    label.className = 'heatmap-editor-control-label';
    label.append(definition.label);

    const info = document.createElement('span');
    info.className = 'heatmap-editor-info';
    info.tabIndex = 0;
    info.textContent = 'i';
    info.dataset.tooltip = definition.description;
    info.setAttribute('aria-label', definition.description);
    info.setAttribute('aria-describedby', tooltip.id);
    info.addEventListener('mouseenter', () => showTooltip(info));
    info.addEventListener('mouseleave', hideTooltip);
    info.addEventListener('focus', () => showTooltip(info));
    info.addEventListener('blur', hideTooltip);
    label.append(info);

    const input = document.createElement('input');
    input.id = `heatmap-${definition.key}`;
    input.setAttribute('aria-label', definition.label);
    input.type = 'range';
    input.min = String(definition.min);
    input.max = String(definition.max);
    input.step = String(definition.step);

    const stepper = document.createElement('span');
    stepper.className = 'heatmap-editor-stepper';
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.textContent = '−';
    minus.setAttribute('aria-label', `Decrease ${definition.label}`);
    const output = document.createElement('output');
    output.htmlFor = input.id;
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.textContent = '+';
    plus.setAttribute('aria-label', `Increase ${definition.label}`);
    stepper.append(minus, output, plus);
    label.append(stepper);

    const setValue = (value: number): void => {
      const bounded = Math.max(definition.min, Math.min(definition.max, value));
      const precision = definition.step < 1 ? 1 : 0;
      const rounded = Number(bounded.toFixed(precision));
      input.value = String(rounded);
      state[definition.key] = rounded;
      output.textContent = definition.format(rounded);
      scheduleUpdate(false);
    };

    input.addEventListener('input', () => {
      setValue(Number(input.value));
    });
    minus.addEventListener('click', () => setValue(Number(input.value) - definition.step));
    plus.addEventListener('click', () => setValue(Number(input.value) + definition.step));

    control.append(label, input);
    sliderContainer.append(control);
  }

}

function createTooltip(): HTMLDivElement {
  const element = document.createElement('div');
  element.id = 'heatmap-editor-tooltip';
  element.className = 'heatmap-editor-tooltip';
  element.setAttribute('role', 'tooltip');
  element.hidden = true;
  document.body.append(element);
  return element;
}

function showTooltip(info: HTMLElement): void {
  tooltip.textContent = info.dataset.tooltip ?? '';
  tooltip.hidden = false;
  const rect = info.getBoundingClientRect();
  const tooltipWidth = tooltip.offsetWidth;
  const margin = 8;
  let left = rect.left - tooltipWidth - margin;
  if (left < margin) left = rect.right + margin;
  const maxLeft = window.innerWidth - tooltipWidth - margin;
  left = Math.max(margin, Math.min(left, maxLeft));
  const top = Math.max(
    tooltip.offsetHeight / 2 + margin,
    Math.min(rect.top + rect.height / 2, window.innerHeight - tooltip.offsetHeight / 2 - margin),
  );
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function hideTooltip(): void {
  tooltip.hidden = true;
}

function createSelectControls(): void {
  createSelect(
    'Normalization',
    'heatmap-normalization',
    [
      { value: 'log', label: 'Logarithmic' },
      { value: 'sqrt', label: 'Square root' },
      { value: 'linear', label: 'Linear' },
    ],
    value => {
      state.normalization = value as HeatNormalization;
      scheduleUpdate(true);
    },
  );
  createSelect(
    'Palette',
    'heatmap-palette',
    [
      { value: 'classic', label: 'Classic' },
      { value: 'fire', label: 'Fire' },
      { value: 'ocean', label: 'Ocean' },
      { value: 'mono', label: 'Monochrome' },
    ],
    value => {
<<<<<<< HEAD
      state.palette = value as PaletteId;
=======
      state.palette = value as HeatPalette;
>>>>>>> heatmap-customizations
      scheduleUpdate(false);
    },
  );
}

function createSelect(
  labelText: string,
  id: string,
  options: { value: string; label: string }[],
  onChange: (value: string) => void,
): void {
  const label = document.createElement('label');
  label.className = 'heatmap-editor-select';
  label.htmlFor = id;
  label.append(labelText);
  const select = document.createElement('select');
  select.id = id;
  for (const option of options) {
    const element = document.createElement('option');
    element.value = option.value;
    element.textContent = option.label;
    select.append(element);
  }
  select.addEventListener('change', () => onChange(select.value));
  label.append(select);
  selectContainer.append(label);
}

function bindActions(): void {
  resetButton.addEventListener('click', () => {
<<<<<<< HEAD
    state = { ...defaults };
=======
    state = { ...defaultHeatmapVisualState };
>>>>>>> heatmap-customizations
    applyStateToControls();
    rebuildData();
    applyHeatData();
    applyHeatOptions();
    status.textContent = 'Defaults restored.';
  });
  saveButton.addEventListener('click', () => {
    try {
<<<<<<< HEAD
      localStorage.setItem('gpxworldmap-heatmap-preset', JSON.stringify(state));
=======
      saveHeatmapPreset(state);
>>>>>>> heatmap-customizations
      status.textContent = 'Preset saved in this browser.';
    } catch (error) {
      status.textContent = `Couldn't save the preset: ${error instanceof Error ? error.message : 'Unknown error'}`;
    }
  });
}

function applyStateToControls(): void {
  for (const definition of sliderDefinitions) {
    const input = getElement<HTMLInputElement>(`heatmap-${definition.key}`);
    const output = input.previousElementSibling?.querySelector('output');
    input.value = String(state[definition.key]);
    if (output) output.textContent = definition.format(state[definition.key]);
  }
  getElement<HTMLSelectElement>('heatmap-normalization').value = state.normalization;
  getElement<HTMLSelectElement>('heatmap-palette').value = state.palette;
}

function scheduleUpdate(shouldRebuildData: boolean): void {
  pendingDataRebuild ||= shouldRebuildData;
  if (updateTimer) clearTimeout(updateTimer);
  updateTimer = setTimeout(() => {
    updateTimer = undefined;
    requestAnimationFrame(() => {
      if (pendingDataRebuild) rebuildData();
      pendingDataRebuild = false;
      applyHeatData();
      applyHeatOptions();
    });
  }, 80);
}

function rebuildData(): void {
  if (!rawData) return;
  const normalized = normalizeHeatData(rawData, state.normalization);
  basePoints = [];
  appendPoints(basePoints, Object.values(normalized.undatedPointsByType));
  for (const activity of normalized.timelineActivities) {
    appendPoints(basePoints, [activity.points]);
  }
}

function appendPoints(target: HeatPoint[], groups: HeatPoint[][]): void {
  for (const group of groups) {
    for (const point of group) target.push(point);
  }
}

function applyHeatData(): void {
  if (!heatLayer) return;
<<<<<<< HEAD
  const adjusted: HeatPoint[] = new Array(basePoints.length);
  for (let i = 0; i < basePoints.length; i++) {
    const [lat, lon, weight] = basePoints[i];
    const contrastWeight = Math.pow(weight, state.contrast);
    adjusted[i] = [lat, lon, Math.min(1, contrastWeight * state.intensity)];
  }
  heatLayer.setLatLngs(adjusted);
=======
  heatLayer.setLatLngs(applyHeatmapVisualState(basePoints, state));
>>>>>>> heatmap-customizations
}

function applyHeatOptions(): void {
  heatLayer?.setOptions(heatOptions());
}

function heatOptions(): HeatMapOptions {
  return {
    radius: state.radius,
    blur: state.blur,
    maxZoom: state.maxZoom,
    minOpacity: state.minOpacity / 100,
<<<<<<< HEAD
    gradient: palettes[state.palette],
  };
}

function loadPreset(): VisualState | undefined {
  const saved = localStorage.getItem('gpxworldmap-heatmap-preset');
  if (!saved) return undefined;
  try {
    const parsed: unknown = JSON.parse(saved);
    if (!isVisualState(parsed)) {
      status.textContent = 'Ignoring an invalid saved heatmap preset.';
      return undefined;
    }
    return parsed;
  } catch (error) {
    status.textContent = `Couldn't read the saved preset: ${error instanceof Error ? error.message : 'Unknown error'}`;
    return undefined;
  }
}

function isVisualState(value: unknown): value is VisualState {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<VisualState>;
  return typeof candidate.radius === 'number'
    && typeof candidate.blur === 'number'
    && typeof candidate.intensity === 'number'
    && typeof candidate.contrast === 'number'
    && typeof candidate.minOpacity === 'number'
    && typeof candidate.maxZoom === 'number'
    && (candidate.normalization === 'log'
      || candidate.normalization === 'sqrt'
      || candidate.normalization === 'linear')
    && (candidate.palette === 'classic'
      || candidate.palette === 'fire'
      || candidate.palette === 'ocean'
      || candidate.palette === 'mono');
}
=======
    gradient: heatmapPalettes[state.palette],
  };
}
>>>>>>> heatmap-customizations
