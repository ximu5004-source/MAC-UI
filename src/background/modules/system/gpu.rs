use parking_lot::Mutex;
use std::{
    collections::HashMap,
    mem::size_of,
    time::{Duration, Instant},
};
use windows::{
    Win32::System::Performance::*,
    core::{PCWSTR, w},
};

struct GpuQuery {
    query: PDH_HQUERY,
    counter: PDH_HCOUNTER,
    last_read: Option<Instant>,
    last_value: Option<f64>,
}

// PDH queries are process-wide. All collection and cleanup is serialized.
unsafe impl Send for GpuQuery {}

impl Drop for GpuQuery {
    fn drop(&mut self) {
        unsafe { PdhCloseQuery(self.query) };
    }
}

impl GpuQuery {
    fn open() -> Option<Self> {
        let mut query = PDH_HQUERY::default();
        if unsafe { PdhOpenQueryW(PCWSTR::null(), 0, &mut query) } != 0 {
            return None;
        }
        let mut sampler = Self {
            query,
            counter: PDH_HCOUNTER::default(),
            last_read: None,
            last_value: None,
        };
        let path = w!(r"\GPU Engine(*)\Utilization Percentage");
        (unsafe { PdhAddEnglishCounterW(query, path, 0, &mut sampler.counter) } == 0)
            .then_some(sampler)
    }

    fn read(&mut self) -> Option<f64> {
        let elapsed = self.last_read.map(|t| t.elapsed());
        if elapsed.is_some_and(|t| t < Duration::from_millis(750)) {
            return self.last_value;
        }
        let ok = unsafe { PdhCollectQueryData(self.query) } == 0;
        self.last_read = Some(Instant::now());
        self.last_value = if ok && elapsed.is_some_and(|t| t <= Duration::from_secs(5)) {
            self.busiest_engine()
        } else {
            None // Rate counters need two recent observations.
        };
        self.last_value
    }

    fn busiest_engine(&self) -> Option<f64> {
        let (mut bytes, mut count) = (0, 0);
        let status = unsafe {
            PdhGetFormattedCounterArrayW(self.counter, PDH_FMT_DOUBLE, &mut bytes, &mut count, None)
        };
        if status != PDH_MORE_DATA || bytes == 0 {
            return None;
        }
        // PDH writes both aligned items and their UTF-16 instance names in this buffer.
        let mut items = vec![
            PDH_FMT_COUNTERVALUE_ITEM_W::default();
            (bytes as usize).div_ceil(size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>())
        ];
        if unsafe {
            PdhGetFormattedCounterArrayW(
                self.counter,
                PDH_FMT_DOUBLE,
                &mut bytes,
                &mut count,
                Some(items.as_mut_ptr()),
            )
        } != 0
        {
            return None;
        }
        let mut engines = HashMap::<String, f64>::new();
        for item in items.get(..count as usize)? {
            if !matches!(
                item.FmtValue.CStatus,
                PDH_CSTATUS_VALID_DATA | PDH_CSTATUS_NEW_DATA
            ) || item.szName.is_null()
            {
                continue;
            }
            let Ok(instance) = (unsafe { item.szName.to_string() }) else {
                continue;
            };
            let Some((_, engine)) = instance.split_once("_luid_") else {
                continue;
            };
            let value = unsafe { item.FmtValue.Anonymous.doubleValue };
            if value.is_finite() && value >= 0.0 {
                *engines.entry(engine.to_owned()).or_default() += value;
            }
        }
        engines
            .into_values()
            .reduce(f64::max)
            .map(|v| v.clamp(0.0, 100.0))
    }
}

pub(super) fn usage() -> Option<f64> {
    static SAMPLER: Mutex<Option<GpuQuery>> = Mutex::new(None);
    let mut guard = SAMPLER.lock();
    if guard.is_none() {
        *guard = GpuQuery::open();
    }
    guard.as_mut()?.read()
}

#[cfg(test)]
mod tests {
    #[test]
    #[ignore = "requires Windows GPU Engine counters"]
    fn samples_installed_gpu() {
        let mut query = super::GpuQuery::open().expect("GPU Engine counter");
        assert_eq!(query.read(), None);
        std::thread::sleep(std::time::Duration::from_millis(1150));
        let usage = query.read().expect("GPU engine measurement");
        println!("GPU busiest engine: {usage:.1}%");
        assert!((0.0..=100.0).contains(&usage));
    }
}
