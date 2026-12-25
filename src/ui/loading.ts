import type { LoadReporter } from '../core/app';
import { randomFact, type Fact } from '../content/facts';

/** Loading screen with a progress bar and rotating historical facts. */
export class LoadingScreen implements LoadReporter {
  private readonly root = document.getElementById('loading');
  private readonly bar = document.getElementById('load-bar');
  private readonly step = document.getElementById('load-step');
  private readonly fact = document.getElementById('load-fact');
  private current: Fact | undefined;
  private timer = 0;

  constructor() {
    this.rotate();
    this.timer = window.setInterval(() => this.rotate(), 5200);
  }

  private rotate(): void {
    if (!this.fact) return;
    this.current = randomFact(this.current);
    this.fact.style.opacity = '0';
    window.setTimeout(() => {
      if (this.fact && this.current) {
        this.fact.textContent = this.current.text;
        this.fact.style.opacity = '1';
      }
    }, 350);
  }

  progress(p: number, label: string): void {
    if (this.bar) this.bar.style.width = `${Math.round(p * 100)}%`;
    if (this.step) this.step.textContent = label;
  }

  finish(): void {
    window.clearInterval(this.timer);
    this.root?.classList.add('done');
    window.setTimeout(() => this.root?.remove(), 1000);
  }
}
