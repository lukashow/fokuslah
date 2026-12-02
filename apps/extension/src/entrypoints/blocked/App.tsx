import { EMERGENCY_UNLOCK_PHRASES, LOCALES, type Locale } from '@fokuslah/shared';
import { Button, Icon } from '@fokuslah/ui';
import { useState, type FormEvent } from 'react';
import { displayLocale, message } from '../../ui/i18n';
import { duration } from '../../ui/presentation';
import { Frame, useSurface } from '../../ui/surface';

// This web-accessible page never reads the query string, referrer, storage or page content.
export function Blocked() {
  const ui = useSurface('BLOCKED_VIEW');
  const s = ui.snapshot;
  const [confirming, setConfirming] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [locale, setLocale] = useState<Locale>(displayLocale());
  const languages = new Intl.DisplayNames([displayLocale()], { type: 'language' });
  async function unlock(event: FormEvent) {
    event.preventDefault();
    if (!s?.unlockAvailable || !phrase.trim()) return;
    const submitted = phrase;
    setPhrase('');
    if (await ui.act({ type: 'UNLOCK', phrase: submitted })) {
      setConfirming(false);
      setUnlocked(true);
    }
  }
  return (
    <Frame title={s?.active && !unlocked ? 'blockedTitle' : 'enforcement'} state={ui}>
      <section className="card">
        {unlocked ? (
          <p role="status">{message('unlockDone')}</p>
        ) : s?.active ? (
          <>
            <p className="pill">
              <Icon name="lock" />
              {message('enforcement')}
            </p>
            <p>{message('blockedIntro')}</p>
            {s.blockedDomain && (
              <p className="metric">
                <bdi>{s.blockedDomain}</bdi>
              </p>
            )}
            {s.remainingSeconds !== null && (
              <p>
                {message('remaining')}:{' '}
                <span className="metric">{duration(s.remainingSeconds)}</span>
              </p>
            )}
          </>
        ) : (
          <p>{message('notBlocked')}</p>
        )}
        <Button
          disabled={ui.busy}
          onClick={() => void ui.act({ type: 'OPEN_WEB', destination: 'focus' })}
        >
          <Icon name="arrow-left" />
          {message('backToFocus')}
        </Button>
        {s?.unlockAvailable &&
          !unlocked &&
          (confirming ? (
            <form onSubmit={(e) => void unlock(e)}>
              <p>{message('unlockInfo')}</p>
              <label htmlFor="account-language">{message('accountLanguage')}</label>
              <select
                id="account-language"
                value={locale}
                onChange={(e) => {
                  const next = LOCALES.find((value) => value === e.target.value);
                  if (next) {
                    setLocale(next);
                    setPhrase('');
                  }
                }}
              >
                {LOCALES.map((value) => (
                  <option key={value} value={value}>
                    {languages.of(value)}
                  </option>
                ))}
              </select>
              <p id="required-phrase" lang={locale}>
                {EMERGENCY_UNLOCK_PHRASES[locale]}
              </p>
              <label htmlFor="confirmation">{message('confirmation')}</label>
              <input
                id="confirmation"
                autoComplete="off"
                aria-describedby="required-phrase"
                value={phrase}
                required
                onChange={(e) => setPhrase(e.target.value)}
              />
              <div className="actions">
                <Button type="submit" disabled={ui.busy || !phrase.trim()}>
                  {message('requestUnlock')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={ui.busy}
                  onClick={() => {
                    setPhrase('');
                    setConfirming(false);
                  }}
                >
                  {message('cancel')}
                </Button>
              </div>
            </form>
          ) : (
            <Button variant="outline" disabled={ui.busy} onClick={() => setConfirming(true)}>
              {message('requestUnlock')}
            </Button>
          ))}
      </section>
    </Frame>
  );
}
