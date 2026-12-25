import type { App } from '../core/app';
import { h } from './dom';
import { buildTimePanel } from './timePanel';
import { buildTopBar } from './topBar';

/** Assemble the HUD (panels are added here as features land). */
export function buildHud(root: HTMLElement, app: App): void {
  const left = h('div', { class: 'dock dock-left' }, buildTimePanel(app).el);
  root.append(buildTopBar(app), left);
  window.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      app.store.set({ playing: !app.store.state.playing });
    } else if (e.key === 'h' || e.key === 'H') {
      root.classList.toggle('hidden-ui');
    }
  });
}
