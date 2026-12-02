#!/usr/bin/env node
// Documentation consistency check for Fokuslah!
// Usage: node tools/lint/check-docs.mjs   (exit 1 on errors, warnings never fail)
// Checks: relative links, ADR references, rule/requirement ID definitions (duplicates)
// and references (undefined), and deprecated vocabulary (warnings).

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const SCAN_ROOTS = [
  'AGENTS.md',
  'DEVELOPER_GUIDELINES.md',
  'README.md',
  'docs',
  '.agents',
  '.opencode',
];
// Records and templates may mention proposed or historical IDs/terms.
const ID_EXCLUDED = [
  /^docs\/change-requests\//,
  /^docs\/spikes\//,
  /\/templates\//,
  /_template\.md$/,
];
const TERM_EXCLUDED = [
  /^docs\/product\//,
  /^docs\/business\/glossary\.md$/,
  /^docs\/CHANGELOG\.md$/,
  /^docs\/PROJECT_STATE\.md$/,
  /^docs\/change-requests\//,
  /^\.agents\/skills\/fokuslah-docs-audit\//,
  /^\.opencode\/skills\/fokuslah-docs-audit\//,
];
const DEPRECATED_TERMS = [
  [/\bAssessments?\b/g, 'Assessment → LargeTask'],
  [/\bPlanBlocks?\b|\bplan blocks?\b/gi, 'Plan Block → TaskBlock'],
  [/\bAvailabilitySlots?\b/g, 'AvailabilitySlot → AvailabilityWindow'],
  [/\bUnavailablePeriods?\b/g, 'UnavailablePeriod → busy CalendarEvent'],
  [/\bflow state\b/gi, 'Flow State → Focus/Productive Time'],
  [/\bblacklist\b/gi, 'blacklist → blocklist'],
];

// An ID is defined by a table row whose first cell is the ID, or by a heading ending in "(ID)".
const ID_DEF =
  /^\|\s*((?:BR|FR|AC)-[A-Z]+-\d+[a-z]?|(?:UL|NR|PRV)-\d+[a-z]?)\s*\||^#{2,6} .*\(((?:BR|FR|AC)-[A-Z]+-\d+[a-z]?)\)\s*$/;
const ID_REF = /\b(?:(?:BR|FR|AC)-[A-Z]+-\d+[a-z]?|(?:UL|NR|PRV)-\d+[a-z]?)\b/g;
const LINK = /\[[^\]]*\]\(([^)\s]+)\)/g;
const ADR_REF = /\bADRs? ((?:\d{4})(?:\s*(?:,|\/|and)\s*\d{4})*)/g;

function walk(path, out) {
  const abs = join(root, path);
  if (!existsSync(abs)) return;
  const st = statSync(abs);
  if (st.isDirectory()) {
    for (const entry of readdirSync(abs)) {
      if (entry === 'node_modules') continue;
      walk(join(path, entry), out);
    }
  } else if (path.endsWith('.md')) {
    out.push(path.split('\\').join('/'));
  }
}

function stripCode(text) {
  // Remove fenced blocks and inline code so examples are not checked.
  return text
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length));
}

const files = [];
for (const r of SCAN_ROOTS) walk(r, files);

const errors = [];
const warnings = [];
const definitions = new Map();
const references = [];
const adrNumbers = new Set(
  existsSync(join(root, 'docs/adr'))
    ? readdirSync(join(root, 'docs/adr'))
        .map((f) => f.slice(0, 4))
        .filter((n) => /^\d{4}$/.test(n))
    : [],
);

for (const file of files) {
  const raw = readFileSync(join(root, file), 'utf8');
  const lines = raw.split('\n');
  const plainLines = stripCode(raw).split('\n');
  const idExcluded = ID_EXCLUDED.some((re) => re.test(file));
  const termExcluded = TERM_EXCLUDED.some((re) => re.test(file));
  let inFence = false;

  lines.forEach((line, i) => {
    const loc = `${file}:${i + 1}`;
    if (line.trimStart().startsWith('```')) inFence = !inFence;
    const plain = plainLines[i] ?? '';

    if (!inFence) {
      for (const m of line.matchAll(LINK)) {
        const target = m[1];
        if (/^(https?:|mailto:|#|skill:)/.test(target)) continue;
        const path = target.split('#')[0];
        if (!path) continue;
        if (!existsSync(resolve(join(root, dirname(file)), path)))
          errors.push(`${loc} broken link → ${target}`);
      }
    }

    for (const m of plain.matchAll(ADR_REF)) {
      for (const n of m[1].match(/\d{4}/g)) {
        if (!adrNumbers.has(n)) errors.push(`${loc} reference to missing ADR ${n}`);
      }
    }

    if (!idExcluded) {
      const def = line.match(ID_DEF);
      if (def) {
        const id = def[1] ?? def[2];
        if (definitions.has(id))
          errors.push(`${loc} duplicate definition of ${id} (first at ${definitions.get(id)})`);
        else definitions.set(id, loc);
      }
      for (const m of plain.matchAll(ID_REF)) references.push([m[0], loc]);
    }

    if (!termExcluded) {
      for (const [re, hint] of DEPRECATED_TERMS) {
        re.lastIndex = 0;
        if (re.test(plain)) warnings.push(`${loc} deprecated term (${hint})`);
      }
    }
  });
}

for (const [id, loc] of references) {
  if (!definitions.has(id)) errors.push(`${loc} reference to undefined ${id}`);
}

for (const w of warnings) console.warn(`warn  ${w}`);
for (const e of errors) console.error(`error ${e}`);
console.log(
  `\nChecked ${files.length} files, ${definitions.size} IDs defined, ${references.length} ID references: ` +
    `${errors.length} error(s), ${warnings.length} warning(s).`,
);
process.exit(errors.length > 0 ? 1 : 0);
