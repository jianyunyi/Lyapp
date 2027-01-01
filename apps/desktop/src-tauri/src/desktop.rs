use serde::Serialize;
use serde_json::Value;
use std::{
    collections::HashMap,
    io::{BufRead, BufReader, Read},
    net::{Ipv4Addr, SocketAddr},
    os::windows::process::CommandExt,
    path::Path,
    process::{Child, Command, Stdio},
    sync::mpsc,
    time::Duration,
};

const CREATE_NO_WINDOW: u32 = 0x08000000;
const UNAVAILABLE: &str = "本地旅行服务未连接";

#[derive(Serialize)]
pub struct Reply {
    status: u16,
    body: Value,
}

pub struct Service {
    child: Child,
    addr: SocketAddr,
    client: ureq::Agent,
}

fn identifier(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 128
        && value
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-'))
}

fn allowed(method: &str, path: &str) -> bool {
    if path.len() > 8192
        || path
            .bytes()
            .any(|c| c.is_ascii_control() || matches!(c, b'\\' | b'#' | b' '))
    {
        return false;
    }
    let Some(rest) = path.strip_prefix("/api/v1/") else {
        return false;
    };
    let route = rest.split('?').next().unwrap_or_default();
    if route != rest && !matches!(route, "destinations" | "places/search" | "places/nearby") {
        return false;
    }
    let segments: Vec<_> = route.split('/').collect();
    match (method, segments.as_slice()) {
        (
            "GET",
            ["health"]
            | ["config", "map"]
            | ["destinations"]
            | ["places", "search" | "nearby"]
            | ["favorites", "pois"],
        ) => true,
        ("GET" | "POST", ["trips"]) => true,
        ("GET", ["trips" | "destinations", id] | ["trips", id, "budget"])
        | ("PUT", ["trips", id, "route" | "budget"] | ["favorites", "pois", id]) => identifier(id),
        _ => false,
    }
}

impl Service {
    pub fn start(binary: &Path) -> Result<Self, String> {
        let mut child = Command::new(binary)
            .creation_flags(CREATE_NO_WINDOW)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|_| "无法启动随应用安装的旅行服务，请检查安装文件".to_string())?;
        let stdout = child.stdout.take().expect("piped output");
        let (tx, rx) = mpsc::channel();
        std::thread::spawn(move || {
            let mut line = String::new();
            let _ = BufReader::new(stdout.take(64)).read_line(&mut line);
            let _ = tx.send(line.trim().parse::<SocketAddr>().ok());
        });
        let addr = rx.recv_timeout(Duration::from_secs(5)).ok().flatten();
        let Some(addr) = addr.filter(|a| a.ip() == Ipv4Addr::LOCALHOST && a.port() != 0) else {
            let _ = child.kill();
            let _ = child.wait();
            return Err("本地旅行服务未能按时启动".into());
        };
        // A single agent owns the HTTP-only guest cookie for this service's lifetime.
        let client = ureq::Agent::config_builder()
            .proxy(None)
            .max_redirects(0)
            .http_status_as_error(false)
            .timeout_global(Some(Duration::from_secs(4)))
            .build()
            .into();
        let service = Self {
            child,
            addr,
            client,
        };
        if !service.healthy() {
            return Err(UNAVAILABLE.into());
        }
        Ok(service)
    }

    pub fn healthy(&self) -> bool {
        self.request("GET", "/api/v1/health", None, HashMap::new())
            .is_ok_and(|r| {
                r.status == 200
                    && r.body["status"] == "ok"
                    && r.body["service"] == "travelverse-api"
            })
    }

    pub fn request(
        &self,
        method: &str,
        path: &str,
        body: Option<Value>,
        headers: HashMap<String, String>,
    ) -> Result<Reply, String> {
        if !allowed(method, path) || (method == "GET") != body.is_none() {
            return Err("不支持的旅行服务请求".into());
        }
        let url = format!("http://{}{path}", self.addr);
        let mut request = ureq::http::Request::builder().method(method).uri(url);
        for (key, value) in headers {
            let permitted = match key.as_str() {
                "If-Match" => method == "PUT" && value.parse::<u64>().is_ok(),
                "X-Trace-Id" => value.len() <= 80 && identifier(&value),
                _ => false,
            };
            if !permitted {
                return Err("无效的请求字段".into());
            }
            request = request.header(key, value);
        }
        let response = match body {
            None => self.client.run(request.body(()).map_err(|_| UNAVAILABLE)?),
            Some(data) => {
                let bytes = serde_json::to_vec(&data).map_err(|_| "无法读取行程数据")?;
                self.client.run(
                    request
                        .header("Content-Type", "application/json")
                        .body(bytes)
                        .map_err(|_| UNAVAILABLE)?,
                )
            }
        };
        let mut response = response.map_err(|_| UNAVAILABLE)?;
        let status = response.status().as_u16();
        let body = response
            .body_mut()
            .with_config()
            .limit(8 * 1024 * 1024)
            .read_json()
            .map_err(|_| UNAVAILABLE)?;
        Ok(Reply { status, body })
    }
}

