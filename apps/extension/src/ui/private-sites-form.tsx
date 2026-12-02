import { ExtensionPrivateSitesSchema } from '@fokuslah/schemas';
import { Button } from '@fokuslah/ui';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { browser } from 'wxt/browser';
import { request, type Reply } from '../shared/messages';
import { message } from './i18n';

type Sites = NonNullable<Extract<Reply, { ok: true }>['privateSites']>;
type Problem =
  'privateSitesError' | 'privateSitesInvalid' | 'privateSitesDuplicate' | 'privateSitesConflict';

export function PrivateSitesForm() {
  const [sites, setSites] = useState<Sites | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<Problem | null>(null);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const pending = useRef(false);

  const reload = useCallback(async (problem: Problem | null = null) => {
    const active = ++generation.current;
    pending.current = false;
    setSaving(false);
    setSites(null);
    setDraft('');
    setError(problem);
    const reply = await request({ type: 'PRIVATE_SITES_READ' });
    if (active !== generation.current) return;
    if (reply.ok && reply.privateSites) setSites(reply.privateSites);
    else setError('privateSitesError');
  }, []);

  useEffect(() => {
    const changed = (keys: Record<string, unknown>, area: string) => {
      // Never inspect identity/token values. Discard stale account views and pending replies.
      if (area === 'local' && Object.hasOwn(keys, 'fokuslah.auth.identity')) void reload();
    };
    browser.storage.onChanged.addListener(changed);
    void reload();
    return () => {
      ++generation.current;
      browser.storage.onChanged.removeListener(changed);
    };
  }, [reload]);

  async function persist(domains: string[], clearDraft: boolean) {
    if (!sites || pending.current) return;
    pending.current = true;
    const active = generation.current;
    setSaving(true);
    setError(null);
    const reply = await request({ type: 'PRIVATE_SITES', revision: sites.revision, domains });
    if (active !== generation.current) return;
    if (!reply.ok || !reply.privateSites) {
      // A rejected revision or lost response must never replay an old list over a newer one.
      await reload(
        !reply.ok && reply.code === 'CONFLICT' ? 'privateSitesConflict' : 'privateSitesError',
      );
      return;
    }
    setSites(reply.privateSites);
    if (clearDraft) setDraft('');
    pending.current = false;
    setSaving(false);
    input.current?.focus();
  }

  function add(event: FormEvent) {
    event.preventDefault();
    if (!sites || pending.current) return;
    const domain = draft.trim().toLowerCase();
    if (!ExtensionPrivateSitesSchema.safeParse([domain]).success)
      return setError('privateSitesInvalid');
    if (sites.domains.includes(domain)) return setError('privateSitesDuplicate');
    void persist([...sites.domains, domain], true);
  }

  const invalid = error === 'privateSitesInvalid' || error === 'privateSitesDuplicate';
  return (
    <section className="card" aria-labelledby="private-sites-title">
      <h2 id="private-sites-title">{message('privateSitesTitle')}</h2>
      <p id="private-sites-help">{message('privateSitesInfo')}</p>
      <form onSubmit={add}>
        <label htmlFor="private-site">{message('privateSiteLabel')}</label>
        <input
          id="private-site"
          ref={input}
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="example.com"
          value={draft}
          disabled={!sites}
          readOnly={saving}
          aria-invalid={invalid}
          aria-describedby={
            invalid ? 'private-sites-help private-sites-error' : 'private-sites-help'
          }
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
          }}
        />
        <Button type="submit" disabled={!sites || saving || !draft.trim()}>
          {message('privateSiteAdd')}
        </Button>
      </form>
      {error && (
        <p id="private-sites-error" role="alert">
          {message(error)}
        </p>
      )}
      {!sites &&
        (error ? (
          <Button type="button" onClick={() => void reload()}>
            {message('retry')}
          </Button>
        ) : (
          <p role="status">{message('loading')}</p>
        ))}
      {sites &&
        (sites.domains.length ? (
          <ul className="private-sites-list" aria-labelledby="private-sites-title">
            {sites.domains.map((domain) => (
              <li key={domain}>
                <bdi>{domain}</bdi>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() =>
                    void persist(
                      sites.domains.filter((d) => d !== domain),
                      false,
                    )
                  }
                >
                  {message('privateSiteRemove')}
                  <span className="sr-only"> {domain}</span>
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p>{message('privateSitesEmpty')}</p>
        ))}
    </section>
  );
}
