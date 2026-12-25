import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from './index';
import type { Env } from './types';

// Transport-level tests read dynamically-shaped JSON; one loosely-typed reader
// keeps the assertions terse without annotating `any` at every call site.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const readBody = (res: Response): Promise<any> => res.json();

const GRID_PM25 = {
  variable: 'pm2_5',
  resolution: 1.0,
  timestamp: 1784829600000,
  nLat: 2,
  nLon: 2,
  latMin: -90,
  lonMin: -180,
  dLat: 1,
  dLon: 1,
  points: [
    { lat: -90, lon: -180, value: 0.74 },
    { lat: 37, lon: 127, value: 35.2 },
    { lat: 14, lon: 100, value: 11.6 },
  ],
  source: 'NOAA GEFS-Aerosols',
};
const PREDICTIONS = {
  generated_at: '2026-07-22T04:57:44Z',
  model_version: 'v2.0',
  model_available: true,
  count: 1,
  predictions: [
    {
      name: 'Seoul',
      lat: 37.5665,
      lon: 126.978,
      timestamp: '2026-07-22T04:00:00Z',
      predicted_p10: 19.12,
      predicted_p50: 39.28,
      predicted_p90: 41.3,
      uncertainty: 22.17,
      observed_pm25: 38,
      model_version: 'v2.0',
      source: 'ML',
      confidence_grade: 'B',
    },
  ],
};

const SNAPSHOTS: Record<string, unknown> = {
  '/aq-data/current-pm25-grid.json': GRID_PM25,
  '/aq-data/predictions/grid_latest.json': PREDICTIONS,
};

function stubFetch() {
  vi.stubGlobal('fetch', (input: string | URL | Request) => {
    const path = new URL(String(input)).pathname;
    if (path in SNAPSHOTS) {
      return Promise.resolve(new Response(JSON.stringify(SNAPSHOTS[path]), { status: 200 }));
    }
    return Promise.resolve(new Response('nf', { status: 404 }));
  });
}

const env: Env = {
  DATA_ORIGIN: 'https://airlens.cloud',
  RATE_LIMIT_MAX: '1000',
  RATE_LIMIT_WINDOW_SECONDS: '60',
  ALLOWED_ORIGINS: '*',
};

function rpc(body: unknown) {
  return worker.fetch(
    new Request('https://api.airlens.cloud/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    env,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('MCP', () => {
  it('initialize → protocol + serverInfo', async () => {
    const res = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    expect(res.status).toBe(200);
    const body = await readBody(res);
    expect(body.result.serverInfo.name).toBe('airlens-public-api');
    expect(body.result.capabilities.tools).toBeDefined();
  });

  it('notification (no id) → 202 empty', async () => {
    const res = await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' });
    expect(res.status).toBe(202);
  });

  it('tools/list → the 4 listed tools', async () => {
    const res = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const body = await readBody(res);
    const names = body.result.tools.map((t: { name: string }) => t.name);
    expect(names).toEqual([
      'get_city_predictions',
      'get_pollutant_at',
      'get_stations',
      'get_catalog',
    ]);
  });

  it('tools/list → the prediction list is described as rows per station', async () => {
    const body = await readBody(await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }));
    const tool = body.result.tools.find((t: { name: string }) => t.name === 'get_city_predictions');
    expect(tool.description).not.toMatch(/city-level|covered cities|all cities/i);
    expect(tool.description).toMatch(/one row per monitoring station/i);
    expect(tool.description).toMatch(/station ID/);
    expect(tool.description).toMatch(/`lat`\/`lon`/);
  });

  it('tools/call get_city_prediction → unlisted, but a caller still gets the same not-found answer', async () => {
    stubFetch();
    const res = await rpc({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'get_city_prediction', arguments: { name: 'Atlantis' } },
    });
    const body = await readBody(res);
    expect(body.result).toEqual({
      content: [{ type: 'text', text: "no prediction for city 'Atlantis'" }],
      isError: true,
    });
  });

  it('tools/call get_city_prediction → text content with coverage', async () => {
    stubFetch();
    const res = await rpc({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'get_city_prediction', arguments: { name: 'Seoul' } },
    });
    const body = await readBody(res);
    expect(body.result.isError).toBeUndefined();
    const payload = JSON.parse(body.result.content[0].text);
    expect(payload.city.name).toBe('Seoul');
    // A real, sourced number now (2026-09-03 forward-check) — see
    // catalog-attribution.contract.test.ts for the full sourcing assertion.
    expect(payload.coverage.empirical_picp_pct).toBe(77.1);
  });

  it('tools/call get_pollutant_at → nearest cell + model provenance', async () => {
    stubFetch();
    const res = await rpc({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'get_pollutant_at', arguments: { lat: 37.5, lon: 127 } },
    });
    const body = await readBody(res);
    const payload = JSON.parse(body.result.content[0].text);
    expect(payload.provenance).toBe('model-forecast');
    expect(payload.nearest_cell).toEqual({ lat: 37, lon: 127, value: 35.2 });
  });

  it('tools/call unknown tool → isError in-band', async () => {
    stubFetch();
    const res = await rpc({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'drop_tables', arguments: {} },
    });
    const body = await readBody(res);
    expect(body.result.isError).toBe(true);
  });

  it('unknown method with id → JSON-RPC -32601', async () => {
    const res = await rpc({ jsonrpc: '2.0', id: 6, method: 'resources/list' });
    const body = await readBody(res);
    expect(body.error.code).toBe(-32601);
  });

  it('GET /mcp → 405 (no SSE push)', async () => {
    const res = await worker.fetch(new Request('https://api.airlens.cloud/mcp'), env);
    expect(res.status).toBe(405);
  });

  it('id: 0 is a real request id, not treated as a notification', async () => {
    const res = await rpc({ jsonrpc: '2.0', id: 0, method: 'ping' });
    expect(res.status).toBe(200);
    const body = await readBody(res);
    expect(body.id).toBe(0);
    expect(body.result).toEqual({});
  });

  it('batch with a null element → whole batch survives (no 500)', async () => {
    const res = await rpc([{ jsonrpc: '2.0', id: 1, method: 'ping' }, null]);
    expect(res.status).toBe(200);
    const body = await readBody(res);
    expect(Array.isArray(body)).toBe(true);
    // valid ping answered + the null element becomes an Invalid Request error
    expect(body.find((m: { id?: number }) => m.id === 1).result).toEqual({});
    expect(body.some((m: { error?: { code?: number } }) => m.error?.code === -32600)).toBe(true);
  });

  it('top-level null body → -32600, not a 500', async () => {
    const res = await rpc(null);
    expect(res.status).toBe(200);
    const body = await readBody(res);
    expect(body.error.code).toBe(-32600);
  });

  it('batch over the cap → 413', async () => {
    const big = Array.from({ length: 21 }, (_, i) => ({ jsonrpc: '2.0', id: i, method: 'ping' }));
    const res = await rpc(big);
    expect(res.status).toBe(413);
  });

  it('malformed JSON body → -32700 parse error, 400', async () => {
    const res = await worker.fetch(
      new Request('https://api.airlens.cloud/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{ not json',
      }),
      env,
    );
    expect(res.status).toBe(400);
    const body = await readBody(res);
    expect(body.error.code).toBe(-32700);
  });
});

