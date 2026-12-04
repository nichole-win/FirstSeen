/**
 * SPIKE ONLY. Web trigger URLs have no built-in authentication, so every spike
 * except `ping` requires the shared secret stored in the encrypted Forge
 * variable SPIKE_SECRET, sent as the `x-spike-secret` request header.
 */
import type { WebTriggerRequest } from '@forge/api';

/** Read a header without caring about its capitalisation. */
function header(request: WebTriggerRequest, name: string): string | undefined {
  const entry = Object.entries(request.headers ?? {}).find(([k]) => k.toLowerCase() === name);
  return entry?.[1]?.[0];
}

/** True only when a secret is configured AND the caller sent exactly that secret. */
export function isAuthorised(request: WebTriggerRequest, secret: string | undefined): boolean {
  // An unset secret must never mean "open to everyone".
  return Boolean(secret) && header(request, 'x-spike-secret') === secret;
}
