/**
 * Resolver for the Custom UI (goal G-3.1a). The browser calls these by name through
 * `invoke('getCases')` from `@forge/bridge`. Resolvers must answer within 25 seconds,
 * so they only read data and never scan (SPEC 2.7).
 *
 * Today the answers come from the preview fixture; G-3.1b swaps in Forge Storage.
 */
import Resolver from '@forge/resolver';
import { previewCase, previewCases } from './preview';

const resolver = new Resolver();

/** The case list. */
resolver.define('getCases', () => previewCases());

/** One case with its clocks, ladder and evidence. Payload: `{ id: string }`. */
resolver.define('getCase', ({ payload }) => {
  const id = typeof payload?.id === 'string' ? payload.id : '';
  return previewCase(id);
});

// Forge calls this exported name (see `handler: resolvers/index.handler` in manifest.yml).
export const handler = resolver.getDefinitions();