// ── One read per snapshot file inside one /mcp request ───────────────────────

const GRID_FILES = ['pm25', 'pm10', 'o3', 'no2', 'co'];
const STATION_FILE = {
  meta: { source: 'partial', generated_at: '2026-07-22T00:00:00Z' },
  stations: [{ station_id: 'KR-SEOUL-001', lat: 37.5665, lon: 126.978 }],
};

/** All seven files, each grid with its own value so a mixed-up answer shows.
 *  Returns the list of file paths read, one entry per read. */
function stubAllFiles(): string[] {
  const files: Record<string, unknown> = {
    '/aq-data/predictions/grid_latest.json': PREDICTIONS,
    '/aq-data/data_quality.json': STATION_FILE,
  };
  GRID_FILES.forEach((v, i) => {
    files[`/aq-data/current-${v}-grid.json`] = {
      ...GRID_PM25,
      points: [{ lat: 37, lon: 127, value: i + 1 }],
    };
  });
  const reads: string[] = [];
  vi.stubGlobal('fetch', (input: string | URL | Request) => {
    const path = new URL(String(input)).pathname;
    reads.push(path);
    return Promise.resolve(new Response(JSON.stringify(files[path]), { status: 200 }));
  });
  return reads;
}

function call(id: number, name: string, args: Record<string, unknown> = {}) {
  return { jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } };
}

const pollutant = (id: number, variable: string) =>
  call(id, 'get_pollutant_at', { lat: 37, lon: 127, variable });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const payloadOf = (reply: any) => JSON.parse(reply.result.content[0].text);

