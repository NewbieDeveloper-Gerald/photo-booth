import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SHARED_DIRECTORY = path.join(import.meta.dirname);
const FEATURES_DIRECTORY = path.join(import.meta.dirname, '..', 'features');
const NODE_ONLY_IMPORTS = /from '(node:[^']+|fs|path|crypto|os|http|better-sqlite3|electron)'/;
const RENDERER_ONLY_IMPORTS = /from '(react|react-dom|[^']*shared\/dom\/[^']*)'/;
const UPWARD_FEATURE_IMPORTS = /from '[^']*features\//;

function importedSpecifiers(file: string): string[] {
  const source = fs.readFileSync(file, 'utf8');
  return [...source.matchAll(/from '([^']+)'/g)].map((match) => match[1]!);
}

/** Collects every file reachable from an entry point through local imports, without running it. */
function reachableFiles(entry: string): string[] {
  const seen = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file) || !fs.existsSync(file)) continue;
    seen.add(file);
    for (const specifier of importedSpecifiers(file)) {
      if (!specifier.startsWith('.')) continue;
      // Strip NodeNext `.js` suffix so local TypeScript sources are followed reliably.
      const normalized = specifier.replace(/\.js$/, '');
      const resolved = path.resolve(path.dirname(file), normalized);
      for (const candidate of [`${resolved}.ts`, `${resolved}.tsx`, path.join(resolved, 'index.ts')]) {
        if (fs.existsSync(candidate)) { queue.push(candidate); break; }
      }
    }
  }
  return [...seen];
}

function listTsFiles(directory: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) results.push(...listTsFiles(full));
    else if (/\.tsx?$/.test(entry.name) && !entry.name.includes('.test.')) results.push(full);
  }
  return results;
}

describe('environment boundaries', () => {
  const rendererBarrels = fs.readdirSync(FEATURES_DIRECTORY)
    .map((name) => path.join(FEATURES_DIRECTORY, name, 'index.ts'))
    .filter((barrel) => fs.existsSync(barrel));

  const nodeBarrels = fs.readdirSync(FEATURES_DIRECTORY)
    .map((name) => path.join(FEATURES_DIRECTORY, name, 'node.ts'))
    .filter((barrel) => fs.existsSync(barrel));

  it('finds the feature barrels it is meant to guard', () => {
    expect(rendererBarrels.length).toBeGreaterThanOrEqual(7);
    expect(nodeBarrels.length).toBeGreaterThanOrEqual(5);
  });

  it.each(rendererBarrels.map((barrel) => [path.relative(FEATURES_DIRECTORY, barrel), barrel] as const))(
    '%s stays free of main-process modules so it can be bundled for the renderer',
    (_name, barrel) => {
      const offenders = reachableFiles(barrel)
        .filter((file) => NODE_ONLY_IMPORTS.test(fs.readFileSync(file, 'utf8')))
        .map((file) => path.relative(FEATURES_DIRECTORY, file));
      expect(offenders).toEqual([]);
    },
  );

  it.each(nodeBarrels.map((barrel) => [path.relative(FEATURES_DIRECTORY, barrel), barrel] as const))(
    '%s stays free of renderer-only DOM helpers and React',
    (_name, barrel) => {
      const offenders = reachableFiles(barrel)
        .filter((file) => RENDERER_ONLY_IMPORTS.test(fs.readFileSync(file, 'utf8')))
        .map((file) => path.relative(FEATURES_DIRECTORY, file));
      expect(offenders).toEqual([]);
    },
  );

  it('keeps src/shared free of upward imports into src/features', () => {
    const offenders = listTsFiles(SHARED_DIRECTORY)
      .filter((file) => UPWARD_FEATURE_IMPORTS.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SHARED_DIRECTORY, file));
    expect(offenders).toEqual([]);
  });

  it('routes electron/ and src/renderer/ imports through feature barrels only', () => {
    const repoRoot = path.join(SHARED_DIRECTORY, '..', '..');
    const roots = [
      path.join(repoRoot, 'electron'),
      path.join(repoRoot, 'src', 'renderer'),
    ];
    const deepFeatureImport = /from '([^']*features\/[^']+)'/g;
    const validBarrel = /\/features\/[^/]+(?:\/(?:index|node)(?:\.js)?)?$/;
    const offenders: string[] = [];
    for (const root of roots) {
      for (const file of listTsFiles(root)) {
        const source = fs.readFileSync(file, 'utf8');
        for (const match of source.matchAll(deepFeatureImport)) {
          if (!validBarrel.test(match[1]!)) offenders.push(`${path.relative(repoRoot, file)} -> ${match[1]}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('enforces kebab-case for .ts, PascalCase for .tsx components, and useCamelCase for hooks', () => {
    const repoRoot = path.join(SHARED_DIRECTORY, '..', '..');
    const roots = [path.join(repoRoot, 'electron'), path.join(repoRoot, 'src')];
    const allowedExact = new Set(['main.tsx', 'electron.d.ts', 'test-setup.ts']);
    const offenders: string[] = [];
    for (const root of roots) {
      for (const file of listTsFiles(root)) {
        const name = path.basename(file);
        if (allowedExact.has(name)) continue;
        const inHooks = file.includes(`${path.sep}hooks${path.sep}`);
        const ok = inHooks
          ? /^use[A-Z][a-zA-Z0-9]*\.tsx?$/.test(name)
          : name.endsWith('.tsx')
            ? /^[A-Z][a-zA-Z0-9]*\.tsx$/.test(name)
            : /^[a-z0-9]+(?:-[a-z0-9]+)*\.ts$/.test(name);
        if (!ok) offenders.push(path.relative(repoRoot, file));
      }
    }
    expect(offenders).toEqual([]);
  });
});
