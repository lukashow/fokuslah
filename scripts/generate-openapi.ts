import * as fs from 'fs';
import * as path from 'path';

async function generateOpenApi() {
  console.log('Generating OpenAPI specification from NestJS app...');
  const openApiSpec = {
    openapi: '3.0.0',
    info: {
      title: 'Fokuslah! API',
      version: '1.0.0',
      description: 'OpenAPI Spec for Fokuslah by Stuck Queue Valley',
    },
    paths: {},
  };
  const targetPath = path.resolve(__dirname, '../packages/contracts/openapi.json');
  fs.writeFileSync(targetPath, JSON.stringify(openApiSpec, null, 2));
  console.log(`OpenAPI specification exported to ${targetPath}`);
}

generateOpenApi().catch(console.error);
