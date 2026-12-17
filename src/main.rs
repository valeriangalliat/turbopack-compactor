mod scheduler;

use std::{env, fs, path::Path};

use anyhow::{Context, Result, ensure};
use rustix::fs::{CWD, RenameFlags, renameat_with};
use turbo_persistence::{
    CompactConfig, Compression, DbConfig, FamilyConfig, FamilyKind, TurboPersistence,
    read_current_version, shard::ShardBits,
};

type Cache = TurboPersistence<scheduler::Pool, 4>;

// Match turbo-tasks-backend/src/database/key_value_database.rs in Next.js.
// TaskCache must keep distinct values that happen to have the same hash.
fn config() -> DbConfig<4> {
    use Compression::{Lz4, Zstd3};
    use FamilyKind::{MultiValue, SingleValue};

    let family = |name, kind, compression, bits| FamilyConfig {
        name,
        kind,
        compression,
        initial_shard_bits: ShardBits::new(bits),
    };

    DbConfig {
        family_configs: [
            family("Infra", SingleValue, Lz4, 0),
            family("TaskMeta", SingleValue, Lz4, 2),
            family("TaskData", SingleValue, Zstd3, 3),
            family("TaskCache", MultiValue, Lz4, 0),
        ],
        ..DbConfig::new()
    }
}

fn validate(path: &Path) -> Result<()> {
    let db = Cache::open_read_only_with_config(path.to_owned(), config())?;
    ensure!(!db.is_empty(), "empty cache after compaction");
    for index in db.meta_info()? {
        for table in index.entries {
            let file = path.join(format!("{:08}.sst", table.sequence_number));
            ensure!(
                fs::metadata(file)?.len() == table.sst_size,
                "invalid table size"
            );
        }
    }
    Ok(())
}

fn compact(source: &Path, copy: &Path) -> Result<()> {
    let version = read_current_version(source)?.context("missing CURRENT")?;
    fs::create_dir(copy)?;
    for entry in fs::read_dir(source)? {
        let entry = entry?;
        ensure!(entry.file_type()?.is_file(), "unexpected cache entry");
        fs::copy(entry.path(), copy.join(entry.file_name()))?;
    }

    let db = Cache::open_with_config(copy.to_owned(), config())?;
    let stats = db.compact(&CompactConfig::full())?;
    db.shutdown()?;
    drop(db);

    if !stats.is_some_and(|s| s.bytes_written < s.bytes_deleted) {
        return Ok(());
    }

    validate(copy)?;
    ensure!(
        read_current_version(source)? == Some(version),
        "cache changed during compaction"
    );

    // Swap in one operation. The caller cleans up the old cache at the scratch path.
    renameat_with(CWD, source, CWD, copy, RenameFlags::EXCHANGE)?;
    Ok(())
}

fn main() -> Result<()> {
    let args: Vec<_> = env::args_os().collect();
    ensure!(args.len() == 3, "expected a cache and a scratch path");
    compact(Path::new(&args[1]), Path::new(&args[2]))
}
