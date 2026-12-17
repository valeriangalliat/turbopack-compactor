# Turbopack Compactor [![npm version](https://img.shields.io/npm/v/turbopack-compactor?style=flat-square)](https://www.npmjs.org/package/turbopack-compactor)

Compact the [Turbopack](https://nextjs.org/docs/app/api-reference/turbopack)
filesystem cache after a Next.js build. Handy when your CI provider throws
away the whole cache if it gets too big.

```sh
next build && turbopack-compactor --threshold 5GB
```

Turbopack can keep older versions of the same record in different files.
This tool asks Turbopack’s storage engine to merge those files on a copy
of the cache. It checks the result and swaps it in if it saved space.

## Install

```sh
npm install turbopack-compactor
```

## Usage

```sh
turbopack-compactor [--threshold 5GB] [cache directory]
```

The default directory is `.next/cache/turbopack`. Run it **after** the build,
with no other process using the cache. Allow twice the cache size in free
disk space for the copy and rewrite.

By default, the compactor runs on every build. With `--threshold 5GB`, it
skips caches under 5 GB. You can also specify the threshold in bytes, KB or MB.

The threshold applies to the cache size on disk before compression. Compaction
doesn't evict live records or guarantee the archive will fit.

## Compatibility

Linux x64 and the Next.js 16.4.6 cache format (`v16.4.6-54b876b6`) for now.
Missing, ambiguous or unsupported caches are skipped. Invalid arguments and
compaction errors exit with a nonzero status.

## Build

Run `pnpm install`, then `pnpm check` and `pnpm test`. Use `pnpm format` for
JavaScript and `cargo fmt` for Rust (install with `rustup component add rustfmt`).

To build the package on Linux x64, install Node.js, pnpm and rustup, then run:

```sh
pnpm pack
```

The archive includes the executable. Only the machine building it needs Rust.
