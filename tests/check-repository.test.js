import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const scriptsDirectory = fileURLToPath(new URL('../scripts', import.meta.url));
// Ignore the developer's global git config (for example a global excludes file) so results are reproducible.
const isolatedGitEnvironment = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };

const lintInRepository = (repository) =>
  spawnSync(
    'python3',
    ['-c', 'import sys; sys.path.insert(0, sys.argv[2]); import pathlib, check_repository as c; c.lint(pathlib.Path(sys.argv[1]))', repository, scriptsDirectory],
    { encoding: 'utf8', env: isolatedGitEnvironment },
  );

describe('repository text lint', () => {
  let repository;

  beforeEach(() => {
    repository = mkdtempSync(path.join(tmpdir(), 'lint-'));
    execFileSync('git', ['init', '-q'], { cwd: repository, env: isolatedGitEnvironment });
    mkdirSync(path.join(repository, 'public'));
  });

  afterEach(() => rmSync(repository, { recursive: true, force: true }));

  it('skips binary files that contain NUL bytes', () => {
    writeFileSync(path.join(repository, 'public/icon.png'), Buffer.from([0x89, 0x50, 0x00, 0xff]));
    expect(lintInRepository(repository).status).toBe(0);
  });

  it('reports a text file that is not valid UTF-8', () => {
    writeFileSync(path.join(repository, 'notes.md'), Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x0a]));
    const outcome = lintInRepository(repository);
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('notes.md: not valid UTF-8');
  });

  it('still reports a missing final newline in a text file', () => {
    writeFileSync(path.join(repository, 'notes.md'), 'no newline');
    expect(lintInRepository(repository).stderr).toContain('notes.md: missing final newline');
  });
});
