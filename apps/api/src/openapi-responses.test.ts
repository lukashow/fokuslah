import { clientToServerEvents, serverToClientEvents } from '@fokuslah/contracts';
import { expect, it } from 'vitest';
import { offlineDocument } from '../tests/fixtures/openapi';

it('documents the real readiness response and catalog error, not scaffold payloads', async () => {
  const doc = await offlineDocument();
  const operation = doc.paths['/api/v1/health/ready']?.get;
  expect(operation?.operationId).toBe('health_ready');
  expect(operation?.responses['200']).toHaveProperty('content.application/json.schema');
  expect(operation?.responses['500']).toHaveProperty('content.application/json.schema');
});

it('exports every registered socket payload with its original event name for generated clients', async () => {
  const components = (await offlineDocument()).components?.schemas ?? {};
  const events = Object.keys({ ...serverToClientEvents, ...clientToServerEvents }).sort();
  const marked = Object.values(components).flatMap((schema) =>
    'x-fokuslah-realtime' in schema ? [schema['x-fokuslah-realtime']] : [],
  );
  expect(marked.sort()).toEqual(events);
  expect(components.RealtimeSessionUpdated).toMatchObject({
    'x-fokuslah-realtime': 'session:updated',
  });
});
