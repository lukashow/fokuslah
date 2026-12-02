import { Button, Icon } from '@fokuslah/ui';
import { useState, type FormEvent } from 'react';
import { message } from '../../ui/i18n';
import { Frame, useSurface } from '../../ui/surface';

export function Popup() {
  const ui = useSurface('POPUP');
  const s = ui.snapshot;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
            <p className="pill" role="status">
              <Icon name={s.status === 'connected' ? 'circle-check' : 'alert-triangle'} />
              {message(s.status)}
            </p>
            <div className="stack">
              <Button
                disabled={ui.busy}
                onClick={() => void ui.act({ type: 'OPEN_WEB', destination: 'focus' })}
              >
                {message('openWeb')}
              </Button>
              {s.enforcementAvailable && (
                <Button
                  variant="outline"
                  disabled={ui.busy}
                  onClick={() => void ui.act({ type: 'OPEN_WEB', destination: 'enforcement' })}
                >
                  {message('openSettings')}
                </Button>
              )}
            </div>
            <div className="stack">
              <Button
                variant="outline"
                disabled={ui.busy}
                onClick={() => void ui.act({ type: 'OPEN_OPTIONS' })}
              >
                <Icon name="settings" />
                <span>{message('openOptions')}</span>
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
