import { QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { retainNewerPolicy } from './blocking-api';

it('a slower REST read cannot replace a newer pushed policy or reinstate an old unlock', async () => {
  const cache = new QueryClient(),
    key = ['blocking', 'owner', 'state'];
  let finish: (data: { version: number; unlock?: string }) => void = () => undefined;
  const read = cache.fetchQuery({
    queryKey: key,
    structuralSharing: retainNewerPolicy,
    queryFn: () =>
      new Promise<{ version: number; unlock?: string }>((resolve) => {
        finish = resolve;
      }),
  });
  cache.setQueryData(key, { version: 3 });
  finish({ version: 2, unlock: 'expired' });
  await read;
  expect(cache.getQueryData(key)).toEqual({ version: 3 });
  cache.clear();
});
