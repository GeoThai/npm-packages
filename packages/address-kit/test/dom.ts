import { GlobalRegistrator } from '@happy-dom/global-registrator';

/** Installs browser globals once, including when tests run from the repo root. */
export function registerTestDom(): void {
  if (typeof document === 'undefined') GlobalRegistrator.register();
}
