import { Button, Icon } from '@fokuslah/ui';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { request, type ExtensionCommand, type Snapshot } from '../shared/messages';
import { displayLocale, message } from './i18n';
import { failureMessage, type MessageKey } from './presentation';
import './surface.css';

export function mount(page: ReactNode, title: MessageKey) {
  document.documentElement.lang = displayLocale();
  document.title = message(title);
  const root = document.getElementById('root');
  if (root) createRoot(root).render(page);
}

function matches<K extends Snapshot['kind']>(
  snapshot: Snapshot,
  view: K,
): snapshot is Extract<Snapshot, { kind: K }> {
  return snapshot.kind === view;
}

// Only an extension runtime message can change state. Page URLs never supply identity or commands.
export function useSurface<K extends Snapshot['kind']>(view: K) {
  const [snapshot, setSnapshot] = useState<Extract<Snapshot, { kind: K }> | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const sending = useRef(false);
  const refresh = useCallback(async () => {
    if (sending.current) return;
    const id = ++generation.current;
    const reply = await request({ type: view === 'BLOCKED_VIEW' ? view : 'SNAPSHOT' });
    if (id !== generation.current) return;
    if (reply.ok && matches(reply.snapshot, view)) {
      setSnapshot(reply.snapshot);
      setError((previous) => (previous === 'errorGeneric' ? null : previous));
    } else {
      setSnapshot(null);
      setError(failureMessage(reply.ok ? 'UNAVAILABLE' : reply.code));
    }
  }, [view]);
  useEffect(() => {
    void refresh();
    const refreshOnFocus = () => {
      void refresh();
    };
    // A blocked view consumes a one-use intercept ticket; a refocus is not a new navigation.
    if (view !== 'BLOCKED_VIEW') window.addEventListener('focus', refreshOnFocus);
    const timer =
      view !== 'BLOCKED_VIEW'
        ? window.setInterval(() => {
            if (document.visibilityState === 'visible') void refresh();
          }, 5000)
        : undefined;
    return () => {
      ++generation.current;
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshOnFocus);
    };
  }, [refresh, view]);

  async function act(command: ExtensionCommand) {
    if (sending.current) return false;
    const id = ++generation.current;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      const reply = await request(command);
      if (generation.current !== id) return false;
      if (reply.ok && matches(reply.snapshot, view)) setSnapshot(reply.snapshot);
      else setError(failureMessage(reply.ok ? 'UNAVAILABLE' : reply.code));
      return reply.ok && matches(reply.snapshot, view);
    } finally {
      sending.current = false;
      if (generation.current === id) setBusy(false);
    }
  }
  return { snapshot, error, busy, act, refresh };
}

type Surface = ReturnType<typeof useSurface>;
export function Frame({
  title,
  state,
  children,
}: {
  title: MessageKey;
  state: Surface;
  children: ReactNode;
}) {
  return (
    <main aria-busy={state.busy}>
      <header>
        <span className="brand">
          <Icon name="target-arrow" />
          {message('extensionName')}
        </span>
        <h1>{message(title)}</h1>
      </header>
      {state.error && <p role="alert">{message(state.error)}</p>}
      {!state.snapshot && !state.error && <p role="status">{message('loading')}</p>}
      {!state.snapshot && state.error && (
        <Button onClick={() => void state.refresh()}>{message('retry')}</Button>
      )}
      {state.snapshot && children}
    </main>
  );
}
