import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Repairs text that PowerShell 5.1's `Set-Content -Encoding UTF8` damaged.
 *
 * Observed failure mode on this machine: multi-byte characters were re-encoded
 * through Windows-1252, so "—" (UTF-8  E2 80 94) became  'â' + 0x80 + 0x94, and
 * "👏" (F0 9F 91 8F) became 'ð' + 'Ÿ' + '‘' + 0xC2 + 0x8F. The byte values are
 * stored as U+00E2/U+00C2/U+00F0 + their cp1252 characters, so the original
 * bytes can be rebuilt exactly.
 *
 * Two passes handle the two shapes we saw:
 *   1. lead + continuation characters  -> rebuild the UTF-8 sequence;
 *   2. a continuation character whose lead byte was dropped ("—" -> U+0097).
 *
 * The functions are idempotent: clean text has no U+00E2 / U+00C2 / U+00F0
 * leaders and no C1 characters, so a second run changes nothing.
 *
 * Usage:
 *   node scripts/repair-encoding.mjs --check          # report only (exit 1 if dirty)
 *   node scripts/repair-encoding.mjs --write <paths…> # repair the given files
 */

const CONTINUATION = {
  '\u20AC': 0x80, '\u201A': 0x82, '\u0192': 0x83, '\u201E': 0x84, '\u2026': 0x85,
  '\u2020': 0x86, '\u2021': 0x87, '\u02C6': 0x88, '\u2030': 0x89, '\u0160': 0x8A,
  '\u2039': 0x8B, '\u0152': 0x8C, '\u017D': 0x8E, '\u2018': 0x91, '\u2019': 0x92,
  '\u201C': 0x93, '\u201D': 0x94, '\u2022': 0x95, '\u2013': 0x96, '\u2014': 0x97,
  '\u02DC': 0x98, '\u2122': 0x99, '\u0161': 0x9A, '\u203A': 0x9B, '\u0153': 0x9C,
  '\u017E': 0x9E, '\u0178': 0x9F,
};

/** Bare C1 characters whose lead byte was lost, mapped back to their character. */
const BARE_CONTINUATION = Object.fromEntries(
  Object.entries(CONTINUATION).map(([character, byte]) => [String.fromCharCode(byte), character]),
);

function continuationByte(character) {
  const code = character.codePointAt(0);
  if (code >= 0x80 && code <= 0xBF) return code;
  return CONTINUATION[character] ?? null;
}

/** Pass 1: rebuild sequences that still have their lead byte. */
function rebuildSequences(text) {
  const out = [];
  let repaired = 0;
  for (let index = 0; index < text.length;) {
    const character = text[index];
    const code = character.codePointAt(0);
    if (code === 0xC2 || code === 0xE1 || code === 0xE2 || code === 0xF0) {
      const expected = code === 0xC2 ? 2 : code === 0xF0 ? 4 : 3;
      const bytes = [code];
      let cursor = index + 1;
      while (cursor < text.length && bytes.length < expected) {
        const next = continuationByte(text[cursor]);
        if (next === null) break;
        bytes.push(next);
        cursor += 1;
      }
      if (bytes.length === expected) {
        const decoded = Buffer.from(bytes).toString('utf8');
        if (!decoded.includes('\uFFFD')) {
          out.push(decoded);
          repaired += 1;
          index = cursor;
          continue;
        }
      }
    }
    out.push(character);
    index += 1;
  }
  return { text: out.join(''), repaired };
}

/** Pass 2: restore characters whose lead byte was dropped. */
function rebuildBare(text) {
  let repaired = 0;
  let out = '';
  for (const character of text) {
    const replacement = BARE_CONTINUATION[character];
    if (replacement !== undefined) { out += replacement; repaired += 1; }
    else out += character;
  }
  return { text: out, repaired };
}

export function repairText(text) {
  const first = rebuildSequences(text);
  const second = rebuildBare(first.text);
  return { text: second.text, repaired: first.repaired + second.repaired };
}

export function isDamaged(text) {
  return /[\u0080-\u009f]|â€|Ã¢|ðŸ/.test(text);
}

const ROOTS = ['frontend/src', 'backend/src', 'backend/migrations', 'backend/scripts', 'backend/tests', 'docs', 'frontend/e2e'];
const SKIP = /(^|\\)(node_modules|dist|\.qa|\.andromity|playwright-report|test-results)(\\|$)/;
const walk = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const path = join(directory, entry.name);
  if (SKIP.test(path)) return [];
  return entry.isDirectory() ? walk(path) : (/\.(ts|tsx|mjs|js|sql|md|json|toml|css|ps1|example)$/.test(entry.name) ? [path] : []);
});

const isMain = process.argv[1]?.endsWith('repair-encoding.mjs');
if (isMain) {
  const mode = process.argv.includes('--write') ? 'write' : 'check';
  const explicit = process.argv.slice(2).filter((argument) => !argument.startsWith('--'));
  const files = explicit.length ? explicit : ROOTS.flatMap(walk);
  let dirty = 0;
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    if (!isDamaged(text)) continue;
    dirty += 1;
    if (mode === 'write') {
      const { text: fixed, repaired } = repairText(text);
      writeFileSync(file, fixed, 'utf8');
      console.log(`repaired ${String(repaired).padStart(3)} sequence(s)  ${file}`);
    } else {
      console.log(`DAMAGED  ${file}`);
    }
  }
  console.log(`\n${files.length} file(s) checked, ${dirty} damaged`);
  if (mode === 'check' && dirty > 0) process.exitCode = 1;
}
