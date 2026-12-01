import { createHmac } from 'node:crypto';

/** Domain-separated subkey independent of access-token signing. Shared across replicas
 * of one deployment; key rotation invalidates old evidence without storing any digest. */
export function screenEvidenceSigner(secret: string) {
  const key = createHmac('sha256', secret).update('fokuslah:screen:evidence-revision:v1').digest();
  return (state: readonly unknown[]): string =>
    createHmac('sha256', key).update(JSON.stringify(state)).digest('base64url');
}
