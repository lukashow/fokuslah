const path = require('node:path');

/**
 * Minimal TypeScript resolver for eslint-plugin-import-x.
 *
 * It uses the TypeScript compiler API (already a dev dependency) instead of
 * adding a separate resolver package. This keeps `import-x/no-cycle` working
 * for extensionless TypeScript imports across workspace packages.
 */
const ts = require('typescript');

exports.interfaceVersion = 2;

exports.resolve = function resolveModule(source, file) {
  if (!file) {
    return { found: false };
  }

  const result = ts.resolveModuleName(
    source,
    file,
    {
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      allowJs: true,
      jsx: ts.JsxEmit.Preserve,
    },
    ts.sys,
  );

  if (result.resolvedModule) {
    return { found: true, path: result.resolvedModule.resolvedFileName };
  }

  return { found: false };
};

exports.resolverPath = path.resolve(__dirname, 'resolver.js');
