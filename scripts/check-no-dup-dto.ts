import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { workspace } from './codegen-output';

export interface CheckNoDupDtoOptions {
  openapiPath?: string;
  sdkModelDir?: string;
  androidMainDir?: string;
}

export interface CheckNoDupDtoResult {
  sdkModelCount: number;
  violations: string[];
}

const defaultOpenapiPath = resolve(workspace, 'packages/contracts/openapi.json');
const defaultSdkModelDir = resolve(
  workspace,
  'packages/sdk/kotlin/build/generated/openapi/src/main/kotlin/com/stuckqueuevalley/fokuslah/sdk/model',
);
const defaultAndroidMainDir = resolve(workspace, 'apps/android/app/src/main');

const classDeclRe =
  /^\s*(?:(?:public|internal|private|protected|sealed|open|abstract|final|inner|value|enum|annotation|data)\s+)*class\s+(\w+)/gm;
const serializableClassRe =
  /@(?:kotlinx\.serialization\.)?Serializable\b[\s\S]{0,160}?\bclass\s+(\w+)/g;
const retrofitHttpAnnotationRe = /@(?:retrofit2\.http\.)?(?:GET|POST|PUT|PATCH|DELETE|HEAD)\s*\(/;

type SchemaNode = Record<string, unknown>;

export function toKotlinModelName(schemaName: string): string {
  return schemaName
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');
}

function collectNestedOpenApiNames(
  parentKotlinName: string,
  node: unknown,
  out: Set<string>,
): void {
  if (!node || typeof node !== 'object') return;
  const schema = node as SchemaNode;

  const props = schema.properties;
  if (props && typeof props === 'object' && !Array.isArray(props)) {
    for (const [propKey, propSchema] of Object.entries(props as Record<string, unknown>)) {
      if (!propSchema || typeof propSchema !== 'object') continue;
      const propObj = propSchema as SchemaNode;
      const childName = parentKotlinName + toKotlinModelName(propKey);
      if (
        (propObj.type === 'object' && propObj.properties) ||
        Array.isArray(propObj.anyOf) ||
        Array.isArray(propObj.oneOf) ||
        Array.isArray(propObj.allOf)
      ) {
        out.add(childName);
      }
      collectNestedOpenApiNames(childName, propObj, out);
    }
  }

  if (schema.items && typeof schema.items === 'object') {
    const itemObj = schema.items as SchemaNode;
    const innerName = parentKotlinName + 'Inner';
    if (
      (itemObj.type === 'object' && itemObj.properties) ||
      Array.isArray(itemObj.anyOf) ||
      Array.isArray(itemObj.oneOf) ||
      Array.isArray(itemObj.allOf)
    ) {
      out.add(innerName);
    }
    collectNestedOpenApiNames(innerName, itemObj, out);
  }

  if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
    const valName = parentKotlinName + 'Value';
    const valObj = schema.additionalProperties as SchemaNode;
    if (
      (valObj.type === 'object' && valObj.properties) ||
      Array.isArray(valObj.anyOf) ||
      Array.isArray(valObj.oneOf) ||
      Array.isArray(valObj.allOf)
    ) {
      out.add(valName);
    }
    collectNestedOpenApiNames(valName, valObj, out);
  }

  for (const composite of ['anyOf', 'oneOf', 'allOf'] as const) {
    const branches = schema[composite];
    if (!Array.isArray(branches)) continue;
    for (const branch of branches) {
      collectNestedOpenApiNames(parentKotlinName, branch, out);
    }
  }
}

export function extractOpenApiModelNames(openapiPath: string): Set<string> {
  const raw = readFileSync(openapiPath, 'utf8');
  const parsed = JSON.parse(raw) as {
    components?: { schemas?: Record<string, unknown> };
  };
  const schemas = parsed.components?.schemas;
  if (!schemas || Object.keys(schemas).length === 0) {
    throw new Error(`No OpenAPI schemas found in ${openapiPath}`);
  }
  const names = new Set<string>();
  for (const [key, schema] of Object.entries(schemas)) {
    const kotlinName = toKotlinModelName(key);
    names.add(key);
    names.add(kotlinName);
    collectNestedOpenApiNames(kotlinName, schema, names);
  }
  return names;
}

function listKotlinFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const entries = readdirSync(dir, { recursive: true }) as unknown as string[];
  return entries.filter((entry) => entry.endsWith('.kt'));
}

export function extractKotlinClassNames(dir: string): Set<string> {
  const names = new Set<string>();
  for (const entry of listKotlinFiles(dir)) {
    const content = readFileSync(join(dir, entry), 'utf8');
    for (const match of content.matchAll(classDeclRe)) {
      names.add(match[1]);
    }
  }
  return names;
}

function isRemoteDataPath(relPath: string): boolean {
  return /(?:^|\/)data\//.test(relPath) && !/(?:^|\/)data\/local\//.test(relPath);
}

export function checkNoDupDto(options: CheckNoDupDtoOptions = {}): CheckNoDupDtoResult {
  const openapiPath = options.openapiPath ?? defaultOpenapiPath;
  const sdkModelDir = options.sdkModelDir ?? defaultSdkModelDir;
  const androidMainDir = options.androidMainDir ?? defaultAndroidMainDir;

  const sdkModels = extractOpenApiModelNames(openapiPath);
  for (const generatedName of extractKotlinClassNames(sdkModelDir)) {
    sdkModels.add(generatedName);
  }

  const violations: string[] = [];

  for (const entry of listKotlinFiles(androidMainDir)) {
    const fullPath = join(androidMainDir, entry);
    const relPath = relative(androidMainDir, fullPath).replaceAll('\\', '/');
    const content = readFileSync(fullPath, 'utf8');

    for (const match of content.matchAll(classDeclRe)) {
      const name = match[1];
      if (sdkModels.has(name)) {
        violations.push(`${relPath}: class ${name} duplicates generated SDK model`);
      }
    }

    if (isRemoteDataPath(relPath)) {
      for (const match of content.matchAll(serializableClassRe)) {
        violations.push(
          `${relPath}: hand-written @Serializable DTO ${match[1]} under data/ (use generated Kotlin SDK)`,
        );
      }
    }

    if (retrofitHttpAnnotationRe.test(content)) {
      violations.push(
        `${relPath}: hand-written Retrofit HTTP interface (use generated Kotlin SDK)`,
      );
    }
  }

  return {
    sdkModelCount: sdkModels.size,
    violations: [...new Set(violations)].sort(),
  };
}

if (require.main === module) {
  try {
    const result = checkNoDupDto();
    if (result.violations.length > 0) {
      process.stderr.write(
        'AC-AND-07 violation(s) detected:\n' +
          result.violations.map((v) => `  - ${v}`).join('\n') +
          '\n',
      );
      process.exitCode = 1;
    } else {
      process.stdout.write(
        `AC-AND-07: verified against ${result.sdkModelCount} SDK model names; no hand-written DTOs duplicate generated SDK models.\n`,
      );
    }
  } catch (err) {
    process.stderr.write(`AC-AND-07 check failed: ${String(err)}\n`);
    process.exitCode = 1;
  }
}
