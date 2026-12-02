import { Button } from '@fokuslah/ui';
import { useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import { request } from '../shared/messages';
import { message } from './i18n';

export function PrivateSitesForm() {
  const [version, setVersion] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    const reload = () => {
      const active = ++generation.current;
      setVersion(null);
      setValue('');
      setSaving(false);
      void request({ type: 'PRIVATE_SITES_READ' }).then((reply) => {
        if (active !== generation.current) return;
        if (reply.ok && reply.privateSites) {
          setVersion(reply.privateSites.revision);
          setValue(reply.privateSites.domains.join('\n'));
        } else setError(true);
      });
    };
    const changed = (keys: Record<string, unknown>, area: string) => {
      // Check key presence only. This component never reads tokens or the cached identity.
      if (area === 'local' && Object.hasOwn(keys, 'fokuslah.auth.identity')) reload();
    };
    reload();
    browser.storage.onChanged.addListener(changed);
    return () => {
      ++generation.current;
      browser.storage.onChanged.removeListener(changed);
    };
  }, []);
  async function save() {
    if (!version || saving) return;
    const active = generation.current;
    setSaving(true);
    try {
      const reply = await request({
        type: 'PRIVATE_SITES',
        revision: version,
        domains: value
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean),
      });
      if (active !== generation.current) return;
      if (reply.ok && reply.privateSites) {
        setVersion(reply.privateSites.revision);
        setValue(reply.privateSites.domains.join('\n'));
        setError(false);
      } else setError(true);
    } finally {
      if (active === generation.current) setSaving(false);
    }
  }
  return (
    <section className="card">
      <h2>{message('privateSitesTitle')}</h2>
      <label htmlFor="private-sites">{message('privateSitesInfo')}</label>
      <textarea
        id="private-sites"
        autoComplete="off"
        spellCheck={false}
        value={value}
        disabled={!version || saving}
        onChange={(e) => setValue(e.target.value)}
      />
      <Button disabled={!version || saving} onClick={() => void save()}>
        {message('privateSitesSave')}
      </Button>
      {error && <p role="alert">{message('privateSitesError')}</p>}
    </section>
  );
}
