use plintharc::server::{LocalServer, ServerConfig};
use serde_json::{Value, json};
use std::{
    fs,
    io::{Read, Write},
    net::TcpStream,
    path::Path,
    process::Command,
    time::Duration,
};
use uuid::Uuid;

#[test]
fn h3_preflight_rejects_invalid_input_without_scheduling_a_run() {
    let directory = tempfile::tempdir().unwrap();
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .unwrap();
    let server = test_server(directory.path());
    let origin = server.origin().to_owned();
    let running = runtime.spawn(server.run());

    assert_eq!(
        request(&origin, "GET", "/", &[], &[]).body,
        b"<title>Arc</title>"
    );
    assert_eq!(get(&origin, "/api/v1/settings", 200).json()["engine"], "");
    assert_eq!(get(&origin, "/api/v1/plugins", 200).json(), json!([]));
    assert_eq!(get(&origin, "/api/v1/models", 200).json(), json!([]));

    let media = [("Content-Type", "image/png")];
    request(&origin, "POST", "/api/v1/assets", &media, b"not an image").assert_status(403);
    request(
        &origin,
        "POST",
        "/api/v1/assets",
        &[media[0], ("Origin", "https://foreign.test")],
        b"not an image",
    )
    .assert_status(403);
    let same_origin = [media[0], ("Origin", origin.as_str())];
    request(
        &origin,
        "POST",
        "/api/v1/assets",
        &same_origin,
        b"not an image",
    )
    .assert_status(400);

    let nonce = Uuid::new_v4().to_string();
    let mut video = json!({
        "model_digest": "a".repeat(64),
        "profile_id": "h3-fl2va-int8-convrot-4b-cuda0-disk",
        "operation": "video.text_to_video@1",
        "inputs": {"first_frame": "b".repeat(64)},
        "params": {
            "prompt": nonce, "width": 512, "height": 288, "frames": 22, "steps": 1, "seed": 42,
            "fps": {"numerator": 24, "denominator": 1},
        },
    });
    post_json(&origin, "/api/v1/preflight", &video, &nonce).assert_status(400);
    post_json(&origin, "/api/v1/runs", &video, &nonce).assert_status(400);
    video["inputs"] = json!({});
    let unsupported = if cfg!(windows) { 404 } else { 400 };
    let no_model = post_json(&origin, "/api/v1/preflight", &video, &nonce);
    no_model.assert_status(unsupported);
    post_json(&origin, "/api/v1/runs", &video, &nonce).assert_status(unsupported);

    let legacy = json!({"prompt": nonce, "width": 64, "height": 64, "steps": 1, "seed": 42});
    let missing_engine = post_json(&origin, "/api/v1/runs", &legacy, &nonce);
    missing_engine.assert_status(400);
    assert!(
        missing_engine.json()["error"]
            .as_str()
            .unwrap()
            .contains("PLINTHARC_ENGINE")
    );
    assert_eq!(get(&origin, "/api/v1/runs", 200).json(), json!([]));
    assert!(!directory.path().join("data/assets/input").exists());
    println!("PREFLIGHT_NONCE={nonce} MODELS=[] INVALID_ASSET=400 NO_MODEL={unsupported} RUNS=[]");
    running.abort();
}

