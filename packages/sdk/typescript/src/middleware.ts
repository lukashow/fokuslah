import type { Middleware } from 'openapi-fetch';
import { hasErrorCode } from './errors';

export interface SessionCallbacks {
  getAccessToken: () => string | null | Promise<string | null>;
  /** Return the token issued by this rotation (null on failure), publishing it only if the session is still current. */
  refresh: () => Promise<string | null>;
  onAuthFailure: () => void | Promise<void>;
}

interface Batch {
  token: string | null;
  refresh?: Promise<string | null>;
  failure?: Promise<void>;
}

async function needsRefresh(response: Response): Promise<boolean> {
  if (response.status !== 401) return false;
  try {
    return hasErrorCode(await response.clone().json(), 'UNAUTHENTICATED');
  } catch {
    return false; // Preserve non-API/malformed responses for the normal client error path.
  }
}

/** One client instance is one credential context; neither credentials nor bodies are persisted. */
export function authMiddleware(base: URL | undefined, session: SessionCallbacks): Middleware {
  let active: Batch | undefined;
  const pending = new WeakMap<Request, { batch: Batch; replay?: Request }>();
  const prefix = base && base.pathname.replace(/\/$/, '') + '/';

  const reportFailure = (batch: Batch) =>
    (batch.failure ??= Promise.resolve().then(() => session.onAuthFailure()));

  async function rotate(batch: Batch) {
    try {
      const token = await session.refresh();
      if (token) return token;
    } catch {
      // The caller sees the original unauthorized response, not credentials or a transport error.
    } finally {
      if (active === batch) active = undefined;
    }
    // A failed refresh from a previous account must not sign out the new account.
    const current = await session.getAccessToken();
    if (!current || current === batch.token) await reportFailure(batch);
    return null;
  }

  return {
    async onRequest({ request, schemaPath }) {
      const url = new URL(request.url);
      if (
        !base ||
        !prefix ||
        url.origin !== base.origin ||
        !url.pathname.startsWith(prefix) ||
        request.redirect !== 'error'
      ) {
        throw new TypeError(
          'SDK requests must stay on the configured API and must not follow redirects.',
        );
      }
      const token = await session.getAccessToken();
      if (token) request.headers.set('Authorization', 'Bearer ' + token);
      if (schemaPath === '/auth/refresh') return; // A rotation through this same client cannot recurse.
      if (!active || active.token !== token) active = { token };
      // PRV-02 / BR-SCR-04: never tee the JPEG stream or replay a sampled observation.
      // A 401 can rotate the token, but any later attempt needs a fresh eligibility check and frame.
      if (request.method === 'POST' && url.pathname === prefix + 'screen-checks') {
        pending.set(request, { batch: active });
        return;
      }
      // A network fetch consumes a POST body. Keep just one transient replay copy.
      pending.set(request, { batch: active, replay: request.body ? request.clone() : request });
    },
    async onResponse({ request, response, options }) {
      const state = pending.get(request);
      if (!state) return;
      pending.delete(request);
      const { batch, replay } = state;
      try {
        if (!(await needsRefresh(response))) return;
        request.signal.throwIfAborted();
        if (!batch.refresh) {
          const current = await session.getAccessToken();
          if (!batch.refresh && current !== batch.token) return;
        }
        const token = await (batch.refresh ??= rotate(batch));
        // Late 401s share their original rotation; requests from a signed-out session never
        // replay under a different login.
        if (!replay || !token || (await session.getAccessToken()) !== token) return;
        request.signal.throwIfAborted();
        replay.headers.set('Authorization', 'Bearer ' + token);
        const retried = await options.fetch(replay);
        if ((await needsRefresh(retried)) && (await session.getAccessToken()) === token) {
          await reportFailure(batch);
        }
        return retried;
      } finally {
        if (replay?.body && !replay.bodyUsed) void replay.body.cancel().catch(() => {});
      }
    },
    onError({ request }) {
      const replay = pending.get(request)?.replay;
      pending.delete(request);
      if (replay?.body && !replay.bodyUsed) void replay.body.cancel().catch(() => {});
    },
  };
}
