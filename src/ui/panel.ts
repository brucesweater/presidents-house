import { h, svgIcon, ICONS } from './dom';

export interface Panel {
  el: HTMLElement;
  body: HTMLElement;
  setCollapsed(c: boolean): void;
  setTitle(t: string): void;
}

const KEY = 'wh.panel.';

function loadCollapsed(id: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(KEY + id);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

/** A collapsible translucent glass panel. */
export function createPanel(id: string, title: string, cls: string, collapsed = false): Panel {
  let isCollapsed = loadCollapsed(id, collapsed);
  const titleEl = h('span', { class: 'panel-title', text: title });
  const btn = h('button', {
    class: 'panel-toggle', type: 'button', 'aria-expanded': String(!isCollapsed),
    'aria-controls': `${id}-body`, title: 'Collapse / expand'
  }, titleEl, svgIcon(ICONS.chevron, 16));
  const body = h('div', { class: 'panel-body', id: `${id}-body` });
  const el = h('section', { class: `panel glass ${cls}`, id, 'aria-label': title }, h('header', { class: 'panel-head' }, btn), body);

  const apply = (): void => {
    el.classList.toggle('collapsed', isCollapsed);
    btn.setAttribute('aria-expanded', String(!isCollapsed));
    body.hidden = isCollapsed;
  };
  btn.addEventListener('click', () => {
    isCollapsed = !isCollapsed;
    try { localStorage.setItem(KEY + id, isCollapsed ? '1' : '0'); } catch { /* storage unavailable */ }
    apply();
  });
  apply();
  return {
    el, body,
    setCollapsed(c) { isCollapsed = c; apply(); },
    setTitle(t) { titleEl.textContent = t; }
  };
}
