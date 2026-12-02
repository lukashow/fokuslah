import { blockedSnapshot, launcherStatus } from './snapshot';
import { createNudgeConsent } from './nudge/consent';
import { createAccountNudgeAccess } from './nudge/account-access';
import {
  EnforcementStateSchema,
  ExtensionCommandSchema,
  UserUpdatedSchema,
  type ExtensionCommand,
  type EnforcementAckInput,
} from '@fokuslah/schemas';
import { isApiError } from '@fokuslah/sdk';
import { io } from 'socket.io-client';
import { browser } from 'wxt/browser';
import { createExtensionApi } from './api';
import { registerSignedInBrowser } from './device-registration';
import { createEnforcementRules } from './enforcement/apply';
import { createInterceptQueue } from './intercepts';
import type { OptionsSnapshot, Reply } from './messages';
import { createPolicyLease } from './policy-lease';
import { senderPage, permits } from './sender';
import { createNudgePresenter } from './nudge/presenter';
import { createSessionDisplay } from './session';
import { createBoundTab } from './monitoring/bound-tab';
import { isFocusHost } from './monitoring/page-eligibility';
import { createPrivateSites } from './monitoring/private-sites';

const repeatAlarm = 'fokuslah.sync';
const expiryAlarm = 'fokuslah.expiry';
const denied = new Set([
  'FEATURE_DISABLED',
  'DEVICE_NOT_FOUND',
  'CONFLICT',
  'FORBIDDEN',
  'ACCOUNT_PENDING_DELETION',
  'DEVICE_LIMIT',
]);
const codeOf = (error: unknown) => (isApiError(error) ? error.error.code : 'UNAVAILABLE');
type Sender = Parameters<typeof senderPage>[0];

