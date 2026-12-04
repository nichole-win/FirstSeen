// Smoke test: proves the TypeScript + vitest toolchain works and that the
// spike web trigger answers { ok: true } in the shape Forge expects.
import { describe, expect, it } from 'vitest';
import { handler } from '../../src/spikes/webtrigger';

describe('spike webtrigger', () => {
  it('returns 200 with a JSON { ok: true } body', async () => {
    const res = await handler({});
    expect(res.statusCode).toBe(200);
    expect(res.headers['Content-Type']).toEqual(['application/json']);
    expect(JSON.parse(res.body)).toEqual({ ok: true });
  });
});
