import { Button } from '@fokuslah/ui';
import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { message } from '../../ui/i18n';
import { PrivateSitesForm } from '../../ui/private-sites-form';
import {
  disableNudge,
  enableNudge,
  nudgePermissions,
  mayRequestSiteAccess,
  nudgeGrantState,
  offerNudgeWithdrawal,
  removeNudgeGrants,
} from '../../ui/nudge-preference';
import { Frame, useSurface } from '../../ui/surface';

const siteAccess = { origins: ['<all_urls>'] };
export function Options() {
  const ui = useSurface('OPTIONS');
  const [access, setAccess] = useState<boolean | null>(null);
  const [denied, setDenied] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [grantState, setGrantState] = useState<ReturnType<typeof nudgeGrantState> | 'unavailable'>(
    'unavailable',
  );
  const [nudgeDeclined, setNudgeDeclined] = useState(false);
  const available = ui.snapshot?.enforcementAvailable === true;
  const accountNudges = ui.snapshot?.nudgeAccountEnabled === true;
  const canRequestHost = mayRequestSiteAccess(import.meta.env.BROWSER, access, available);
  useEffect(() => {
    let mounted = true;
    let revision = 0;
    const refresh = () => {
      const id = ++revision;
      void browser.permissions.contains(siteAccess).then(
        (granted) => {
          if (mounted && id === revision) setAccess(granted);
        },
        () => {
          if (mounted && id === revision) setAccess(null);
        },
      );
      void browser.permissions.getAll().then(
        (granted) => {
          if (mounted && id === revision) setGrantState(nudgeGrantState(granted.permissions ?? []));
        },
        () => {
          if (mounted && id === revision) setGrantState('unavailable');
        },
      );
    };
    refresh();
    browser.permissions.onAdded.addListener(refresh);
    browser.permissions.onRemoved.addListener(refresh);
    return () => {
      mounted = false;
      browser.permissions.onAdded.removeListener(refresh);
      browser.permissions.onRemoved.removeListener(refresh);
    };
  }, []);
  // Firefox requires the approved host-access request to run directly from a user gesture.
  async function grant() {
    if (!canRequestHost) return;
    setRequesting(true);
    try {
      const granted = await browser.permissions.request(siteAccess);
      setAccess(granted);
      setDenied(!granted);
    } catch {
      setDenied(true);
    } finally {
      setRequesting(false);
    }
  }
  async function changeNudge(enable: boolean) {
    if (enable && !available) return;
    setRequesting(true);
    setNudgeDeclined(false);
    const optional = { permissions: nudgePermissions };
    const port = {
      request: () => browser.permissions.request(optional),
      remove: () =>
        removeNudgeGrants(
          async () => (await browser.permissions.getAll()).permissions ?? [],
          (permissions) => browser.permissions.remove({ permissions }),
        ),
      setPreference: (nudge: boolean) => ui.act({ type: 'PREFERENCE', nudge }),
    };
    try {
      const ok = enable ? await enableNudge(port) : await disableNudge(port);
      setNudgeDeclined(!ok);
    } catch {
      setNudgeDeclined(true);
    } finally {
      setRequesting(false);
    }
  }
  return (
    <Frame title="optionsTitle" state={ui}>
      <section className="card">
        <h2>{message('account')}</h2>
        <p>{message(ui.snapshot?.signedIn ? 'signedIn' : 'signedOut')}</p>
        {!ui.snapshot?.signedIn && <p>{message('openPopup')}</p>}
      </section>
      <section className="card">
        <h2>{message('access')}</h2>
        <p>{message('accessInfo')}</p>
        <p className="pill">
          {message(access === null ? 'unavailable' : access ? 'granted' : 'notGranted')}
        </p>
        {canRequestHost && (
          <Button disabled={requesting} onClick={() => void grant()}>
            {message('grant')}
          </Button>
        )}
        {denied && !access && <p role="status">{message('denied')}</p>}
      </section>
      <section className="card">
        <h2>{message('nudges')}</h2>
        <h3>{message('nudgeAccountLabel')}</h3>
        <p>
          {message(
            !available ? 'unavailable' : accountNudges ? 'nudgeAccountOn' : 'nudgeAccountOff',
          )}
        </p>
        <p>{message('nudgeAccountReadOnly')}</p>
        {available && (
          <Button
            variant="outline"
            disabled={ui.busy}
            onClick={() => void ui.act({ type: 'OPEN_WEB', destination: 'enforcement' })}
          >
            {message('openSettings')}
          </Button>
        )}
        <h3>{message('nudgeBrowserLabel')}</h3>
        <p>{message('nudgeInfo')}</p>
        <p className="pill">{message(grantState)}</p>
        {available && accountNudges && !(grantState === 'granted' && ui.snapshot?.nudge) && (
          <Button
            disabled={requesting || ui.busy || !access}
            onClick={() => void changeNudge(true)}
          >
            {message('nudgeOn')}
          </Button>
        )}
        {offerNudgeWithdrawal(grantState, ui.snapshot?.nudge === true) && (
          <Button disabled={requesting || ui.busy} onClick={() => void changeNudge(false)}>
            {message('nudgeOff')}
          </Button>
        )}
        {nudgeDeclined && <p role="status">{message('nudgeDisabled')}</p>}
      </section>
      {available && <PrivateSitesForm />}
    </Frame>
  );
}
