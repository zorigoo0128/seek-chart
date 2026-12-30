//! Synthetic prices so the app is usable without an OANDA token.
//! Everything here is made up; the UI labels it as demo data.

use crate::model::{Candle, Instrument};

pub fn instruments() -> Vec<Instrument> {
    const LIST: &[(&str, &str, u32)] = &[
        ("AUD_CAD", "CURRENCY", 5),
        ("AUD_JPY", "CURRENCY", 3),
        ("AUD_USD", "CURRENCY", 5),
        ("CAD_JPY", "CURRENCY", 3),
        ("CHF_JPY", "CURRENCY", 3),
        ("EUR_AUD", "CURRENCY", 5),
        ("EUR_CHF", "CURRENCY", 5),
        ("EUR_GBP", "CURRENCY", 5),
        ("EUR_JPY", "CURRENCY", 3),
        ("EUR_USD", "CURRENCY", 5),
        ("GBP_JPY", "CURRENCY", 3),
        ("GBP_USD", "CURRENCY", 5),
        ("NZD_USD", "CURRENCY", 5),
        ("USD_CAD", "CURRENCY", 5),
        ("USD_CHF", "CURRENCY", 5),
        ("USD_JPY", "CURRENCY", 3),
        ("XAG_USD", "METAL", 4),
        ("XAU_USD", "METAL", 3),
    ];
    LIST.iter()
        .map(|&(name, kind, precision)| Instrument {
            name: name.into(),
            display_name: name.replace('_', "/"),
            kind: kind.into(),
            precision,
        })
        .collect()
}

fn base_price(name: &str) -> f64 {
    match name {
        "XAU_USD" => 2600.0,
        "XAG_USD" => 30.0,
        "EUR_USD" => 1.08,
        "GBP_USD" => 1.27,
        "USD_JPY" => 150.0,
        n if n.ends_with("_JPY") => 110.0 + (seed(n) % 70) as f64,
        n => 0.65 + (seed(n) % 80) as f64 / 100.0,
    }
}

fn seed(name: &str) -> u64 {
    name.bytes().fold(1469598103934665603u64, |h, b| {
        (h ^ b as u64).wrapping_mul(1099511628211)
    })
}

fn hash(seed: u64, n: i64) -> f64 {
    let mut x = seed ^ (n as u64).wrapping_mul(0x9E3779B97F4A7C15);
    x = (x ^ (x >> 30)).wrapping_mul(0xBF58476D1CE4E5B9);
    x = (x ^ (x >> 27)).wrapping_mul(0x94D049BB133111EB);
    (x ^ (x >> 31)) as f64 / u64::MAX as f64 - 0.5
}

/// Smooth value noise, so that all timeframes describe the same price path.
pub fn price_at(name: &str, t: i64) -> f64 {
    let s = seed(name);
    let octaves: [(i64, f64); 7] = [
        (60 * 86400, 0.06),
        (10 * 86400, 0.025),
        (2 * 86400, 0.012),
        (8 * 3600, 0.005),
        (3600, 0.002),
        (600, 0.0008),
        (60, 0.00025),
    ];
    let mut v = 0.0;
    for (i, (period, amp)) in octaves.iter().enumerate() {
        let k = t.div_euclid(*period);
        let f = t.rem_euclid(*period) as f64 / *period as f64;
        let f = f * f * (3.0 - 2.0 * f);
        let a = hash(s.wrapping_add(i as u64), k);
        let b = hash(s.wrapping_add(i as u64), k + 1);
        v += amp * (a + (b - a) * f);
    }
    base_price(name) * (1.0 + v)
}

/// Up to `count` candles that opened at `from` or later, oldest first.
pub fn candles_from(name: &str, step: i64, from: i64, count: usize, now: i64) -> Vec<Candle> {
    let to = (from + step * count as i64).min(now + 1);
    let mut out = candles(name, step, to, count, now);
    out.retain(|c| c.time >= from);
    out
}

/// Candles that opened before `to`, oldest first.
pub fn candles(name: &str, step: i64, to: i64, count: usize, now: i64) -> Vec<Candle> {
    // Weekly buckets start on Monday; 1970-01-01 was a Thursday.
    let offset = if step == 7 * 86400 { 4 * 86400 } else { 0 };
    let mut start = (to - 1 - offset).div_euclid(step) * step + offset;
    let mut out = Vec::with_capacity(count);
    while out.len() < count && start > 0 {
        let end = (start + step).min(now);
        let samples = 24;
        let (mut high, mut low) = (f64::MIN, f64::MAX);
        for i in 0..=samples {
            let p = price_at(name, start + (end - start) * i / samples);
            high = high.max(p);
            low = low.min(p);
        }
        out.push(Candle {
            time: start,
            open: price_at(name, start),
            high,
            low,
            close: price_at(name, end),
            volume: ((hash(seed(name), start) + 0.5) * 1000.0) as i64 + 1,
        });
        start -= step;
    }
    out.reverse();
    out
}
