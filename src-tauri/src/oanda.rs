//! Minimal client for the OANDA v20 REST and pricing stream APIs (read only).

use std::time::Duration;

use reqwest::{Client, Response};
use serde::Deserialize;

use crate::model::{Candle, Environment, Instrument, Price};

#[derive(Clone)]
pub struct Oanda {
    http: Client,
    env: Environment,
    token: String,
}

#[derive(Deserialize)]
struct Accounts {
    accounts: Vec<Account>,
}
#[derive(Deserialize)]
struct Account {
    id: String,
}
#[derive(Deserialize)]
struct Instruments {
    instruments: Vec<RawInstrument>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawInstrument {
    name: String,
    display_name: String,
    #[serde(rename = "type")]
    kind: String,
    display_precision: u32,
}
#[derive(Deserialize)]
struct Candles {
    candles: Vec<RawCandle>,
}
#[derive(Deserialize)]
struct RawCandle {
    time: String,
    volume: i64,
    mid: Ohlc,
}
#[derive(Deserialize)]
struct Ohlc {
    o: String,
    h: String,
    l: String,
    c: String,
}
#[derive(Deserialize)]
struct StreamLine {
    #[serde(rename = "type")]
    kind: String,
    instrument: Option<String>,
    time: Option<String>,
    #[serde(default)]
    bids: Vec<Bucket>,
    #[serde(default)]
    asks: Vec<Bucket>,
}
#[derive(Deserialize)]
struct Bucket {
    price: String,
}

fn number(s: &str) -> Result<f64, String> {
    s.parse()
        .map_err(|_| format!("OANDA sent an invalid number: {s}"))
}

/// With `Accept-Datetime-Format: UNIX`, times look like "1700000000.000000000".
fn unix(s: &str) -> Result<i64, String> {
    Ok(number(s)? as i64)
}

pub fn parse_candles(body: &str) -> Result<Vec<Candle>, String> {
    let raw: Candles = serde_json::from_str(body).map_err(|e| format!("Unexpected reply: {e}"))?;
    raw.candles
        .into_iter()
        .map(|c| {
            Ok(Candle {
                time: unix(&c.time)?,
                open: number(&c.mid.o)?,
                high: number(&c.mid.h)?,
                low: number(&c.mid.l)?,
                close: number(&c.mid.c)?,
                volume: c.volume,
            })
        })
        .collect()
}

/// Returns `None` for heartbeats and anything that is not a price.
pub fn parse_stream_line(line: &[u8]) -> Option<Price> {
    let l: StreamLine = serde_json::from_slice(line).ok()?;
    if l.kind != "PRICE" {
        return None;
    }
    Some(Price {
        instrument: l.instrument?,
        time: unix(&l.time?).ok()?,
        bid: number(&l.bids.first()?.price).ok()?,
        ask: number(&l.asks.first()?.price).ok()?,
    })
}

async fn check(res: Result<Response, reqwest::Error>) -> Result<Response, String> {
    let res = res.map_err(|e| format!("Cannot reach OANDA: {e}"))?;
    let status = res.status();
    if status.is_success() {
        return Ok(res);
    }
    if status.as_u16() == 401 {
        return Err("OANDA rejected the token. Check the token and the account type.".into());
    }
    let body = res.text().await.unwrap_or_default();
    let message = serde_json::from_str::<serde_json::Value>(&body)
        .ok()
        .and_then(|v| v["errorMessage"].as_str().map(String::from))
        .unwrap_or(body);
    Err(format!("OANDA error {status}: {message}"))
}

impl Oanda {
    pub fn new(env: Environment, token: String) -> Self {
        let http = Client::builder()
            .connect_timeout(Duration::from_secs(10))
            .build()
            .expect("HTTP client");
        Self { http, env, token }
    }

    async fn get(&self, path: &str, query: &[(&str, String)]) -> Result<String, String> {
        let req = self
            .http
            .get(format!("{}{path}", self.env.rest()))
            .bearer_auth(&self.token)
            .header("Accept-Datetime-Format", "UNIX")
            .query(query)
            .timeout(Duration::from_secs(30));
        check(req.send().await)
            .await?
            .text()
            .await
            .map_err(|e| e.to_string())
    }

    pub async fn account_id(&self) -> Result<String, String> {
        let body = self.get("/v3/accounts", &[]).await?;
        let a: Accounts = serde_json::from_str(&body).map_err(|e| e.to_string())?;
        a.accounts
            .into_iter()
            .next()
            .map(|a| a.id)
            .ok_or_else(|| "This token has no accounts.".into())
    }

    pub async fn instruments(&self, account: &str) -> Result<Vec<Instrument>, String> {
        let body = self
            .get(&format!("/v3/accounts/{account}/instruments"), &[])
            .await?;
        let raw: Instruments = serde_json::from_str(&body).map_err(|e| e.to_string())?;
        let mut list: Vec<_> = raw
            .instruments
            .into_iter()
            .map(|i| Instrument {
                name: i.name,
                display_name: i.display_name,
                kind: i.kind,
                precision: i.display_precision,
            })
            .collect();
        list.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(list)
    }

    pub async fn candles(
        &self,
        instrument: &str,
        granularity: &str,
        to: Option<i64>,
        from: Option<i64>,
        count: usize,
    ) -> Result<Vec<Candle>, String> {
        let mut query = vec![
            ("price", "M".to_string()),
            ("granularity", granularity.to_string()),
            ("count", count.to_string()),
        ];
        if let Some(to) = to {
            query.push(("to", to.to_string()));
        }
        if let Some(from) = from {
            query.push(("from", from.to_string()));
        }
        let body = self
            .get(&format!("/v3/instruments/{instrument}/candles"), &query)
            .await?;
        parse_candles(&body)
    }

    pub async fn open_stream(&self, account: &str, instrument: &str) -> Result<Response, String> {
        let req = self
            .http
            .get(format!(
                "{}/v3/accounts/{account}/pricing/stream",
                self.env.stream()
            ))
            .bearer_auth(&self.token)
            .header("Accept-Datetime-Format", "UNIX")
            .query(&[("instruments", instrument)]);
        check(req.send().await).await
    }
}
