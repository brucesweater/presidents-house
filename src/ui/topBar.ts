/** Top bar: title, saved viewpoints (keys 1–8). */
import type { App } from '../core/app';
import { VIEWPOINTS } from '../core/viewpoints';
import { h } from './dom';

export function buildTopBar(app: App): HTMLElement {
  const { store } = app;
  const btns = VIEWPOINTS.map((v) => h('button', {
    type: 'button', class: 'vp-btn', 'data-id': v.id, title: `${v.label} (${v.key})`, 'aria-label': `Viewpoint ${v.key}: ${v.label}`,
    onClick: () => {
      if (store.state.view === v.id) app.rig.flyToViewpoint(v);
      else store.set({ view: v.id });
    }
  }, h('kbd', { text: String(v.key) }), h('span', { class: 'vp-label', text: v.label })));

  const bar = h('header', { class: 'topbar glass', role: 'toolbar', 'aria-label': 'Viewpoints' },
    h('div', { class: 'brand' }, h('span', { class: 'brand-name', text: 'The President’s House' }), h('span', { class: 'brand-sub', text: 'Unofficial educational visualization' })),
    h('nav', { class: 'vp-row', 'aria-label': 'Saved viewpoints' }, ...btns));

  const refresh = (): void => {
    const v = store.state.view;
    for (const b of btns) b.classList.toggle('active', b.getAttribute('data-id') === v);
  };
  store.onKeys(['view'], refresh);
  refresh();
  return bar;
}
