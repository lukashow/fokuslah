import { Button, Icon } from '@fokuslah/ui';
import { useState, type FormEvent } from 'react';
import { message } from '../../ui/i18n';
import { duration, phaseMessage } from '../../ui/presentation';
import { Frame, useSurface } from '../../ui/surface';

export function Popup() {
  const ui = useSurface('SNAPSHOT');
  const s = ui.snapshot;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ending, setEnding] = useState<string | null>(null);
  async function login(event: FormEvent) {
    event.preventDefault();
    const submitted = password;
    setPassword('');
    await ui.act({ type: 'LOGIN', email: email.trim(), password: submitted });
  }
  return (
    <Frame title="popupTitle" state={ui}>
      {s &&
        (s.signedIn ? (
          <>
            <section className="card">
              <h2>{message('session')}</h2>
              <p className="pill">
                <Icon name={s.connected ? 'circle-check' : 'alert-triangle'} />
                {message(s.connected ? 'connected' : 'disconnected')}
              </p>
              <p>{message(phaseMessage(s.phase))}</p>
              {s.remainingSeconds !== null && (
                <p>
                  {message('remaining')}:{' '}
                  <span className="metric">{duration(s.remainingSeconds)}</span>
                </p>
              )}
              {s.sessionId && (
                <SessionControls
                  key={s.sessionId}
                  sessionId={s.sessionId}
                  phase={s.phase}
                  busy={ui.busy}
                  ending={ending === s.sessionId}
                  askEnd={() => setEnding(s.sessionId)}
                  cancel={() => setEnding(null)}
                  control={async (action, expectedSessionId) => {
                    setEnding(null);
                    await ui.act({ type: 'SESSION', action, expectedSessionId });
                  }}
                />
              )}
              <Button
                variant="outline"
                disabled={ui.busy}
                onClick={() => void ui.act({ type: 'OPEN_WEB', destination: 'focus' })}
              >
                {message('openWeb')}
              </Button>
            </section>
            <section className="card">
              <h2>{message('enforcement')}</h2>
              {s.enforcementAvailable ? (
                <dl>
                  <dt>{message('focusLock')}</dt>
                  <dd>{message(s.focusLock ? 'on' : 'off')}</dd>
                  <dt>{message('dailyLock')}</dt>
                  <dd>{message(s.dailyLock ? 'on' : 'off')}</dd>
                  {s.overrideEndsAt && (
                    <>
                      <dt>{message('override')}</dt>
                      <dd>
                        {duration(Math.ceil((Date.parse(s.overrideEndsAt) - Date.now()) / 1000)) ??
                          message('unavailable')}
                      </dd>
                    </>
                  )}
                </dl>
              ) : (
                <p>{message('unavailable')}</p>
              )}
            </section>
            <section className="card">
              <h2>{message('dailyProgress')}</h2>
              <p className="metric">
                {s.progressMinutes !== null && s.targetMinutes !== null
                  ? message('dailyProgressValue', [
                      String(s.progressMinutes),
                      String(s.targetMinutes),
                    ])
                  : message('unavailable')}
              </p>
            </section>
            <div className="actions">
              <Button
                variant="outline"
                disabled={ui.busy}
                onClick={() => void ui.act({ type: 'OPEN_OPTIONS' })}
              >
                <Icon name="settings" />
                {message('openOptions')}
              </Button>
              <Button
                variant="ghost"
                disabled={ui.busy}
                onClick={() => void ui.act({ type: 'LOGOUT' })}
              >
                {message('logout')}
              </Button>
            </div>
          </>
        ) : (
          <section className="card">
            <form onSubmit={(event) => void login(event)}>
              <label htmlFor="email">{message('emailLabel')}</label>
              <input
                id="email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <label htmlFor="password">{message('passwordLabel')}</label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Button type="submit" disabled={ui.busy}>
                {message('login')}
              </Button>
            </form>
            <Button
              variant="link"
              disabled={ui.busy}
              onClick={() => void ui.act({ type: 'OPEN_WEB', destination: 'register' })}
            >
              {message('register')}
            </Button>
            {import.meta.env.BROWSER === 'firefox' && (
              <Button
                variant="outline"
                disabled={ui.busy}
                onClick={() => void ui.act({ type: 'OPEN_OPTIONS' })}
              >
                {message('openOptions')}
              </Button>
            )}
          </section>
        ))}
    </Frame>
  );
}

type Action = 'pause' | 'resume' | 'end';
function SessionControls({
  sessionId,
  phase,
  busy,
  ending,
  askEnd,
  cancel,
  control,
}: {
  sessionId: string;
  phase: string | null;
  busy: boolean;
  ending: boolean;
  askEnd: () => void;
  cancel: () => void;
  control: (action: Action, expectedSessionId: string) => Promise<void>;
}) {
  const action = phase === 'PAUSED' || phase === 'AUTO_PAUSED' ? 'resume' : 'pause';
  if (ending)
    return (
      <div className="stack" role="group" aria-labelledby="end-question">
        <p id="end-question">{message('endQuestion')}</p>
        <div className="actions">
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => void control('end', sessionId)}
          >
            {message('end')}
          </Button>
          <Button variant="outline" disabled={busy} onClick={cancel}>
            {message('cancel')}
          </Button>
        </div>
      </div>
    );
  return (
    <div className="actions">
      <Button disabled={busy} onClick={() => void control(action, sessionId)}>
        <Icon name={action === 'resume' ? 'player-play' : 'player-pause'} />
        {message(action)}
      </Button>
      <Button variant="outline" disabled={busy} onClick={askEnd}>
        <Icon name="player-stop" />
        {message('end')}
      </Button>
    </div>
  );
}