impl Drop for Service {
    fn drop(&mut self) {
        // Closing stdin also covers abrupt termination of the host process.
        drop(self.child.stdin.take());
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn binary() -> std::path::PathBuf {
        std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("binaries/travelverse-api-x86_64-pc-windows-msvc.exe")
    }

    #[test]
    fn only_supported_local_api_requests_are_forwarded() {
        for (method, path) in [
            ("GET", "/api/v1/destinations?query=%E4%BA%AC%E9%83%BD"),
            ("POST", "/api/v1/trips"),
            ("PUT", "/api/v1/trips/trip_00001/route"),
            ("PUT", "/api/v1/trips/trip_00001/budget"),
            ("PUT", "/api/v1/favorites/pois/poi_kyoto_001"),
        ] {
            assert!(allowed(method, path), "{method} {path}");
        }
        for (method, path) in [
            ("GET", "https://example.com/api/v1/trips"),
            ("GET", "/api/v1/../trips"),
            ("GET", "/api/v1/destinations/%2e%2e"),
            ("POST", "/api/v1/health"),
            ("DELETE", "/api/v1/trips"),
            ("GET", "/api/v1/trips?bad\r\n"),
            ("PUT", "/api/v1/trips/other"),
        ] {
            assert!(!allowed(method, path), "{method} {path}");
        }
    }

    #[test]
    fn startup_failure_is_reported() {
        assert!(Service::start(&binary().with_file_name("missing.exe")).is_err());
    }

    #[test]
    fn session_keeps_guest_writes_and_releases_the_listener() {
        let service = Service::start(&binary()).expect("sidecar failed to start");
        let addr = service.addr;
        assert!(addr.ip().is_loopback());
        let request = |method, path: &str, body, version: Option<&str>| {
            let mut headers = std::collections::HashMap::new();
            if let Some(value) = version {
                headers.insert("If-Match".to_string(), value.to_string());
            }
            service.request(method, path, body, headers).unwrap()
        };
        let created = request(
            "POST",
            "/api/v1/trips",
            Some(json!({
                "title":"京都慢游","destination_id":"dest_kyoto","duration_days":3,
                "member_count":2,"budget_total_minor":300000,"initial_poi_ids":["poi_kyoto_001"]
            })),
            None,
        );
        assert_eq!(created.status, 201);
        let trip = format!("/api/v1/trips/{}", created.body["id"].as_str().unwrap());
        assert_eq!(request("GET", &trip, None, None).body["title"], "京都慢游");
        let path = format!("{trip}/route");
        assert_eq!(
            request("PUT", &path, Some(json!({"items":[]})), Some("1")).status,
            200
        );
        assert_eq!(
            request("PUT", &path, Some(json!({"items":[]})), Some("1")).status,
            409
        );
        let favorite = "/api/v1/favorites/pois";
        assert_eq!(
            request(
                "PUT",
                &format!("{favorite}/poi_kyoto_001"),
                Some(json!({"saved":true})),
                None
            )
            .status,
            200
        );
        assert_eq!(
            request("GET", favorite, None, None).body["items"][0]["name"],
            "清水寺"
        );
        drop(service);
        assert!(
            std::net::TcpStream::connect_timeout(&addr, std::time::Duration::from_millis(300))
                .is_err()
        );
    }
}
