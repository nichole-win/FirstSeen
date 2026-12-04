/**
 * SPIKE ONLY: temporary web trigger entry point (CLAUDE.md rule 10).
 *
 * Forge calls `handler` when someone sends an HTTP request to the URL that
 * `forge webtrigger create` prints. Because the manifest sets
 * `response.type: dynamic`, the function must return an HTTP-style object
 * (statusCode, headers, body) and Forge turns it into the HTTP response.
 *
 * For now it only answers `{ ok: true }`, which proves deploy + install +
 * routing work (goal G-0.1a). Later spikes add their checks here. Because web
 * trigger URLs carry no authentication, any spike that returns real site data
 * must first check a shared secret.
 *
 * This file and the webtrigger module are deleted before submission (G-6.1).
 */

/** The shape Forge expects back from a dynamic web trigger. */
export interface WebTriggerResponse {
  statusCode: number;
  // Forge expects every header value as an array of strings.
  headers: Record<string, string[]>;
  body: string;
}

/** Build a JSON response in the format Forge web triggers expect. */
export function jsonResponse(statusCode: number, data: unknown): WebTriggerResponse {
  return {
    statusCode,
    headers: { 'Content-Type': ['application/json'] },
    body: JSON.stringify(data),
  };
}

/**
 * Web trigger handler. The request (method, path, query, body) is ignored
 * for now; later spikes will route on `request.queryParameters`.
 */
export async function handler(_request: unknown): Promise<WebTriggerResponse> {
  return jsonResponse(200, { ok: true });
}
