import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

function fixture(t, version = 'v16.4.6-54b876b6') {
  const cwd = mkdtempSync(join(tmpdir(), 'turbopack-compactor-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))

  const root = join(cwd, '.next/cache/turbopack')
  const bin = join(cwd, 'target/release')
  mkdirSync(join(root, version), { recursive: true })
  writeFileSync(join(root, version, 'CURRENT'), 'x'.repeat(1000))
  mkdirSync(bin, { recursive: true })
  copyFileSync('cli.js', join(cwd, 'cli.mjs'))
  writeFileSync(
    join(bin, 'turbopack-compactor'),
    '#!/bin/sh\necho compacting\nexit 1\n',
    { mode: 0o755 },
  )

  const run = (...args) =>
    spawnSync(process.execPath, ['cli.mjs', ...args], { cwd, encoding: 'utf8' })
  return { run, root, version }
}

test('skips smaller caches', (t) => {
  const { run, root } = fixture(t)
  assert.match(run('--threshold', '5GB').stdout, /Below threshold/)
  assert.match(run(root, '--threshold=1.01kb').stdout, /Below threshold/)
})

test('rejects invalid thresholds', (t) => {
  const { run } = fixture(t)
  for (const value of ['-1', '5GiB', '5GBx', 'NaN']) {
    assert.equal(run(`--threshold=${value}`).status, 1)
  }
})

test('leaves unknown cache versions alone', (t) => {
  const { run } = fixture(t, 'v99.0.0-deadbeef')
  const result = run()
  assert.equal(result.status, 0)
  assert.match(result.stdout, /Unsupported cache version/)
})

test('skips missing and ambiguous caches', (t) => {
  const { run, root } = fixture(t)
  assert.match(run('missing').stdout, /No Turbopack cache/)
  mkdirSync(join(root, 'other'))
  assert.match(run().stdout, /Expected one cache version/)
})

test('compacts at the threshold or without one and cleans up on failure', {
  skip: process.platform !== 'linux' || process.arch !== 'x64',
}, (t) => {
  const { run, root, version } = fixture(t)
  for (const args of [[], ['--threshold', '1KB'], ['--threshold', '999']]) {
    const result = run(...args)
    assert.match(result.stdout, /compacting/)
    assert.equal(result.status, 1)
    assert.deepEqual(readdirSync(root), [version])
    assert.deepEqual(readdirSync(join(root, version)), ['CURRENT'])
  }
})