export function startBackground(config: {
  apiUrl: string;
  realtimeUrl: string;
  webUrl: string;
  firefox: boolean;
}) {
  const local = browser.storage.local;
  const api = createExtensionApi(config.apiUrl, local, browser.storage.session);
  const rules = createEnforcementRules({
    dnr: browser.declarativeNetRequest,
    webOrigin: new URL(config.webUrl).origin,
    apiOrigin: new URL(config.apiUrl).origin,
    blockedPageUrl: browser.runtime.getURL('/blocked.html'),
    now: Date.now,
  });
  const lease = createPolicyLease(local, rules.reconcile, Date.now);
  const intercepts = createInterceptQueue({ now: Date.now, uuid: () => crypto.randomUUID() });
  let socket: ReturnType<typeof io> | null = null;
  let socketToken: string | null = null;
  let deviceId: string | null = null;
  const timer = createSessionDisplay(Date.now);
  const consent = createNudgeConsent(local, Date.now);
  const nudge = createNudgePresenter(
    (): boolean => consent.enabled(api.owner()) && accountNudges.allowed(),
  );
  const accountNudges = createAccountNudgeAccess(
    () => (socket?.connected && deviceId && consent.available(api.owner()) ? api.owner() : null),
    async () => {
      const { data } = await api.client.GET('/users/me/preferences', { cache: 'no-store' });
      return data?.browserNudgesEnabled === true;
    },
    () => nudge.clear(),
  );
  const hasNudgeAccess = () =>
    browser.permissions.contains({
      permissions: ['scripting', 'webNavigation'],
      origins: ['<all_urls>'],
    });
  let unread = 0;
  let lastAck: EnforcementAckInput | null = null;
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;
  const hasSiteAccess = () => browser.permissions.contains({ origins: ['<all_urls>'] });
  let rulesReady = false,
    invalidateTab = () => {};
  const privateSites = createPrivateSites(local, api.owner, () => invalidateTab());
  const screen = createBoundTab({
    webOrigin: new URL(config.webUrl).origin,
    identity: () => (socket?.connected && api.owner() ? deviceId : null),
    async isHostTab(id) {
      const tab = await browser.tabs.get(id);
      return !!(
        tab.id === id &&
        tab.incognito === false &&
        tab.discarded === false &&
        tab.status === 'complete' &&
        !tab.pendingUrl &&
        tab.url &&
        isFocusHost(tab.url, new URL(config.webUrl).origin)
      );
    },
    async frame(pairOnly = false) {
      const win = await browser.windows.getLastFocused();
      if (!win.focused || win.id === undefined) return { win, tab: {} };
      const host = new URL(config.webUrl);
      const tabs = await browser.tabs.query({
        active: true,
        windowId: win.id,
        ...(pairOnly ? { url: host.protocol + '//' + host.hostname + '/*/focus*' } : {}),
      });
      return { win, tab: tabs.length === 1 ? (tabs[0] ?? {}) : {} };
    },
    async readiness() {
      if (!(await browser.permissions.contains({ permissions: ['tabs'], origins: ['<all_urls>'] })))
        return 'PERMISSION';
      const policy = lease.current();
      return rulesReady && policy && policy.owner === api.owner() && policy.deviceId === deviceId
        ? 'READY'
        : 'ERROR';
    },
    send: (key, body) => {
      if (socket?.connected) socket.emit(key, body);
    },
    isPrivate: privateSites.has,
    clearNudges: nudge.clear,
    now: Date.now,
  });
  invalidateTab = () => {
    void screen.refresh();
  };
  // A web-accessible page cannot gain account details/control by typing its own URL.
  // Keep only ephemeral, browser-attributed denied domains; never keep attempted URLs.
  const blockedViews = new Map<
    number,
    { url: string; documentId?: string; domain: string; version: number }
  >();
  let tail = Promise.resolve();
  function serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = tail.then(fn);
    tail = next.then(
      () => {},
      () => {},
    );
    return next;
  }
  async function reset() {
    accountNudges.invalidate();
    screen.reset();
    rulesReady = false;
    privateSites.clear();
    socket?.disconnect();
    socket = null;
    socketToken = null;
    deviceId = null;
    timer.update(null);
    lastAck = null;
    intercepts.clear();
    blockedViews.clear();
    unread = 0;
    clearTimeout(expiryTimer);
    await Promise.all([
      lease.clear(),
      consent.reset(),
      nudge.clear(),
      browser.action.setBadgeText({ text: '' }),
      browser.alarms.clear(expiryAlarm),
    ]);
  }
  async function expire() {
    await lease.expire();
    if (!lease.current()) {
      lastAck = null;
      accountNudges.invalidate();
    }
  }
  async function scheduleExpiry() {
    clearTimeout(expiryTimer);
    const state = lease.current()?.state;
    if (!state) return;
    const when = Date.parse(state.validUntil);
    expiryTimer = setTimeout(
      () => {
        void expire().catch(() => {});
      },
      Math.max(0, when - Date.now()),
    );
    await browser.alarms.create(expiryAlarm, { when });
  }
  function display(raw: unknown) {
    const previous = timer.read()?.id;
    if (!timer.update(raw)) nudge.clear();
    if (previous !== timer.read()?.id) intercepts.clear();
  }
  async function ack(payload: EnforcementAckInput) {
    if (socket?.connected) socket.emit('enforcement:ack', payload);
    else {
      const { error } = await api.client.POST('/enforcement/ack', { body: payload });
      if (error) throw error;
    }
  }
  async function apply(raw: unknown) {
    const state = EnforcementStateSchema.parse(raw);
    const owner = api.owner();
    if (!owner || !deviceId) return;
    consent.observed(owner, state.version, state.validUntil);
    const payload = { deviceId, version: state.version, applied: true };
    if (state.web.mode !== 'OFF' && !(await hasSiteAccess())) {
      rulesReady = false;
      invalidateTab();
      lastAck = null;
      await lease.clear();
      nudge.clear();
      await ack({ ...payload, applied: false, error: 'SITE_PERMISSION_REQUIRED' });
      return;
    }
    try {
      if (!(await lease.apply(owner, deviceId, state))) {
        // Worker restart after a completed install, or an HTTP ACK interrupted in transit.
        if (!lastAck && lease.current()?.state.version === state.version) {
          await ack(payload);
          lastAck = payload;
        }
        if (!rulesReady && lease.current()?.state.version === state.version) {
          rulesReady = true;
          invalidateTab();
        }
        return;
      }
    } catch (error) {
      rulesReady = false;
      invalidateTab();
      lastAck = null;
      consent.unavailable();
      accountNudges.invalidate();
      await ack({ ...payload, applied: false, error: 'RULES_ERROR' });
      throw error;
    }
    if (!rulesReady) {
      rulesReady = true;
      invalidateTab();
    }
    if (state.web.mode === 'OFF' || state.unlock || !state.focusLock.active) await nudge.clear();
    lastAck = null;
    await scheduleExpiry();
    await ack(payload);
    lastAck = payload;
  }
  async function flush() {
    if (!api.owner() || !deviceId) return;
    await intercepts.flush(async (body) => {
      const { error } = await api.client.POST('/enforcement/intercepts', { body });
      if (error) throw error;
    });
  }
  function connect() {
    const token = api.token();
    if (!token || !deviceId) return;
    if (socket && socketToken === token) {
      if (!socket.connected) socket.connect();
      return;
    }
    accountNudges.invalidate();
    socket?.disconnect();
    socketToken = token;
    const live = io(config.realtimeUrl, {
      auth: { token, clientType: 'EXTENSION' },
      autoConnect: false,
      forceNew: true,
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
    });
    socket = live;
    live.on('user:updated', (raw: unknown) => {
      if (socket !== live || !live.connected) return;
      const update = UserUpdatedSchema.safeParse(raw);
      if (update.success && !update.data.changed.includes('preferences')) return;
      // Clear an already presented document synchronously, before waiting for the
      // first-party preferences request; a stale success cannot re-enable it.
      accountNudges.invalidate();
      event(async () => {
        await accountNudges.refresh();
      });
    });
    live.on('screen:bound', (raw: unknown) => {
      if (socket === live) screen.bound(raw);
    });
    live.on('screen:observe', (raw: unknown) => {
      if (socket === live) screen.observe(raw);
    });
    live.on('screen:release', (raw: unknown) => {
      if (socket === live) screen.released(raw);
    });
    live.on('screen:context-request', (raw: unknown, ack: unknown) => {
      if (socket !== live || !live.connected || typeof ack !== 'function') return;
      void screen.context(raw).then((result) => {
        if (socket === live && live.connected) ack(result);
      });
    });
    live.on('screen:privacy-request', (raw: unknown, ack: unknown) => {
      if (socket !== live || !live.connected || typeof ack !== 'function') return;
      void screen.verifyPrivacy(raw).then((result) => {
        if (socket === live && live.connected) ack(result);
      });
    });
    live.on('screen:ready-request', (raw: unknown, ack: unknown) => {
      if (socket !== live || !live.connected || typeof ack !== 'function') return;
      void screen.verifyReady(raw).then((result) => {
        if (socket === live && live.connected) ack(result);
      });
    });
    const event = (action: () => Promise<void>) => {
      void serial(async () => {
        if (socket !== live || !api.owner()) return;
        try {
          await action();
        } catch (error) {
          if (!api.owner() || denied.has(codeOf(error))) await reset();
        }
      }).catch(() => {});
    };
    live.on('enforcement:state', (raw: unknown) => event(() => apply(raw)));
    live.on('session:updated', (raw: unknown) =>
      event(async () => {
        display(raw);
      }),
    );
    live.on('session:ended', () =>
      event(async () => {
        timer.update(null);
        intercepts.clear();
        await nudge.clear();
      }),
    );
    live.on('notification:created', () =>
      event(async () => {
        unread = Math.min(99, unread + 1);
        await browser.action.setBadgeText({ text: String(unread) });
      }),
    );
    live.on('connect', () =>
      event(async () => {
        screen.connect();
        await fetchState();
        await accountNudges.refresh();
        await flush();
      }),
    );
    live.on('disconnect', (reason) => {
      void nudge.clear();
      if (socket === live) {
        accountNudges.invalidate();
        consent.unavailable();
        screen.reset();
      }
      // Transport loss is offline; an explicit server revocation needs reauthentication now.
      if (reason === 'io server disconnect') event(() => sync(true));
    });
    live.connect();
  }
  async function fetchState() {
    try {
      const { data, error } = await api.client.GET('/enforcement/state');
      if (!data) throw error;
      await apply(data);
    } catch (error) {
      consent.unavailable();
      accountNudges.invalidate();
      throw error;
    }
  }
  async function sync(rotate = false) {
    await expire();
    if (!api.owner()) {
      await reset();
      return;
    }
    try {
      if (rotate || !api.token()) await api.refresh();
      const registered = await registerSignedInBrowser(api.client, browser, {
        platform: config.firefox ? 'FIREFOX' : 'CHROME',
        name: config.firefox ? 'Firefox' : 'Chrome',
      });
      if (!registered || registered.revokedAt) {
        await reset();
        return;
      }
      deviceId = registered.id;
      await privateSites.read();
      await fetchState();
      connect();
      if (socket?.connected) await accountNudges.refresh();
      const { data } = await api.client.GET('/focus-sessions/active');
      if (data) display(data.session);
      await flush();
    } catch (error) {
      consent.unavailable();
      accountNudges.invalidate();
      if (!api.owner() || denied.has(codeOf(error))) await reset();
      throw error;
    }
  }
  function optionsView(): OptionsSnapshot {
    const owner = api.owner();
    return {
      kind: 'OPTIONS',
      signedIn: !!owner,
      enforcementAvailable: !!owner && !!deviceId && consent.available(owner),
      nudge: consent.enabled(owner) && accountNudges.allowed(),
      nudgeAccountEnabled:
        !!owner && !!deviceId && consent.available(owner) && accountNudges.allowed(),
    };
  }
  async function command(
    msg: ExtensionCommand,
    sender: Sender,
    page: NonNullable<ReturnType<typeof senderPage>>,
  ): Promise<Reply> {
    const blocked = page === 'blocked';
    const verifiedRedirect = () =>
      !!(
        blocked &&
        sender.tab?.incognito === false &&
        sender.url &&
        lease.current() &&
        rules.isBlockedPage(sender.url)
      );
    let domain: string | null = null;
    const tabId = sender.tab?.id;
    const view = tabId === undefined ? undefined : blockedViews.get(tabId);
    if (
      blocked &&
      view &&
      view.url === sender.url &&
      view.documentId === sender.documentId &&
      sender.tab?.incognito === false &&
      view.version === lease.current()?.state.version
    )
      domain = view.domain;
    const blockedView = () =>
      blockedSnapshot(
        lease.current()?.state,
        domain,
        verifiedRedirect(),
        !!deviceId,
        timer.remaining(),
      );
    const session = timer.read();
    switch (msg.type) {
      case 'PRIVATE_SITES_READ':
      case 'PRIVATE_SITES': {
        if (!consent.available(api.owner())) return { ok: false, code: 'FEATURE_DISABLED' };
        const prefs =
          msg.type === 'PRIVATE_SITES_READ'
            ? await privateSites.read()
            : await privateSites.replace(msg.revision, msg.domains);
        if (!prefs) return { ok: false, code: 'CONFLICT' };
        if (msg.type === 'PRIVATE_SITES') invalidateTab();
        return { ok: true, snapshot: optionsView(), privateSites: prefs };
      }
      case 'LOGIN':
        if (api.owner()) return { ok: false, code: 'CONFLICT' };
        await reset();
        await api.login(msg.email, msg.password);
        await sync();
        break;
      case 'LOGOUT':
        try {
          await api.logout();
        } finally {
          await reset();
        }
        break;
      case 'OPEN_OPTIONS':
        await browser.runtime.openOptionsPage();
        break;
      case 'OPEN_WEB': {
        if (
          msg.destination === 'enforcement' &&
          !(api.owner() && deviceId && consent.available(api.owner()))
        )
          return { ok: false, code: 'FEATURE_DISABLED' };
        const locale = ['en', 'ms', 'zh-CN'].includes(api.locale()) ? api.locale() : 'en';
        const path = {
          focus: blocked && session ? '/focus/session/' + session.id : '/focus',
          register: '/register',
          enforcement: '/settings/blocking',
        }[msg.destination];
        const url = new URL('/' + locale + path, config.webUrl).href;
        const [existing] = await browser.tabs.query({ url });
        if (existing?.id !== undefined) {
          await browser.tabs.update(existing.id, { active: true });
          await browser.windows.update(existing.windowId, { focused: true });
        } else await browser.tabs.create({ url });
        break;
      }
      case 'UNLOCK': {
        if (!lease.current() || !deviceId || !api.owner() || !blockedView().unlockAvailable)
          return { ok: false, code: 'UNAVAILABLE' };
        const { data, error } = await api.client.POST('/enforcement/emergency-unlock', {
          body: { phrase: msg.phrase },
        });
        if (!data) throw error;
        await apply(data);
        break;
      }
      case 'PREFERENCE':
        if (msg.nudge && !consent.available(api.owner()))
          return { ok: false, code: 'FEATURE_DISABLED' };
        // Permission dialogs can outlive the visible settings snapshot. Confirm that the
        // server still offers browser policy before recording this owner's new consent.
        if (msg.nudge) await fetchState();
        if (msg.nudge && !(await accountNudges.refresh())) return { ok: false, code: 'FORBIDDEN' };
        if (msg.nudge && !(await consent.enable(api.owner(), await hasNudgeAccess())))
          return { ok: false, code: 'FORBIDDEN' };
        if (!msg.nudge) {
          nudge.clear();
          await consent.disable();
        }
        break;
      case 'BLOCKED_VIEW': {
        if (
          sender.tab?.id !== undefined &&
          sender.url &&
          sender.tab.incognito === false &&
          lease.current() &&
          deviceId
        ) {
          const verified = rules.consumeBlockedTarget(sender.tab.id, sender.url, false);
          const current = lease.current();
          if (verified && current) {
            domain = verified;
            blockedViews.set(sender.tab.id, {
              url: sender.url,
              documentId: sender.documentId,
              domain: verified,
              version: current.state.version,
            });
            if (timer.read()) {
              intercepts.record(verified);
              void serial(flush).catch(() => {});
            }
          }
        }
        break;
      }
      case 'SNAPSHOT':
        break;
    }
    if (page === 'blocked') return { ok: true, snapshot: blockedView() };
    if (page === 'options') return { ok: true, snapshot: optionsView() };
    const access = await hasSiteAccess().catch(() => null);
    const owner = api.owner();
    return {
      ok: true,
      snapshot: {
        kind: 'POPUP',
        signedIn: !!owner,
        enforcementAvailable: !!owner && !!deviceId && consent.available(owner),
        status: launcherStatus(access, !!owner && !!deviceId, !!socket?.connected),
      },
    };
  }
  browser.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
    const page = senderPage(sender, browser.runtime.id, browser.runtime.getURL('/'));
    const parsed = ExtensionCommandSchema.safeParse(raw);
    if (!page || !parsed.success || !permits(page, parsed.data)) return undefined;
    void serial(() => command(parsed.data, sender, page)).then(sendResponse, (error: unknown) =>
      sendResponse({ ok: false, code: codeOf(error) }),
    );
    return true;
  });
  browser.tabs.onUpdated.addListener((id, change, tab) => {
    if (change.url || change.status || change.discarded !== undefined) screen.updated(id, tab);
    if (change.url || change.status === 'loading') blockedViews.delete(id);
    if (tab.incognito === false)
      rules.observeNavigation(
        id,
        change.url ?? (change.status === 'loading' ? tab.pendingUrl : undefined),
        false,
      );
  });
  browser.tabs.onRemoved.addListener((id) => {
    screen.removed(id);
    blockedViews.delete(id);
    rules.forgetTab(id);
  });
  browser.tabs.onActivated.addListener(() => {
    void screen.refresh();
  });
  browser.windows.onFocusChanged.addListener((id) => screen.focusChanged(id));
  browser.tabs.onReplaced?.addListener((_added, removed) => {
    screen.removed(removed);
    void screen.refresh();
  });
  browser.alarms.onAlarm.addListener(({ name }) => {
    if (name === expiryAlarm) void expire().catch(() => {});
    if (name === repeatAlarm) void serial(() => sync()).catch(() => {});
  });
  browser.permissions.onRemoved.addListener(() => {
    screen.lostPermission();
    void nudge.clear();
    void hasSiteAccess()
      .then((granted) => {
        if (!granted) return lease.clear();
      })
      .catch(() => {});
    void serial(async () => {
      await consent.disable();
      await sync();
    }).catch(() => {});
  });
  browser.permissions.onAdded.addListener(() => {
    invalidateTab();
    void serial(() => sync()).catch(() => {});
  });
  // Real traffic over the existing authenticated socket; an identical ACK is idempotent
  // on the server. Never emit session:heartbeat as though this companion held the host.
  setInterval(() => {
    screen.heartbeat();
    if (socket?.connected && lease.current()?.state.focusLock.active && lastAck)
      socket.volatile.emit('enforcement:ack', lastAck);
  }, 20000);
  void serial(async () => {
    await browser.alarms.create(repeatAlarm, { periodInMinutes: 1 });
    if ('setAccessLevel' in local && typeof local.setAccessLevel === 'function')
      await local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
    await api.load();
    await lease.restore((await hasSiteAccess()) ? api.owner() : null);
    await scheduleExpiry();
    await consent.restore(api.owner(), await hasNudgeAccess());
    await sync(true);
  }).catch(() => {});
}
