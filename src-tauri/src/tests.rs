use super::*;

#[test]
fn parses_candles() {
    let body = r#"{"instrument":"EUR_USD","granularity":"H1","candles":[
        {"complete":true,"volume":12,"time":"1700000000.000000000",
         "mid":{"o":"1.08000","h":"1.08100","l":"1.07900","c":"1.08050"}}]}"#;
    let c = oanda::parse_candles(body).unwrap();
    assert_eq!(c[0].time, 1_700_000_000);
    assert_eq!(c[0].high, 1.081);
}

#[test]
fn parses_price_and_skips_heartbeat() {
    let price = br#"{"type":"PRICE","time":"1700000001.5","instrument":"EUR_USD",
        "bids":[{"price":"1.08000","liquidity":10}],"asks":[{"price":"1.08010","liquidity":10}]}"#;
    let p = oanda::parse_stream_line(price).unwrap();
    assert_eq!((p.time, p.bid, p.ask), (1_700_000_001, 1.08, 1.0801));
    assert!(oanda::parse_stream_line(br#"{"type":"HEARTBEAT","time":"1.0"}"#).is_none());
}

#[test]
fn demo_candles_are_ordered_and_consistent() {
    let now = 1_800_000_000;
    for g in ["M1", "H1", "H4", "D", "W", "M"] {
        let c = demo::candles("EUR_USD", step_seconds(g).unwrap(), now, 300, now);
        assert_eq!(c.len(), 300);
        assert!(c.windows(2).all(|w| w[0].time < w[1].time));
        assert!(c
            .iter()
            .all(|c| c.low <= c.open.min(c.close) && c.high >= c.open.max(c.close)));
    }
}

#[test]
fn demo_paging_does_not_overlap() {
    let now = 1_800_000_000;
    let a = demo::candles("EUR_USD", 3600, now, 100, now);
    let b = demo::candles("EUR_USD", 3600, a[0].time, 100, now);
    assert!(b.last().unwrap().time < a[0].time);
}

#[test]
fn rejects_unsafe_instrument_names() {
    assert!(check_instrument("XAU_USD").is_ok());
    for bad in ["", "../x", "a/b", "EUR_USD?x=1"] {
        assert!(check_instrument(bad).is_err());
    }
}

#[test]
fn screenshot_names_stay_in_the_folder_and_do_not_overwrite() {
    let dir = std::env::temp_dir().join(format!("seekchart-shot-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let first = crate::screenshot_path(&dir, "EUR_USD 1h").unwrap();
    std::fs::write(&first, b"x").unwrap();
    assert_eq!(
        crate::screenshot_path(&dir, "EUR_USD 1h").unwrap(),
        dir.join("EUR_USD 1h 2.png")
    );
    assert!(crate::screenshot_path(&dir, "../x").is_err());
    std::fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn demo_candles_continue_forward() {
    let now = 1_700_000_000;
    let all = demo::candles("EUR_USD", 3600, now, 100, now);
    let next = demo::candles_from("EUR_USD", 3600, all[50].time, 10, now);
    let times = |c: &[crate::model::Candle]| c.iter().map(|c| c.time).collect::<Vec<_>>();
    assert_eq!(times(&next), times(&all[50..60]));
    assert!(demo::candles_from("EUR_USD", 3600, now + 3600, 10, now).is_empty());
}
