import { pathToFileURL } from 'node:url';
import openapiTS, { astToString, COMMENT_HEADER } from 'openapi-typescript';
import { contractFile, sdkTypesFile, writeGenerated } from './codegen-output';

/** The checked-in contract is the only input; Kotlin generation belongs to Gradle. */
export async function generateSdk(input = contractFile, output = sdkTypesFile): Promise<void> {
  const ast = await openapiTS(pathToFileURL(input));
  await writeGenerated(output, COMMENT_HEADER + astToString(ast));
}

if (require.main === module) {
  void generateSdk().catch(() => {
    process.stderr.write('TypeScript SDK generation failed. Check the local OpenAPI contract.\n');
    process.exitCode = 1;
  });
}