#[test]
fn h3_wire_errors_identify_the_port_before_any_run_is_created() {
    let directory = tempfile::tempdir().unwrap();
    let runtime = tokio::runtime::Runtime::new().unwrap();
    let server = test_server(directory.path());
    let origin = server.origin().to_owned();
    let running = runtime.spawn(server.run());
    let key = Uuid::new_v4().to_string();
    let mut body = json!({
        "model_digest": "a".repeat(64), "profile_id": "h3-fl2va-int8-convrot-4b-cuda0-disk",
        "operation":"video.text_to_video@1", "inputs":{},
        "params": { "width":512, "height":288, "frames":22, "steps":1, "seed":1,
                    "prompt":key, "fps":{"numerator":24, "denominator":1}},
        "wiring": { "components":{}, "sampler":"unregistered" }
    });
    for (sampler, port) in [
        ("unregistered", "wiring.sampler"),
        ("heun", "wiring.components.audio_vae"),
    ] {
        body["wiring"]["sampler"] = json!(sampler);
        for route in ["/api/v1/preflight", "/api/v1/runs"] {
            let rejected = post_json(&origin, route, &body, &key);
            rejected.assert_status(400);
            assert!(rejected.json()["error"].as_str().unwrap().contains(port));
        }
    }
    assert_eq!(get(&origin, "/api/v1/runs", 200).json(), json!([]));
    body["wiring"]["weight_storage"] = json!("disk");
    let storage = post_json(&origin, "/api/v1/preflight", &body, &key);
    storage.assert_status(400);
    assert!(
        storage.json()["error"]
            .as_str()
            .unwrap()
            .contains("wiring.weight_storage")
    );
    body["wiring"]
        .as_object_mut()
        .unwrap()
        .remove("weight_storage");
    for (budget, expected_error) in [
        (3, "wiring.vram_budget_gib"),
        (2, "wiring.components.audio_vae"),
    ] {
        body["wiring"]["vram_budget_gib"] = json!(budget);
        let response = post_json(&origin, "/api/v1/preflight", &body, &key);
        response.assert_status(400);
        assert!(
            response.json()["error"]
                .as_str()
                .unwrap()
                .contains(expected_error)
        );
    }
    println!(
        "H3_WIRING_NONCE={key} INVALID_SAMPLER=400 MISSING_AUDIO_VAE=400 UNSUPPORTED_STORAGE=400 RUNS=[]"
    );
    running.abort();
}

#[test]
fn h3_previews_use_content_ids_and_never_expose_failed_artifacts() {
    let directory = tempfile::tempdir().unwrap();
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .unwrap();
    let server = test_server(directory.path());
    let origin = server.origin().to_owned();
    let running = runtime.spawn(server.run());

    let nonce = Uuid::new_v4().to_string();
    get(&origin, "/api/v1/assets/invalid-id", 404);
    get(&origin, &format!("/api/v1/assets/{nonce}"), 404);
    get(&origin, &format!("/api/v1/assets/{}", "f".repeat(64)), 404);

    let file = directory.path().join("undeclared.mp4");
    fs::write(&file, b"not a published artifact").unwrap();
    let database = rusqlite::Connection::open(directory.path().join("data/arc.sqlite3")).unwrap();
    database.execute(
        "INSERT INTO runs (id, submission_key, request, status, image, report) VALUES (?1, ?1, '{}', 'failed', ?2, '{\"output_bytes\":24}')",
        rusqlite::params![nonce, file.canonicalize().unwrap().to_str().unwrap()],
    ).unwrap();
    get(&origin, &format!("/api/v1/assets/{nonce}"), 404);

    // Validation delegates to local tools. The authorization and failed-asset assertions also run without them.
    if !["ffmpeg", "ffprobe"].iter().all(|tool| {
        Command::new(tool)
            .arg("-version")
            .output()
            .is_ok_and(|output| output.status.success())
    }) {
        println!("ASSET_NONCE={nonce} PNG_PREVIEW=SKIPPED (local ffmpeg and ffprobe are required)");
        running.abort();
        return;
    }

    let png = png_fixture();
    assert!(
        png.len() > 64 * 1024,
        "PNG must exceed the usual API body limit"
    );
    let headers = [("Content-Type", "image/png"), ("Origin", origin.as_str())];
    let incomplete = request(&origin, "POST", "/api/v1/assets", &headers, &png[..8]);
    incomplete.assert_status(400);
    assert_eq!(
        fs::read_dir(directory.path().join("data/assets/input"))
            .unwrap()
            .count(),
        0
    );
    let upload = request(&origin, "POST", "/api/v1/assets", &headers, &png);
    upload.assert_status(201);
    let upload_json = upload.json();
    let id = upload_json["asset_id"].as_str().unwrap();
    use sha2::{Digest, Sha256};
    assert_eq!(id, format!("{:x}", Sha256::digest(&png)));
    let repeated = request(&origin, "POST", "/api/v1/assets", &headers, &png);
    assert!(matches!(repeated.status(), 200 | 201));
    assert_eq!(repeated.json()["asset_id"], id);
    let uri = format!("/api/v1/assets/{id}");
    let preview = get(&origin, &uri, 200);
    assert_eq!(preview.header("Content-Type"), Some("image/png"));
    assert_eq!(preview.header("Accept-Ranges"), Some("bytes"));
    assert_eq!(preview.body, png);
    let range = request(&origin, "GET", &uri, &[("Range", "bytes=4-16")], &[]);
    range.assert_status(206);
    let expected_range = format!("bytes 4-16/{}", png.len());
    assert_eq!(range.header("Content-Range"), Some(expected_range.as_str()));
    assert_eq!(range.body, png[4..=16]);
    let empty = request(&origin, "GET", &uri, &[("Range", "bytes=9999999-")], &[]);
    empty.assert_status(416);
    println!(
        "ASSET_NONCE={nonce} CONTENT_ID={id} BYTES={} RANGE=206 FAILED_ASSET=404",
        png.len()
    );
    running.abort();
}

