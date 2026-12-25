import '@fontsource-variable/inter';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import './ui/style.css';
import { App } from './core/app';
import { hasWebGL2 } from './core/renderer';
import { createDefaultState, type AppState } from './core/state';
import { Store } from './core/store';
import { installDebugApi } from './core/debug';
import { LoadingScreen } from './ui/loading';
import { buildHud } from './ui/hud';

async function boot(): Promise<void> {
  const loadingEl = document.getElementById('loading');
  if (!hasWebGL2()) {
    loadingEl?.remove();
    document.getElementById('fallback')?.classList.add('show');
    return;
  }
  const canvas = document.getElementById('gl') as HTMLCanvasElement;
  const host = document.getElementById('app') as HTMLElement;
  const hud = document.getElementById('hud') as HTMLElement;
  const store = new Store<AppState>(createDefaultState());
  const loading = new LoadingScreen();
  const app = new App(canvas, host, store);
  await app.init(loading);
  buildHud(hud, app);
  installDebugApi(app);
  app.start();
  window.setTimeout(() => loading.finish(), 350);
}

boot().catch((e: unknown) => {
  console.error(e);
  const step = document.getElementById('load-step');
  if (step) step.textContent = `Something went wrong: ${e instanceof Error ? e.message : String(e)}`;
});
