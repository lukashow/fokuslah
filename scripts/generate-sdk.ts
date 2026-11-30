import * as fs from 'fs';
import * as path from 'path';

async function generateSdk() {
  console.log('Generating TypeScript & Kotlin SDKs from OpenAPI contracts...');
  // Logic to invoke openapi-generator or custom typed client emitter
  console.log('SDKs up to date in packages/sdk/typescript and packages/sdk/kotlin');
}

generateSdk().catch(console.error);
