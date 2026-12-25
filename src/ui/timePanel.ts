/** Left panel: date, time of day, presets, day time-lapse, weather and season. */
import type { App } from '../core/app';
import { pad2, formatClock12, seasonOf, daysInMonth } from '../core/timeUtil';
import { WEATHER_KINDS, type SeasonMode, type WeatherKind } from '../core/types';
import { dayPresets, moonPhaseName, TIME_PRESETS } from '../scene/celestial';
import { h, svgIcon, ICONS } from './dom';
import { createPanel, type Panel } from './panel';
import { MathUtils } from 'three';

const WEATHER_LABEL: Record<WeatherKind, string> = {
  clear: 'Clear', partly: 'Partly cloudy', overcast: 'Overcast', fog: 'Fog', rain: 'Rain', thunder: 'Thunderstorm', snow: 'Snow'
};
const SEASONS: readonly { id: SeasonMode; label: string }[] = [
  { id: 'auto', label: 'Auto (from date)' }, { id: 'spring', label: 'Spring' }, { id: 'summer', label: 'Summer' },
  { id: 'autumn', label: 'Autumn' }, { id: 'winter', label: 'Winter' }
];
const SPEEDS = [
  { v: 30, l: '30× (30 min/s)' }, { v: 90, l: '90× (1.5 h/s)' }, { v: 240, l: '240× (4 h/s)' }, { v: 720, l: '720× (12 h/s)' }
];

export function buildTimePanel(app: App): Panel {
  const { store } = app;
  const panel = createPanel('time-panel', 'Time, weather & season', 'left-panel');

  const dateInput = h('input', { type: 'date', id: 'date-input', min: '1792-01-01', max: '2100-12-31', 'aria-label': 'Date' });
  const clockLabel = h('output', { class: 'clock', for: 'time-slider', 'aria-live': 'off' });
  const slider = h('input', { type: 'range', id: 'time-slider', min: 0, max: 1439, step: 1, 'aria-label': 'Time of day, New York time' });
  const celInfo = h('p', { class: 'muted small', id: 'cel-info' });
  const presetRow = h('div', { class: 'chips', role: 'group', 'aria-label': 'Time of day presets' });
  const playBtn = h('button', { type: 'button', class: 'btn icon-btn', id: 'play-btn', 'aria-label': 'Play the day', title: 'Play / pause the day (Space)' }, svgIcon(ICONS.play));
  const speedSel = h('select', { id: 'speed-sel', 'aria-label': 'Time-lapse speed' },
    ...SPEEDS.map((s) => h('option', { value: s.v, text: s.l })));
  const weatherRow = h('div', { class: 'chips', role: 'group', 'aria-label': 'Weather' });
  const seasonSel = h('select', { id: 'season-sel', 'aria-label': 'Season' },
    ...SEASONS.map((s) => h('option', { value: s.id, text: s.label })));
  const seasonNote = h('span', { class: 'muted small', id: 'season-note' });

  const presetBtns = new Map<string, HTMLButtonElement>();
  for (const p of TIME_PRESETS) {
    const b = h('button', { type: 'button', class: 'chip', text: p.label, onClick: () => {
      const s = store.state;
      const t = dayPresets(s.year, s.month, s.day)[p.id];
      app.snapExposure();
      store.set({ minutes: t });
    } });
    presetBtns.set(p.id, b);
    presetRow.append(b);
  }
  const weatherBtns = new Map<WeatherKind, HTMLButtonElement>();
  for (const k of WEATHER_KINDS) {
    const b = h('button', { type: 'button', class: 'chip', text: WEATHER_LABEL[k], 'aria-pressed': 'false', onClick: () => store.set({ weather: k }) });
    weatherBtns.set(k, b);
    weatherRow.append(b);
  }

  dateInput.addEventListener('change', () => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateInput.value);
    if (!m) return;
    const year = Math.max(1792, Number(m[1]));
    const month = Number(m[2]);
    store.set({ year, month, day: Math.min(Number(m[3]), daysInMonth(year, month)) });
  });
  slider.addEventListener('input', () => store.set({ minutes: Number(slider.value), playing: false }));
  playBtn.addEventListener('click', () => store.set({ playing: !store.state.playing }));
  speedSel.addEventListener('change', () => store.set({ playSpeed: Number(speedSel.value) }));
  seasonSel.addEventListener('change', () => store.set({ season: seasonSel.value as SeasonMode }));

  panel.body.append(
    h('div', { class: 'field' }, h('label', { for: 'date-input', text: 'Date' }), dateInput),
    h('div', { class: 'field' }, h('div', { class: 'row-between' }, h('label', { for: 'time-slider', text: 'Time (New York)' }), clockLabel), slider),
    celInfo,
    presetRow,
    h('div', { class: 'row gap' }, playBtn, h('label', { class: 'sr-only', for: 'speed-sel', text: 'Speed' }), speedSel),
    h('h3', { class: 'sub-head', text: 'Weather' }), weatherRow,
    h('div', { class: 'field' }, h('label', { for: 'season-sel', text: 'Season' }), seasonSel, seasonNote)
  );

  const refresh = (): void => {
    const s = store.state;
    const iso = `${String(s.year).padStart(4, '0')}-${pad2(s.month)}-${pad2(s.day)}`;
    if (dateInput.value !== iso && document.activeElement !== dateInput) dateInput.value = iso;
    if (document.activeElement !== slider) slider.value = String(Math.round(s.minutes) % 1440);
    clockLabel.textContent = formatClock12(s.minutes);
    playBtn.replaceChildren(svgIcon(s.playing ? ICONS.pause : ICONS.play));
    playBtn.setAttribute('aria-label', s.playing ? 'Pause the day' : 'Play the day');
    playBtn.classList.toggle('active', s.playing);
    speedSel.value = String(s.playSpeed);
    seasonSel.value = s.season;
    seasonNote.textContent = s.season === 'auto' ? `Currently ${seasonOf(s.month, s.day)}` : '';
    for (const [k, b] of weatherBtns) {
      b.setAttribute('aria-pressed', String(s.weather === k));
      b.classList.toggle('active', s.weather === k);
    }
    const presets = dayPresets(s.year, s.month, s.day);
    for (const p of TIME_PRESETS) {
      const t = presets[p.id];
      const close = Math.abs(((s.minutes - t + 720 + 1440) % 1440) - 720) < 9;
      presetBtns.get(p.id)?.classList.toggle('active', close);
    }
  };
  const info = (): void => {
    const c = app.celestial;
    const alt = MathUtils.radToDeg(c.sunAlt);
    const moonAlt = MathUtils.radToDeg(c.moonAlt);
    celInfo.textContent =
      `Sun ${alt >= 0 ? `${alt.toFixed(0)}° up` : `${Math.abs(alt).toFixed(0)}° below horizon`} · ` +
      `${moonPhaseName(c.moonPhase)} (${Math.round(c.moonFraction * 100)}%)${moonAlt > 0 ? ', up' : ''}`;
  };
  store.on(refresh);
  refresh();
  window.setInterval(info, 500);
  info();
  return panel;
}
