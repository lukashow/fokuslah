import { expect, it } from 'vitest';
import { offlineDocument } from '../tests/fixtures/openapi';

it('documents bearer auth by default and explicitly public health operations', async () => {
  const doc = await offlineDocument();
  expect(doc.security).toEqual([{ bearer: [] }]);
  expect(doc.paths['/api/v1/health']?.get?.security).toEqual([]);
  expect(doc.paths['/api/v1/health/ready']?.get?.security).toEqual([]);
});
