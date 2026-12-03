import { clientToServerEvents, serverToClientEvents } from '@fokuslah/contracts';
import { expect, it } from 'vitest';
import { offlineDocument } from '../tests/fixtures/openapi';

it('describes the JPEG part in OpenAPI 3.0 without JSON Schema 3.1 encoding keywords', async () => {
  const doc = await offlineDocument();
  const part = doc.components?.schemas?.ScreenMultipartDto;
  expect(part).toMatchObject({ properties: { image: { type: 'string', format: 'binary' } } });
  expect(part).not.toHaveProperty('properties.image.contentEncoding');
  expect(part).not.toHaveProperty('properties.image.contentMediaType');
  expect(doc.paths['/api/v1/screen-checks']?.post?.requestBody).toMatchObject({
    content: { 'multipart/form-data': { encoding: { image: { contentType: 'image/jpeg' } } } },
  });
});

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

it('flattens integer literal anyOf unions to integer enums for Kotlin SDK compilation', async () => {
  const extend = (await offlineDocument()).components?.schemas?.ExtendFocusSessionDto;
  expect(extend).toMatchObject({
    properties: { minutes: { type: 'integer', enum: [5, 10, 15] } },
  });
  expect(extend).not.toHaveProperty('properties.minutes.anyOf');
});

it('marks 64-bit integer timestamps as int64 so Kotlin SDK emits Long', async () => {
  const signal = (await offlineDocument()).components?.schemas?.RealtimeCompanionSignal;
  expect(signal).toMatchObject({
    properties: { at: { type: 'integer', format: 'int64' } },
  });
});
