import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import createClient from 'openapi-fetch';
import { createApiClient, hasErrorCode, isApiError, type paths } from './index';
import { authMiddleware } from './middleware';

const baseUrl = 'https://focus.example/api/v1';
const success = () => Response.json({ status: 'ok' });
const denial = (code = 'UNAUTHENTICATED', status = 401) =>
  Response.json({ error: { code, message: 'Request denied.', requestId: 'req-1' } }, { status });

function fixture(send: (request: Request) => Promise<Response>) {
  let token: string | null = 'old';
  const session = {
    getAccessToken: () => token,
    refresh: vi.fn(async () => {
      token = 'new';
      return token;
    }),
    onAuthFailure: vi.fn(),
  };
  const api = createApiClient({ baseUrl, ...session, fetch: send });
  return {
    api,
    session,
    setToken: (value: string | null) => {
      token = value;
    },
  };
}

describe('contract-backed SDK', () => {
  it('rotates expired credentials but never clones or replays a screen observation', async () => {
    type Screen = {
      post: {
        requestBody: { content: { 'multipart/form-data': FormData } };
        responses: { 401: never };
      };
    };
    const { session } = fixture(async () => success());
    const sent = vi.fn(async (request: Request) => {
      expect(request.headers.get('authorization')).toBe('Bearer old');
      await request.arrayBuffer();
      return denial();
    });
    const api = createClient<Record<'/screen-checks', Screen>>({
      baseUrl,
      redirect: 'error',
      fetch: sent,
    });
    api.use(authMiddleware(new URL(baseUrl), session));
    const clone = vi.spyOn(Request.prototype, 'clone');
    try {
      const body = new FormData();
      body.append('image', new Blob(['synthetic'], { type: 'image/jpeg' }));
      const { response } = await api.POST('/screen-checks', {
        body,
        bodySerializer: (value) => value,
        cache: 'no-store',
      });
      expect(response.status).toBe(401);
      expect(sent).toHaveBeenCalledTimes(1);
      expect(session.refresh).toHaveBeenCalledTimes(1);
      expect(clone).not.toHaveBeenCalled();
    } finally {
      clone.mockRestore();
    }
  });
  it('calls a typed operation under the configured versioned base and attaches the bearer', async () => {
    const { api } = fixture(async (request) => {
      expect(request.url).toBe(baseUrl + '/health');
      expect(request.headers.get('authorization')).toBe('Bearer old');
      expect(request.redirect).toBe('error');
      return success();
    });
    const { data } = await api.GET('/health');
    expectTypeOf(data).toEqualTypeOf<
      paths['/api/v1/health']['get']['responses'][200]['content']['application/json'] | undefined
    >();
    expect(data).toEqual({ status: 'ok' });
  });

  it('never sends credentials to a per-request external base or through redirects', async () => {
    const send = vi.fn(async () => success());
    const { api } = fixture(send);
    await expect(
      api.GET('/health', { baseUrl: 'https://foreign.example/api/v1' }),
    ).rejects.toThrow();
    await expect(api.GET('/health', { redirect: 'follow' })).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });

  it('can construct a web client during SSR and resolve its same-origin base in a browser', async () => {
    const send = vi.fn(async (r: Request) => {
      expect(r.url).toBe(baseUrl + '/health');
      return success();
    });
    const { session } = fixture(send);
    const options = { ...session, baseUrl: '/api/v1', fetch: send };
    expect(() => createApiClient(options)).not.toThrow();
    vi.stubGlobal('location', { origin: new URL(baseUrl).origin });
    try {
      expect((await createApiClient(options).GET('/health')).response.status).toBe(200);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shares one refresh across concurrent requests, including a late stale 401', async () => {
    let originals = 0;
    let replays = 0;
    let releaseLate!: () => void;
    const late = new Promise<void>((resolve) => {
      releaseLate = resolve;
    });
    const { api, session } = fixture(async (request) => {
      if (request.headers.get('authorization') === 'Bearer old') {
        if (++originals === 3) await late;
        return denial();
      }
      replays++;
      return success();
    });
    const results = [api.GET('/health'), api.GET('/health'), api.GET('/health')];
    await vi.waitFor(() => expect(replays).toBe(2));
    releaseLate();
    expect((await Promise.all(results)).map((r) => r.response.status)).toEqual([200, 200, 200]);
    expect(session.refresh).toHaveBeenCalledTimes(1);
    expect(session.onAuthFailure).not.toHaveBeenCalled();
  });

  it('returns the original envelope and signals once when the shared refresh fails', async () => {
    const { api, session } = fixture(async () => denial());
    session.refresh.mockRejectedValue(new Error('rotation failed'));
    const results = await Promise.all([api.GET('/health'), api.GET('/health')]);
    expect(results.every((result) => hasErrorCode(result.error, 'UNAUTHENTICATED'))).toBe(true);
    expect(session.refresh).toHaveBeenCalledTimes(1);
    expect(session.onAuthFailure).toHaveBeenCalledTimes(1);
  });

  it('never loops when the retry is also unauthorized', async () => {
    const send = vi.fn(async () => denial());
    const { api, session } = fixture(send);
    expect((await api.GET('/health')).response.status).toBe(401);
    expect(send).toHaveBeenCalledTimes(2);
    expect(session.refresh).toHaveBeenCalledTimes(1);
    expect(session.onAuthFailure).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['AUTH_INVALID_CREDENTIALS', 401],
    ['AUTH_REFRESH_REUSED', 401],
    ['FORBIDDEN', 403],
  ] as const)('leaves %s responses untouched', async (code, status) => {
    const { api, session } = fixture(async () => denial(code, status));
    const result = await api.GET('/health');
    expect(isApiError(result.error)).toBe(true);
    expect(hasErrorCode(result.error, code)).toBe(true);
    expect(session.refresh).not.toHaveBeenCalled();
  });

  it('does not replay a stale request after an external login change', async () => {
    const { api, session, setToken } = fixture(async () => {
      setToken('different-session');
      return denial();
    });
    expect((await api.GET('/health')).response.status).toBe(401);
    expect(session.refresh).not.toHaveBeenCalled();
  });

  it.each(['rejected', 'rotated'])(
    'does not disturb a new login during an old %s refresh',
    async (result) => {
      const send = vi.fn(async () => denial());
      const { api, session, setToken } = fixture(send);
      session.refresh.mockImplementationOnce(async () => {
        setToken('new-login');
        if (result === 'rejected') throw new Error('old session no longer valid');
        return 'old-login-rotated';
      });
      expect((await api.GET('/health')).response.status).toBe(401);
      expect(send).toHaveBeenCalledTimes(1);
      expect(session.onAuthFailure).not.toHaveBeenCalled();
    },
  );

  it('can replay a consumed request body and never recursively refreshes its own rotation', async () => {
    // Test-only operations exercise the transport without adding M1 routes to the generated contract.
    type Post = {
      post: { requestBody: { content: { 'text/plain': string } }; responses: { 200: never } };
    };
    const bodies: string[] = [];
    const { session } = fixture(async () => success());
    const api = createClient<Record<'/echo' | '/auth/refresh', Post>>({
      baseUrl,
      redirect: 'error',
      fetch: async (request) => {
        bodies.push(await request.text());
        return bodies.length === 2 ? success() : denial();
      },
    });
    api.use(authMiddleware(new URL(baseUrl), session));
    const opts = { body: 'body with spaces', bodySerializer: (body: string) => body };
    expect((await api.POST('/echo', opts)).response.status).toBe(200);
    expect((await api.POST('/auth/refresh', opts)).response.status).toBe(401);
    expect(bodies).toEqual([opts.body, opts.body, opts.body]);
    expect(session.refresh).toHaveBeenCalledTimes(1);
  });
});
