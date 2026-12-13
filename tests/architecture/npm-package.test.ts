// What `npm publish` ships. The npm name "skill-check" belongs to an unrelated project (and npm
// refuses look-alikes such as "skillcheck"), so this one is published under the author's scope as
// "@louis8408/skill-check"; the command is still `skill-check`. The package holds only the CLI:
// the prebuilt bundle, its entry point and the legal files, never sources or tests.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..', '..');

interface PackageJson {
  readonly name: string;
  readonly version: string;
  readonly bin: Record<string, string>;
  readonly repository?: { readonly url?: string };
  readonly publishConfig?: { readonly access?: string; readonly provenance?: boolean };
}

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as PackageJson;

/** npm's own CLI script, run with this Node binary rather than looked up on PATH. */
function npmCli(): string {
  const nodeDir = dirname(process.execPath);
  const candidates = [
    process.env.npm_execpath,
    join(nodeDir, 'node_modules', 'npm', 'bin', 'npm-cli.js'), // Windows
    join(nodeDir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'), // Linux, macOS
  ];
  const found = candidates.find((path) => path?.endsWith('npm-cli.js') && existsSync(path));
  if (!found) throw new Error('npm-cli.js not found next to this Node binary');
  return found;
}

function packedFiles(): string[] {
  const out = execFileSync(process.execPath, [npmCli(), 'pack', '--dry-run', '--json', '--ignore-scripts'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  const [result] = JSON.parse(out) as [{ files: { path: string }[] }];
  return result.files.map((file) => file.path.replaceAll('\\', '/')).sort((a, b) => a.localeCompare(b));
}

describe('npm package', () => {
  it('is published as "@louis8408/skill-check", publicly and with provenance', () => {
    expect(pkg.name).toBe('@louis8408/skill-check');
    expect(pkg.publishConfig).toEqual({ access: 'public', provenance: true });
  });

  it('points at this repository, which provenance checks against the publishing workflow', () => {
    expect(pkg.repository?.url).toBe('git+https://github.com/louis8408/skill-check.git');
  });

  it('runs as `skill-check`, the unscoped package name that npx picks, from an entry point that exists', () => {
    expect(pkg.bin).toEqual({ 'skill-check': 'bin/skill-check.mjs' });
    expect(existsSync(join(ROOT, 'bin', 'skill-check.mjs'))).toBe(true);
  });

  it('ships the bundle, its entry point and the legal files, and nothing else', () => {
    const expected = [
      'CONVENTION.md',
      'LICENSE',
      'NOTICE',
      'README.md',
      'bin/skill-check.mjs',
      'package.json',
      'plugin/LICENSE',
      'plugin/NOTICE',
      'plugin/dist/cli.js',
    ];
    expect(packedFiles()).toEqual(expected.toSorted((a, b) => a.localeCompare(b)));
  }, 60_000);
});
