#!/usr/bin/env node

import { execFileSync } from 'node:child_process'
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statfsSync,
} from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const usage = 'Usage: turbopack-compactor [--threshold 5GB] [cache directory]'
const binary = fileURLToPath(
  new URL('./target/release/turbopack-compactor', import.meta.url),
)

function bytes(value) {
  const match = /^(\d+(?:\.\d+)?)(B|KB|MB|GB)?$/i.exec(value)
  if (match) {
    const unit = (match[2] || 'B').toUpperCase()
    const size = Math.ceil(
      Number(match[1]) * { B: 1, KB: 1e3, MB: 1e6, GB: 1e9 }[unit],
    )
    if (Number.isSafeInteger(size)) return size
  }
  throw new Error(`Invalid threshold: ${value}. Use bytes, KB, MB or GB.`)
}

function size(dir) {
  let total = 0
  for (const name of readdirSync(dir)) {
    const entry = lstatSync(join(dir, name))
    if (!entry.isFile()) throw new Error(`Unexpected cache entry: ${name}`)
    total += entry.size
  }
  return total
}

function main() {
  const { values, positionals } = parseArgs({
    options: {
      threshold: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
    allowPositionals: true,
  })
  if (values.help) return usage
  if (positionals.length > 1) throw new Error(usage)

  const [root = '.next/cache/turbopack'] = positionals
  const threshold = bytes(values.threshold ?? '0')
  if (!existsSync(root)) return 'No Turbopack cache found.'

  const dirs = readdirSync(root, { withFileTypes: true }).filter((entry) =>
    entry.isDirectory(),
  )
  if (dirs.length !== 1) return 'Expected one cache version, skipping.'

  const version = dirs[0].name
  if (version !== 'v16.4.6-54b876b6')
    return `Unsupported cache version ${version}, skipping.`

  const db = join(root, version)
  if (!existsSync(join(db, 'CURRENT'))) return 'No committed cache found.'
  const before = size(db)
  if (before < threshold) return `Below threshold (${before} bytes), skipping.`
  if (process.platform !== 'linux' || process.arch !== 'x64')
    return 'Requires Linux x64, skipping.'

  // Allow space for the working copy and its rewritten tables.
  const { bavail, bsize } = statfsSync(root)
  if (bavail * bsize < 2 * before)
    return 'Not enough free disk space, skipping.'

  const work = mkdtempSync(join(root, '.compact-'))
  try {
    execFileSync(binary, [db, join(work, 'db')], { stdio: 'inherit' })
    return `Turbopack cache: ${before} → ${size(db)} bytes`
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

try {
  console.log(main())
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