describe('MCP snapshot reads', () => {
  it('a batch of 20 calls on one file reads it once; the next request reads again', async () => {
    const reads = stubAllFiles();
    const batch = Array.from({ length: 20 }, (_, i) => pollutant(i, 'pm25'));

    const body = await readBody(await rpc(batch));
    expect(reads).toHaveLength(1);
    expect(body.map((r: { id: number }) => r.id)).toEqual(batch.map((c) => c.id));
    for (const reply of body) expect(payloadOf(reply).nearest_cell.value).toBe(1);

    await rpc(batch);
    expect(reads).toHaveLength(2);
  });

  it('a batch over all seven files reads each once and keeps every answer its own', async () => {
    const reads = stubAllFiles();
    const one = [
      ...GRID_FILES.map((v, i) => pollutant(i, v)),
      call(5, 'get_city_predictions'),
      call(6, 'get_city_prediction', { name: 'Seoul' }),
      call(7, 'get_stations'),
    ];
    const batch = [...one, ...one.map((c) => ({ ...c, id: c.id + 10 }))];

    const body = await readBody(await rpc(batch));
    expect(reads).toHaveLength(7);
    expect(new Set(reads).size).toBe(7);
    for (const offset of [0, one.length]) {
      GRID_FILES.forEach((v, i) => {
        expect(payloadOf(body[offset + i]).variable).toBe(v);
        expect(payloadOf(body[offset + i]).nearest_cell.value).toBe(i + 1);
      });
      expect(payloadOf(body[offset + 5]).cities[0].name).toBe('Seoul');
      expect(payloadOf(body[offset + 6]).city.name).toBe('Seoul');
      expect(payloadOf(body[offset + 7]).stations[0].station_id).toBe('KR-SEOUL-001');
    }
  });

  it('a failed read errors every call that needed the file, and only that request', async () => {
    let reads = 0;
    vi.stubGlobal('fetch', () => {
      reads += 1;
      return Promise.resolve(
        reads === 1
          ? new Response('down', { status: 500 })
          : new Response(JSON.stringify(GRID_PM25), { status: 200 }),
      );
    });
    const batch = [pollutant(1, 'pm25'), pollutant(2, 'pm25'), pollutant(3, 'pm25')];

    const failed = await rpc(batch);
    expect(failed.status).toBe(200);
    for (const reply of await readBody(failed)) expect(reply.result.isError).toBe(true);
    expect(reads).toBe(1);

    for (const reply of await readBody(await rpc(batch))) {
      expect(reply.result.isError).toBeUndefined();
    }
    expect(reads).toBe(2);
  });

  it('/v1 routes read on every request', async () => {
    const reads = stubAllFiles();
    const get = () =>
      worker.fetch(new Request('https://api.airlens.cloud/v1/grid/latest?variable=pm25'), env);
    await get();
    await get();
    expect(reads).toHaveLength(2);
  });
});

// ── Request body limit ───────────────────────────────────────────────────────

const LIMIT = 65_536;
const bytes = (text: string) => new TextEncoder().encode(text);

/** A ping padded to exactly `size` bytes of JSON. */
function pingOfSize(size: number): string {
  const make = (pad: string) =>
    JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { pad } });
  return make('a'.repeat(size - make('').length));
}

/** A body stream that reports how much was pulled from it and whether it was cancelled. */
function countedBody(chunks: Iterable<Uint8Array>) {
  const source = chunks[Symbol.iterator]();
  const seen = { pulls: 0, bytes: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        const next = source.next();
        if (next.done) return controller.close();
        seen.pulls += 1;
        seen.bytes += next.value.byteLength;
        controller.enqueue(next.value);
      },
      cancel() {
        seen.cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  return { stream, seen };
}

function post(body: BodyInit, headers: Record<string, string> = {}) {
  return worker.fetch(
    new Request('https://api.airlens.cloud/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body,
      // Node requires this for a stream body.
      duplex: 'half',
    } as RequestInit),
    env,
  );
}

function* kilobytes(count: number) {
  for (let i = 0; i < count; i += 1) yield new Uint8Array(1024).fill(32);
}

async function expectTooLarge(res: Response) {
  expect(res.status).toBe(413);
  expect(await readBody(res)).toEqual({
    jsonrpc: '2.0',
    id: null,
    error: { code: -32600, message: `request body too large (max ${LIMIT} bytes)` },
  });
}

describe('MCP body limit', () => {
  it('a large Content-Length is refused without reading the body', async () => {
    const { stream, seen } = countedBody(kilobytes(100));
    await expectTooLarge(await post(stream, { 'Content-Length': String(LIMIT + 1) }));
    expect(seen.pulls).toBe(0);
  });

  it.each([
    ['without a length', {}],
    ['larger than it says', { 'Content-Length': '10' }],
  ])('a large body %s stops being read at the limit', async (_label, headers) => {
    const { stream, seen } = countedBody(kilobytes(10_000));
    await expectTooLarge(await post(stream, headers as Record<string, string>));
    expect(seen.bytes).toBeLessThanOrEqual(LIMIT + 2048);
    expect(seen.cancelled).toBe(true);
  });

  it('accepts a body of exactly 65,536 bytes and refuses one byte more', async () => {
    const exact = pingOfSize(LIMIT);
    expect(bytes(exact)).toHaveLength(LIMIT);
    expect((await post(exact, { 'Content-Length': String(LIMIT) })).status).toBe(200);
    expect((await post(countedBody([bytes(exact)]).stream)).status).toBe(200);
    await expectTooLarge(await post(pingOfSize(LIMIT + 1)));
  });

  it('accepts a full batch of 20 tool calls', async () => {
    stubAllFiles();
    const res = await rpc(Array.from({ length: 20 }, (_, i) => pollutant(i, GRID_FILES[i % 5])));
    expect(res.status).toBe(200);
    expect(await readBody(res)).toHaveLength(20);
  });

  it('keeps multi-byte characters that are split between chunks', async () => {
    const raw = bytes(JSON.stringify({ jsonrpc: '2.0', id: '서울-미세먼지', method: 'ping' }));
    const oneByOne = Array.from(raw, (b) => Uint8Array.of(b));
    const res = await post(countedBody(oneByOne).stream);
    expect((await readBody(res)).id).toBe('서울-미세먼지');
  });

  it('an empty body is still a parse error', async () => {
    const res = await post('');
    expect(res.status).toBe(400);
    expect((await readBody(res)).error.code).toBe(-32700);
  });
});
