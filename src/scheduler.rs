use rayon::prelude::*;
use turbo_persistence::ParallelScheduler;

#[derive(Clone, Default)]
pub struct Pool;

impl ParallelScheduler for Pool {
    fn block_in_place<R: Send>(&self, f: impl FnOnce() -> R + Send) -> R {
        f()
    }

    fn parallel_for_each<T: Sync>(&self, items: &[T], f: impl Fn(&T) + Send + Sync) {
        items.par_iter().for_each(f)
    }

    fn try_parallel_for_each<'a, T: Sync, E: Send + 'static>(
        &self,
        items: &'a [T],
        f: impl Fn(&'a T) -> Result<(), E> + Send + Sync,
    ) -> Result<(), E> {
        items.par_iter().try_for_each(f)
    }

    fn try_parallel_for_each_mut<'a, T: Send + Sync, E: Send + 'static>(
        &self,
        items: &'a mut [T],
        f: impl Fn(&'a mut T) -> Result<(), E> + Send + Sync,
    ) -> Result<(), E> {
        items.par_iter_mut().try_for_each(f)
    }

    fn try_parallel_for_each_owned<T: Send + Sync, E: Send + 'static>(
        &self,
        items: Vec<T>,
        f: impl Fn(T) -> Result<(), E> + Send + Sync,
    ) -> Result<(), E> {
        items.into_par_iter().try_for_each(f)
    }

    fn parallel_map_collect<'a, T: Sync, V: Send + Sync + 'a, R: FromIterator<V>>(
        &self,
        items: &'a [T],
        f: impl Fn(&'a T) -> V + Send + Sync,
    ) -> R {
        items
            .par_iter()
            .map(f)
            .collect::<Vec<_>>()
            .into_iter()
            .collect()
    }

    fn parallel_map_collect_owned<T: Send + Sync, V: Send + Sync, R: FromIterator<V>>(
        &self,
        items: Vec<T>,
        f: impl Fn(T) -> V + Send + Sync,
    ) -> R {
        items
            .into_par_iter()
            .map(f)
            .collect::<Vec<_>>()
            .into_iter()
            .collect()
    }
}
