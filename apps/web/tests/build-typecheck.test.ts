import { dirname, resolve } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';

function projectFiles(name: string) {
  const configPath = resolve(process.cwd(), name);
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  expect(config.error, name).toBeUndefined();
  return ts.parseJsonConfigFileContent(config.config, ts.sys, dirname(configPath)).fileNames;
}

it('regression: production typechecking retains application code without cross-app e2e fixtures', () => {
  const fixture = resolve('tests/e2e/fixtures/password-owner.ts');
  const appRoute = resolve('app/[locale]/(firebase-document)/login/page.tsx');
  const build = projectFiles('tsconfig.build.json');
  const workspace = projectFiles('tsconfig.json');

  const normalize = (files: string[]) => files.map((file) => resolve(file));
  expect(normalize(build)).toContain(appRoute);
  expect(normalize(build)).not.toContain(fixture);
  expect(normalize(workspace)).toContain(fixture);
});
