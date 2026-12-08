// Cloudflare Turnstile, explicit rendering (SPEC §5.6). Verified server-side in every Edge Function.
import { TURNSTILE_SITE_KEY } from '../config';
import { toletTiming } from './timing-overlay'; // TODO(perf): remove after the slow-upload investigation

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
  getResponse(id: string): string | undefined;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/** Cloudflare's documented always-pass test key. Used ONLY in `npm run dev` when no key is set. */
const DEV_TEST_KEY = '1x00000000000000000000AA';

export const turnstileKey = (): string =>
  TURNSTILE_SITE_KEY || (import.meta.env.DEV ? DEV_TEST_KEY : '');

let loader: Promise<TurnstileApi> | null = null;

function load(): Promise<TurnstileApi> {
  if (!loader) {
    const t0 = performance.now(); // TODO(perf): remove after the slow-upload investigation
    toletTiming('[tolet-timing] turnstile script: load start');
    loader = new Promise((resolve, reject) => {
      if (window.turnstile) {
        toletTiming('[tolet-timing] turnstile script: already present, 0ms');
        return resolve(window.turnstile);
      }
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = () => {
        toletTiming(`[tolet-timing] turnstile script: loaded in ${Math.round(performance.now() - t0)}ms`);
        if (window.turnstile) resolve(window.turnstile);
        else reject(new Error('Turnstile missing'));
      };
      s.onerror = () => {
        loader = null;
        reject(new Error('Could not load the spam check. Check your connection.'));
      };
      document.head.appendChild(s);
    });
  }
  return loader;
}

export class TurnstileWidget {
  private id: string | null = null;
  private api: TurnstileApi | null = null;

  constructor(private readonly el: HTMLElement) {}

  async mount(): Promise<void> {
    const t0 = performance.now(); // TODO(perf): remove after the slow-upload investigation
    toletTiming(`[tolet-timing] turnstile.mount() start (hadWidget=${!!this.id})`);
    const key = turnstileKey();
    if (!key) throw new Error('Spam check is not configured.');
    this.api = await load();
    if (this.id) {
      this.api.reset(this.id);
      toletTiming(`[tolet-timing] turnstile.mount(): reset existing widget in ${Math.round(performance.now() - t0)}ms (any solved token was just discarded)`);
      return;
    }
    this.id = this.api.render(this.el, {
      sitekey: key,
      theme: 'light',
      size: 'flexible',
      action: 'submit', // the server refuses tokens for any other action (_shared/turnstile.ts)
    });
    toletTiming(`[tolet-timing] turnstile.mount(): rendered new widget in ${Math.round(performance.now() - t0)}ms`);
  }

  token(): string {
    return (this.id && this.api?.getResponse(this.id)) || '';
  }

  /** The check usually finishes on its own within a few seconds; wait for it instead of
   *  failing a fast tap on Submit. Resolves '' if it still isn't done after `ms`. */
  async waitForToken(ms = 8000): Promise<string> {
    const t0 = performance.now(); // TODO(perf): remove after the slow-upload investigation
    const end = Date.now() + ms;
    for (let t = this.token(); ; t = this.token()) {
      if (t || Date.now() >= end) {
        toletTiming(
          `[tolet-timing] turnstile.waitForToken(): ${t ? 'got token' : 'TIMED OUT'} after ${Math.round(performance.now() - t0)}ms`,
        );
        return t;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  reset(): void {
    if (this.id) this.api?.reset(this.id);
  }
}