fn test_server(root: &Path) -> LocalServer {
    let ui_dir = root.join("ui");
    fs::create_dir(&ui_dir).unwrap();
    fs::write(ui_dir.join("index.html"), "<title>Arc</title>").unwrap();
    LocalServer::bind(ServerConfig {
        data_dir: root.join("data"),
        ui_dir,
        engine: None,
        port: 0,
    })
    .unwrap()
}

fn png_fixture() -> Vec<u8> {
    let mut png = Vec::new();
    let mut state = 0x9c24_1f9a_u32;
    let mut pixels = vec![0; 512 * 288];
    for pixel in &mut pixels {
        state ^= state << 13;
        state ^= state >> 17;
        state ^= state << 5;
        *pixel = state as u8;
    }
    {
        let mut encoder = png::Encoder::new(&mut png, 512, 288);
        encoder.set_color(png::ColorType::Grayscale);
        encoder.set_depth(png::BitDepth::Eight);
        encoder
            .write_header()
            .unwrap()
            .write_image_data(&pixels)
            .unwrap();
    }
    png
}

fn get(origin: &str, path: &str, status: u16) -> HttpResponse {
    let response = request(origin, "GET", path, &[], &[]);
    response.assert_status(status);
    response
}

fn post_json(origin: &str, path: &str, body: &Value, key: &str) -> HttpResponse {
    request(
        origin,
        "POST",
        path,
        &[
            ("Origin", origin),
            ("Content-Type", "application/json"),
            ("Idempotency-Key", key),
        ],
        &serde_json::to_vec(body).unwrap(),
    )
}

fn request(
    origin: &str,
    method: &str,
    path: &str,
    headers: &[(&str, &str)],
    body: &[u8],
) -> HttpResponse {
    let host = origin.strip_prefix("http://").unwrap();
    let mut stream = TcpStream::connect(host).unwrap();
    stream
        .set_read_timeout(Some(Duration::from_secs(10)))
        .unwrap();
    write!(
        stream,
        "{method} {path} HTTP/1.1\r\nHost: {host}\r\nConnection: close\r\nContent-Length: {}\r\n",
        body.len()
    )
    .unwrap();
    for (name, value) in headers {
        write!(stream, "{name}: {value}\r\n").unwrap();
    }
    stream.write_all(b"\r\n").unwrap();
    stream.write_all(body).unwrap();
    let mut bytes = Vec::new();
    stream.read_to_end(&mut bytes).unwrap();
    let split = bytes
        .windows(4)
        .position(|window| window == b"\r\n\r\n")
        .unwrap();
    HttpResponse {
        headers: String::from_utf8(bytes[..split].to_vec()).unwrap(),
        body: bytes.split_off(split + 4),
    }
}

struct HttpResponse {
    headers: String,
    body: Vec<u8>,
}

impl HttpResponse {
    fn status(&self) -> u16 {
        self.headers
            .split_ascii_whitespace()
            .nth(1)
            .unwrap()
            .parse()
            .unwrap()
    }

    fn assert_status(&self, expected: u16) {
        assert_eq!(
            self.status(),
            expected,
            "{}: {}",
            self.headers.lines().next().unwrap(),
            String::from_utf8_lossy(&self.body[..self.body.len().min(500)])
        );
    }

    fn json(&self) -> Value {
        serde_json::from_slice(&self.body).unwrap()
    }

    fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .lines()
            .filter_map(|line| line.split_once(':'))
            .find_map(|(key, value)| key.eq_ignore_ascii_case(name).then_some(value.trim()))
    }
}
