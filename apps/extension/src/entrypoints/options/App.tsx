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
} from '../../ui/nudge-preference';
import { Frame, useSurface } from '../../ui/surface';

const siteAccess = { origins: ['<all_urls>'] };
export function Options() {
  const ui = useSurface('SNAPSHOT');
  const [access, setAccess] = useState<boolean | null>(null);
  const [denied, setDenied] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [nudgeGranted, setNudgeGranted] = useState(false);
  const [nudgeDeclined, setNudgeDeclined] = useState(false);
  const available = ui.snapshot?.enforcementAvailable === true;
  const accountNudges = ui.snapshot?.nudgeAccountEnabled === true;
  const canRequestHost = mayRequestSiteAccess(import.meta.env.BROWSER, access, available);
  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      void browser.permissions.contains(siteAccess).then(
        (granted) => {
          if (mounted) setAccess(granted);
        },
        () => {
          if (mounted) setAccess(null);
        },
      );
      void browser.permissions.contains({ permissions: nudgePermissions }).then(
        (granted) => {
          if (mounted) setNudgeGranted(granted);
        },
        () => {
          if (mounted) setNudgeGranted(false);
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
      remove: () => browser.permissions.remove(optional),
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
        {available ? (
          <Button
            disabled={ui.busy}
            onClick={() => void ui.act({ type: 'OPEN_WEB', destination: 'enforcement' })}
          >
            {message('openSettings')}
          </Button>
        ) : !ui.snapshot?.signedIn ? (
          <p>{message('openPopup')}</p>
        ) : null}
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
        <p>{message('nudgeInfo')}</p>
        <p className="pill">{message(nudgeGranted && ui.snapshot?.nudge ? 'on' : 'off')}</p>
        {available && !accountNudges && <p>{message('nudgeAccountOff')}</p>}
        {available && accountNudges && !(nudgeGranted && ui.snapshot?.nudge) && (
          <Button
            disabled={requesting || ui.busy || !access}
            onClick={() => void changeNudge(true)}
          >
            {message('nudgeOn')}
          </Button>
        )}
        {(nudgeGranted || ui.snapshot?.nudge) && (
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
