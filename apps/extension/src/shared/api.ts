import { createApiClient, isApiError } from '@fokuslah/sdk';

export interface Area {
  get(key: string): Promise<Record<string, unknown>>;
  set(values: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}
interface Identity {
  owner: string;
  refresh: string;
  locale: string;
}
const identityKey = 'fokuslah.auth.identity';
const accessKey = 'fokuslah.auth.access';
const headers = {
  'X-Client-Type': 'EXTENSION',
  'X-Fokuslah-Enforcement-Schema': '2',
};

/** One instance belongs to a single worker. Worker dispatch serializes login/logout/rotation. */
export function createExtensionApi(
  baseUrl: string,
  local: Area,
  session: Area,
  fetcher?: (request: Request) => Promise<Response>,
) {
  let identity: Identity | null = null;
  let access: string | null = null;
  let rotate: Promise<string | null> | undefined;
  const options = {
    baseUrl,
    headers,
    fetch: fetcher ?? ((request: Request) => fetch(request, { signal: AbortSignal.timeout(8000) })),
  };
  const publicApi = createApiClient({
    ...options,
    getAccessToken: () => null,
    refresh: async () => null,
    onAuthFailure: () => {},
  });
  async function clear() {
    identity = null;
    access = null;
    await Promise.all([local.remove(identityKey), session.remove(accessKey)]);
  }
  async function save(result: {
    accessToken: string;
    refreshToken?: string;
    user: { id: string; preferences: { locale: string } };
  }) {
    if (!result.refreshToken || (identity && identity.owner !== result.user.id)) {
      await clear();
      throw new Error('Unexpected token response');
    }
    identity = {
      owner: result.user.id,
      refresh: result.refreshToken,
      locale: result.user.preferences.locale,
    };
    access = result.accessToken;
    try {
      await local.set({ [identityKey]: identity });
      await session.set({ [accessKey]: { owner: identity.owner, token: access } });
    } catch (error) {
      await clear();
      throw error;
    }
    return access;
  }
  async function refresh(): Promise<string | null> {
    if (!identity) return null;
    const before = identity;
    const { data, error, response } = await publicApi.POST('/auth/refresh', {
      body: { refreshToken: before.refresh },
    });
    if (before !== identity) return null;
    if (
      response.status === 401 ||
      response.status === 403 ||
      (isApiError(error) &&
        ['AUTH_REFRESH_INVALID', 'AUTH_REFRESH_REUSED'].includes(error.error.code))
    )
      await clear();
    if (!data) throw error ?? new Error('No token response');
    return save(data);
  }
  const refreshOnce = () =>
    (rotate ??= refresh().finally(() => {
      rotate = undefined;
    }));
  const client = createApiClient({
    ...options,
    getAccessToken: () => access,
    refresh: refreshOnce,
    // Only a definitive rejection of the refresh token invalidates offline authority.
    onAuthFailure: () => {},
  });
  return {
    client,
    refresh: refreshOnce,
    clear,
    owner: () => identity?.owner ?? null,
    token: () => access,
    locale: () => identity?.locale ?? 'en',
    async load() {
      const raw = (await local.get(identityKey))[identityKey];
      const token = (await session.get(accessKey))[accessKey];
      if (
        raw &&
        typeof raw === 'object' &&
        'owner' in raw &&
        typeof raw.owner === 'string' &&
        'refresh' in raw &&
        typeof raw.refresh === 'string' &&
        'locale' in raw &&
        typeof raw.locale === 'string'
      ) {
        identity = { owner: raw.owner, refresh: raw.refresh, locale: raw.locale };
        if (
          token &&
          typeof token === 'object' &&
          'owner' in token &&
          token.owner === identity.owner &&
          'token' in token &&
          typeof token.token === 'string'
        )
          access = token.token;
      }
    },
    async login(email: string, password: string) {
      const { data, error } = await publicApi.POST('/auth/login', { body: { email, password } });
      if (!data) throw error ?? new Error('No login response');
      await save(data);
    },
    async logout() {
      try {
        await client.POST('/auth/logout');
      } finally {
        await clear();
      }
    },
  };
}
