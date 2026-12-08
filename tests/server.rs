use plintharc::{
    model::{self, Source},
    server::{LocalServer, ServerConfig},
};
use serde_json::{Value, json};
use std::{
    fs,
    io::{Read, Write},
    net::TcpStream,
    path::{Path, PathBuf},
    thread,
    time::Duration,
};

#[test]
fn arc_settings_are_local_and_survive_a_server_restart() {
    let directory = tempfile::tempdir().unwrap();
    let root = directory.path().canonicalize().unwrap();
    let ui_dir = root.join("ui");
    fs::create_dir(&ui_dir).unwrap();
    fs::write(ui_dir.join("index.html"), "<title>Arc</title>").unwrap();
    let config = || ServerConfig {
        ui_dir: ui_dir.clone(),
        data_dir: root.join("data"),
        engine: None,
        port: 0,
    };
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .unwrap();
    let server = LocalServer::bind(config()).unwrap();
    let origin = server.origin().to_owned();
    let running = runtime.spawn(server.run());

    let body = json!({
        "model_dir": root,
        "output_dir": root,
        "backend": "CPU",
        "engine": root.join("untrusted executable")
    })
    .to_string();
    let api = "/api/v1/settings";
    let settings = |origin_header: &str| {
        format!(
            "PUT {api} HTTP/1.1\r\nOrigin: {origin_header}\r\nContent-Type: application/json\r\nContent-Length: {}",
            body.len()
        )
    };
    let rejected = send(&origin, &settings("https://foreign.test"), &body);
    assert!(rejected.starts_with("HTTP/1.1 403"), "{rejected}");
    let folder_request = |action: &str, origin_header: &str, body: &str| {
        format!(
            "POST {api}/directories/{action} HTTP/1.1\r\nOrigin: {origin_header}\r\nContent-Type: application/json\r\nContent-Length: {}",
            body.len()
        )
    };
    for (action, body) in [("choose", "{}"), ("open", r#"{"path":"relative"}"#)] {
        let request = folder_request(action, "https://foreign.test", body);
        let rejected = send(&origin, &request, body);
        assert!(rejected.starts_with("HTTP/1.1 403"), "{rejected}");
    }
    for path in ["relative".into(), ui_dir.join("index.html")] {
        let body = json!({"path": path}).to_string();
        let request = folder_request("open", &origin, &body);
        let rejected = send(&origin, &request, &body);
        assert!(rejected.starts_with("HTTP/1.1 400"), "{rejected}");
    }
    assert!(send(&origin, "GET / HTTP/1.1", "").ends_with("<title>Arc</title>"));
    let saved = send(&origin, &settings(&origin), &body);
    assert!(saved.starts_with("HTTP/1.1 200"), "{saved}");
    assert_eq!(response_json(&saved)["engine"], "");

    running.abort();
    assert!(runtime.block_on(running).is_err());
    let server = LocalServer::bind(config()).unwrap();
    let origin = server.origin().to_owned();
    let running = runtime.spawn(server.run());
    let response = send(&origin, &format!("GET {api} HTTP/1.1"), "");
    let persisted = response_json(&response);
    assert_eq!(persisted["model_dir"], json!(root));
    assert_eq!(persisted["output_dir"], json!(root));
    assert_eq!(persisted["backend"], "CPU");
    running.abort();
}

#[test]
fn local_model_plugins_can_be_managed_without_changing_source_files() {
    let directory = tempfile::tempdir().unwrap();
    let root = directory.path().canonicalize().unwrap();
    let ui_dir = root.join("ui");
    fs::create_dir(&ui_dir).unwrap();
    fs::write(ui_dir.join("index.html"), "<title>Arc</title>").unwrap();
    let config = || ServerConfig {
        ui_dir: ui_dir.clone(),
        data_dir: root.join("data"),
        engine: Some(env!("CARGO_BIN_EXE_plintharc").into()),
        port: 0,
    };
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .unwrap();
    let server = LocalServer::bind(config()).unwrap();
    let origin = server.origin().to_owned();
    let running = runtime.spawn(server.run());

    let plugins = "/api/v1/plugins";
    let list = send(&origin, &format!("GET {plugins} HTTP/1.1"), "");
    assert!(list.starts_with("HTTP/1.1 200"), "{list}");
    assert_eq!(response_json(&list), json!([]));

    let revision = format!("plugin-smoke-{}", uuid::Uuid::new_v4().simple());
    let model_dir = root.join("installed package");
    let manifest = make_model_package(&model_dir, &revision);
    let expected = model::verify(&manifest).unwrap().summary;
    let id = expected.model_digest;
    let package = json!({"directory": model_dir});
    let install = format!("POST {plugins} HTTP/1.1");
    let foreign = send_json(&origin, &install, "https://foreign.test", &package);
    assert_status(&foreign, 403);
    for path in [PathBuf::from("relative"), ui_dir.clone()] {
        let invalid = send_json(&origin, &install, &origin, &json!({"directory": path}));
        assert_status(&invalid, 400);
    }
    let unchanged = send(&origin, &format!("GET {plugins} HTTP/1.1"), "");
    assert_eq!(response_json(&unchanged), json!([]));

    let installed = send_json(&origin, &install, &origin, &package);
    assert_status(&installed, 201);
    let installed = response_json(&installed);
    assert_eq!(installed["id"], id);
    assert_eq!(installed["model_id"], expected.model_id);
    assert_eq!(installed["revision"], revision);
    assert_eq!(installed["variant"], expected.variant);
    assert_eq!(installed["enabled"], true);
    assert_eq!(installed["available"], true);
    assert!(installed.get("directory").is_none());
    let duplicate_dir = root.join("duplicate package");
    make_model_package(&duplicate_dir, &revision);
    let duplicate = send_json(
        &origin,
        &install,
        &origin,
        &json!({"directory": duplicate_dir}),
    );
    assert_status(&duplicate, 409);
    let listed = response_json(&send(&origin, &format!("GET {plugins} HTTP/1.1"), ""));
    assert_eq!(listed, json!([installed]));
    eprintln!(
        "Installed plugin API returned revision {} and digest {}",
        listed[0]["revision"], listed[0]["id"]
    );

    let toggle = format!("PATCH {plugins}/{id} HTTP/1.1");
    let disabled = send_json(&origin, &toggle, &origin, &json!({"enabled": false}));
    assert_status(&disabled, 200);
    assert_eq!(response_json(&disabled)["enabled"], false);

    running.abort();
    assert!(runtime.block_on(running).is_err());
    let server = LocalServer::bind(config()).unwrap();
    let origin = server.origin().to_owned();
    let running = runtime.spawn(server.run());
    let listed = send(&origin, &format!("GET {plugins} HTTP/1.1"), "");
    assert_eq!(response_json(&listed), json!([response_json(&disabled)]));

    let request_run = |plugin_id: &str| {
        send_json(
            &origin,
            &format!(
                "POST /api/v1/runs HTTP/1.1\r\nIdempotency-Key: {}",
                uuid::Uuid::new_v4()
            ),
            &origin,
            &json!({
                "plugin_id": plugin_id, "prompt": "local test", "width": 64,
                "height": 64, "steps": 1, "seed": 42
            }),
        )
    };
    let legacy_dir = root.join("legacy package");
    make_model_package(&legacy_dir, "legacy");
    let settings = send_json(
        &origin,
        "PUT /api/v1/settings HTTP/1.1",
        &origin,
        &json!({"model_dir": legacy_dir, "output_dir": root, "backend": "CPU"}),
    );
    assert_status(&settings, 200);
    assert_status(&request_run(&id), 409);
    let unknown = "f".repeat(64);
    assert_status(&request_run(&unknown), 409);
    let unknown_toggle = format!("PATCH {plugins}/{unknown} HTTP/1.1");
    assert_status(
        &send_json(&origin, &unknown_toggle, &origin, &json!({"enabled": true})),
        404,
    );

    let enabled = send_json(&origin, &toggle, &origin, &json!({"enabled": true}));
    assert_status(&enabled, 200);
    assert_eq!(response_json(&enabled)["enabled"], true);
    let original_manifest = fs::read(&manifest).unwrap();
    let mut changed_manifest = original_manifest.clone();
    changed_manifest.push(b' ');
    fs::write(&manifest, changed_manifest).unwrap();
    assert_status(&request_run(&id), 409);
    fs::write(&manifest, &original_manifest).unwrap();

    let weights = model_dir.join("diffusion.gguf");
    let original_weights = fs::read(&weights).unwrap();
    let encoder_weights = fs::read(model_dir.join("encoder.gguf")).unwrap();
    let vae_weights = fs::read(model_dir.join("vae.sft")).unwrap();
    let mut changed_weights = original_weights.clone();
    changed_weights.push(0);
    fs::write(&weights, changed_weights).unwrap();
    assert_status(&request_run(&id), 409);
    let unavailable = send(&origin, &format!("GET {plugins} HTTP/1.1"), "");
    assert_eq!(response_json(&unavailable)[0]["available"], false);
    assert_eq!(
        response_json(&send(&origin, "GET /api/v1/runs HTTP/1.1", "")),
        json!([])
    );
    fs::write(&weights, &original_weights).unwrap();

    let settings_without_default_model = send_json(
        &origin,
        "PUT /api/v1/settings HTTP/1.1",
        &origin,
        &json!({"model_dir": "", "output_dir": root, "backend": "CPU"}),
    );
    assert_status(&settings_without_default_model, 200);
    let accepted = request_run(&id);
    assert_status(&accepted, 202);
    let accepted = response_json(&accepted);
    assert_eq!(accepted["request"]["plugin_id"], id);
    let run = format!(
        "GET /api/v1/runs/{} HTTP/1.1",
        accepted["id"].as_str().unwrap()
    );
    let mut result = response_json(&send(&origin, &run, ""));
    for _ in 0..100 {
        if result["status"] != "running" {
            break;
        }
        thread::sleep(Duration::from_millis(25));
        result = response_json(&send(&origin, &run, ""));
    }
    // The PlinthArc binary cannot run sd-cli commands, but the request is persisted with its selected model.
    assert_eq!(result["status"], "failed", "{result}");
    assert!(
        result["error"]
            .as_str()
            .unwrap()
            .contains("sd-cli --list-devices failed"),
        "{result}"
    );
    assert_eq!(result["request"]["plugin_id"], id);

    let remove = format!("DELETE {plugins}/{id} HTTP/1.1");
    assert_status(&send_json(&origin, &remove, &origin, &Value::Null), 204);
    assert_status(&send_json(&origin, &remove, &origin, &Value::Null), 404);
    let listed = send(&origin, &format!("GET {plugins} HTTP/1.1"), "");
    assert_eq!(response_json(&listed), json!([]));
    assert_status(&request_run(&id), 409);
    assert_eq!(fs::read(manifest).unwrap(), original_manifest);
    assert_eq!(fs::read(weights).unwrap(), original_weights);
    assert_eq!(
        fs::read(model_dir.join("encoder.gguf")).unwrap(),
        encoder_weights
    );
    assert_eq!(fs::read(model_dir.join("vae.sft")).unwrap(), vae_weights);
    assert_eq!(response_json(&send(&origin, &run, "")), result);

    running.abort();
}

#[test]
fn malformed_plugin_registry_does_not_block_existing_app_routes() {
    let directory = tempfile::tempdir().unwrap();
    let root = directory.path();
    let ui_dir = root.join("ui");
    let data_dir = root.join("data");
    fs::create_dir(&ui_dir).unwrap();
    fs::create_dir(&data_dir).unwrap();
    fs::write(ui_dir.join("index.html"), "<title>Arc</title>").unwrap();
    let registry = data_dir.join("plugins.json");
    let corrupt_bytes = format!("{{\"incomplete-{}\":", uuid::Uuid::new_v4());
    fs::write(&registry, &corrupt_bytes).unwrap();

    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .unwrap();
    let server = LocalServer::bind(ServerConfig {
        ui_dir,
        data_dir,
        engine: None,
        port: 0,
    })
    .expect("a damaged plugin registry must not prevent PlinthArc from starting");
    let origin = server.origin().to_owned();
    let running = runtime.spawn(server.run());

    assert_status(&send(&origin, "GET /api/v1/settings HTTP/1.1", ""), 200);
    assert_status(&send(&origin, "GET /api/v1/runs HTTP/1.1", ""), 200);
    let id = "f".repeat(64);
    let request_run = |body: &Value| {
        let request = format!(
            "POST /api/v1/runs HTTP/1.1\r\nIdempotency-Key: {}",
            uuid::Uuid::new_v4()
        );
        send_json(&origin, &request, &origin, body)
    };
    let mut generation =
        json!({"prompt": "local test", "width": 64, "height": 64, "steps": 1, "seed": 42});
    let legacy = request_run(&generation);
    assert_status(&legacy, 400);
    assert_eq!(
        response_json(&legacy)["error"],
        "Set PLINTHARC_ENGINE or start the web service with --engine"
    );
    generation["plugin_id"] = json!(id);
    let selected = request_run(&generation);
    assert_status(&selected, 503);
    assert_eq!(
        response_json(&selected)["error"],
        "The plugin registry is unavailable"
    );
    for (request, body) in [
        ("GET /api/v1/plugins HTTP/1.1".to_owned(), Value::Null),
        (
            "POST /api/v1/plugins HTTP/1.1".to_owned(),
            json!({"directory": root}),
        ),
        (
            format!("PATCH /api/v1/plugins/{id} HTTP/1.1"),
            json!({"enabled": true}),
        ),
        (format!("DELETE /api/v1/plugins/{id} HTTP/1.1"), Value::Null),
    ] {
        let response = send_json(&origin, &request, &origin, &body);
        assert_status(&response, 503);
        assert_eq!(
            response_json(&response)["error"],
            "The plugin registry is unavailable"
        );
    }
    let persisted = fs::read_to_string(&registry).unwrap();
    assert_eq!(persisted, corrupt_bytes);
    eprintln!("Preserved unreadable registry input: {persisted}");
    running.abort();
}

#[test]
fn wired_image_requests_resolve_package_ports_and_bind_the_submission_key() {
    let directory = tempfile::tempdir().unwrap();
    let root = directory.path().canonicalize().unwrap();
    let package = root.join("model");
    fs::write(root.join("index.html"), "<title>Arc</title>").unwrap();
    let manifest = make_model_package(&package, "wiring");
    let engine = root.join(format!("wiring-sd-cli{}", std::env::consts::EXE_SUFFIX));
    let built = std::process::Command::new("rustc")
        .args(["--edition=2024", "tests/fixtures/wiring_sd_cli.rs", "-o"])
        .arg(&engine)
        .status()
        .unwrap();
    assert!(built.success());
    let png = fs::File::create(root.join("fixture.png")).unwrap();
    let mut encoder = png::Encoder::new(png, 64, 64);
    encoder.set_color(png::ColorType::Grayscale);
    encoder
        .write_header()
        .unwrap()
        .write_image_data(&[127; 64 * 64])
        .unwrap();
    let contents: Value = serde_json::from_slice(&fs::read(manifest).unwrap()).unwrap();
    let mut ports = serde_json::Map::new();
    for item in contents["components"].as_array().unwrap() {
        ports.insert(
            item["role"].as_str().unwrap().into(),
            item["sha256"].clone(),
        );
    }
    let runtime = tokio::runtime::Runtime::new().unwrap();
    let server = LocalServer::bind(ServerConfig {
        data_dir: root.join("data"),
        ui_dir: root.clone(),
        engine: Some(engine),
        port: 0,
    })
    .unwrap();
    let origin = server.origin().to_owned();
    let running = runtime.spawn(server.run());
    let settings = json!({"model_dir":package, "output_dir":root, "backend":"CUDA0"});
    assert_status(
        &send_json(&origin, "PUT /api/v1/settings HTTP/1.1", &origin, &settings),
        200,
    );
    let list = response_json(&send(&origin, "GET /api/v1/models HTTP/1.1", ""));
    assert_eq!(
        list[0]["components"],
        json!(ports),
        "catalog must expose actual component digests"
    );
    assert_eq!(
        list[0]["component_names"],
        json!({
            "diffusion_model":"diffusion.gguf", "text_encoder":"encoder.gguf", "vae":"vae.sft"
        }),
        "model catalog must return component base filenames"
    );
    let nonce = uuid::Uuid::new_v4();
    let post = |req: &Value| {
        let method = format!("POST /api/v1/runs HTTP/1.1\r\nIdempotency-Key: {nonce}");
        send_json(&origin, &method, &origin, req)
    };
    let body = json!({"prompt":nonce.to_string(), "height":64, "width":64, "steps":2, "seed":1,
        "wiring":{"components":ports, "sampler":"heun", "weight_storage":"disk"}});
    for (pointer, value, message) in [
        (
            "/wiring/components/text_encoder",
            json!("0".repeat(64)),
            "text_encoder",
        ),
        ("/wiring/sampler", json!("unregistered"), "sampler"),
        (
            "/wiring/weight_storage",
            json!("unregistered"),
            "weight_storage",
        ),
    ] {
        let mut invalid = body.clone();
        *invalid.pointer_mut(pointer).unwrap() = value;
        let rejected = post(&invalid);
        assert_status(&rejected, 400);
        assert!(
            response_json(&rejected)["error"]
                .as_str()
                .unwrap()
                .contains(message)
        );
    }
    let mut invalid = body.clone();
    invalid["wiring"]["components"]
        .as_object_mut()
        .unwrap()
        .remove("vae");
    assert_status(&post(&invalid), 400);
    invalid = body.clone();
    invalid["wiring"]["vram_budget_gib"] = json!(2);
    let budget = post(&invalid);
    assert_status(&budget, 400);
    assert!(
        response_json(&budget)["error"]
            .as_str()
            .unwrap()
            .contains("wiring.vram_budget_gib")
    );
    invalid = body.clone();
    invalid["offload_to_cpu"] = json!(true);
    let conflict = post(&invalid);
    assert_status(&conflict, 400);
    assert!(
        response_json(&conflict)["error"]
            .as_str()
            .unwrap()
            .contains("offload_to_cpu")
    );
    invalid = body.clone();
    invalid["wiring"]["components"]["audio_vae"] = json!("0".repeat(64));
    assert_status(&post(&invalid), 400);
    invalid = body.clone();
    invalid["plugin_id"] = json!("example");
    let rejected = post(&invalid);
    assert_status(&rejected, 400);
    assert!(
        response_json(&rejected)["error"]
            .as_str()
            .unwrap()
            .contains("plugin")
    );
    let accepted = post(&body);
    assert_status(&accepted, 202);
    let receipt = response_json(&accepted);
    assert_eq!(receipt["request"]["wiring"], body["wiring"]);
    assert_status(&post(&body), 200);
    let mut changed = body;
    changed["wiring"]["sampler"] = json!("euler");
    assert_status(&post(&changed), 409);
    let report = await_image_report(&origin, receipt["id"].as_str().unwrap());
    let argv = fs::read_to_string(root.join("args.txt")).unwrap();
    let args: Vec<_> = argv.lines().collect();
    let arg = |name| args[args.iter().position(|s| *s == name).unwrap() + 1];
    assert_eq!(arg("--sampling-method"), "heun");
    assert_eq!(arg("--params-backend"), "disk");
    assert_eq!(arg("--max-vram"), "cuda0=2");
    assert!(!args.contains(&"--offload-to-cpu") && !args.contains(&"--auto-fit"));
    assert_eq!(
        report["memory"],
        json!({"params_backend":"disk", "max_vram":"cuda0=2"})
    );
    assert_eq!(
        Path::new(arg("--diffusion-model")),
        package.join("diffusion.gguf")
    );
    assert_eq!(Path::new(arg("--llm")), package.join("encoder.gguf"));
    assert_eq!(Path::new(arg("--vae")), package.join("vae.sft"));
    assert_eq!(report["wiring"], receipt["request"]["wiring"]);
    assert_eq!(report["sampler"], "heun");
    assert_eq!(report["generation"]["prompt"], nonce.to_string());
    for (cpu, legacy_flag) in [(true, "--offload-to-cpu"), (false, "--auto-fit")] {
        let mut legacy = receipt["request"].clone();
        legacy.as_object_mut().unwrap().remove("wiring");
        legacy["offload_to_cpu"] = json!(cpu);
        let method = format!(
            "POST /api/v1/runs HTTP/1.1\r\nIdempotency-Key: {}",
            uuid::Uuid::new_v4()
        );
        let accepted = send_json(&origin, &method, &origin, &legacy);
        assert_status(&accepted, 202);
        let result = await_image_report(&origin, response_json(&accepted)["id"].as_str().unwrap());
        assert!(result.get("wiring").is_none() && result.get("memory").is_none());
        assert_eq!(result["sampler"], "euler");
        let args = fs::read_to_string(root.join("args.txt")).unwrap();
        assert!(args.lines().any(|arg| arg == legacy_flag));
        assert!(!args.lines().any(|arg| arg == "--params-backend"));
    }
    println!(
        "WIRING_NONCE={nonce} PORTS=3 ARGV_SAMPLER=heun PARAMS_BACKEND=disk MAX_VRAM=cuda0=2 LEGACY_CPU=ok LEGACY_AUTO=ok REPLAY=200 CONFLICT=409"
    );
    running.abort();
}

fn await_image_report(origin: &str, id: &str) -> Value {
    let run_url = format!("GET /api/v1/runs/{id} HTTP/1.1");
    let deadline = std::time::Instant::now() + Duration::from_secs(10);
    loop {
        let run = response_json(&send(origin, &run_url, ""));
        if run["status"] != "running" {
            assert_eq!(run["status"], "succeeded", "{}", run["error"]);
            return run["report"].clone();
        }
        assert!(
            std::time::Instant::now() < deadline,
            "worker did not finish"
        );
        thread::sleep(Duration::from_millis(20));
    }
}

fn make_model_package(path: &Path, revision: &str) -> PathBuf {
    fs::create_dir(path).unwrap();
    let mut gguf = [0; 24];
    gguf[..4].copy_from_slice(b"GGUF");
    fs::write(path.join("diffusion.gguf"), gguf).unwrap();
    fs::write(path.join("encoder.gguf"), gguf).unwrap();
    fs::write(path.join("vae.sft"), b"\x02\0\0\0\0\0\0\0{}").unwrap();
    model::create(
        path,
        revision.to_owned(),
        "fixture".to_owned(),
        "diffusion.gguf".into(),
        "encoder.gguf".into(),
        "vae.sft".into(),
        vec![Source {
            url: "https://example.test/models/test".to_owned(),
            license: "MIT".to_owned(),
            component_ids: vec![],
        }],
    )
    .unwrap()
}

fn send_json(origin: &str, request: &str, request_origin: &str, body: &Value) -> String {
    let body = body.to_string();
    send(
        origin,
        &format!(
            "{request}\r\nOrigin: {request_origin}\r\nContent-Type: application/json\r\nContent-Length: {}",
            body.len()
        ),
        &body,
    )
}

#[track_caller]
fn assert_status(response: &str, status: u16) {
    assert!(
        response.starts_with(&format!("HTTP/1.1 {status} ")),
        "{response}"
    );
}

fn send(origin: &str, request_line: &str, body: &str) -> String {
    let host = origin.strip_prefix("http://").unwrap();
    let mut stream = TcpStream::connect(host).unwrap();
    stream
        .set_read_timeout(Some(Duration::from_secs(5)))
        .unwrap();
    write!(
        stream,
        "{request_line}\r\nHost: {host}\r\nConnection: close\r\n\r\n{body}"
    )
    .unwrap();
    let mut response = String::new();
    stream.read_to_string(&mut response).unwrap();
    response
}

fn response_json(response: &str) -> Value {
    let (_, body) = response.split_once("\r\n\r\n").unwrap();
    serde_json::from_str(body).unwrap()
}

#[test]
fn model_setup_guide_endpoints_work_and_enforce_origin() {
    let directory = tempfile::tempdir().unwrap();
    let root = directory.path().canonicalize().unwrap();
    let ui_dir = root.join("ui");
    fs::create_dir(&ui_dir).unwrap();
    fs::write(ui_dir.join("index.html"), "<title>Arc</title>").unwrap();
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .unwrap();
    let server = LocalServer::bind(ServerConfig {
        ui_dir,
        data_dir: root.join("data"),
        engine: None,
        port: 0,
    })
    .unwrap();
    let origin = server.origin().to_owned();
    let running = runtime.spawn(server.run());

    // 1. GET status returns CN mirror preset + both model packs
    let status = send(&origin, "GET /api/v1/model-setup/status HTTP/1.1", "");
    assert_status(&status, 200);
    let body = response_json(&status);
    assert_eq!(body["mirrors"][0]["id"], "hf-mirror");
    assert_eq!(body["mirrors"][0]["base_url"], "https://hf-mirror.com");
    assert_eq!(body["mirrors"][0]["recommended_for_cn"], true);
    assert_eq!(body["packs"].as_array().unwrap().len(), 3);

    // 2. Foreign origin rejected on mutating setup routes
    let target_dir = root.join("my-models");
    let foreign = send_json(
        &origin,
        "POST /api/v1/model-setup/init-dir HTTP/1.1",
        "https://foreign.test",
        &json!({ "target_dir": target_dir }),
    );
    assert_status(&foreign, 403);

    // 3. Init-dir creates all expected subdirectories
    let init = send_json(
        &origin,
        "POST /api/v1/model-setup/init-dir HTTP/1.1",
        &origin,
        &json!({ "target_dir": target_dir, "pack_id": "all" }),
    );
    assert_status(&init, 200);
    assert!(target_dir.join("diffusion_models").is_dir());
    assert!(target_dir.join("text_encoders").is_dir());
    assert!(target_dir.join("clip_projections").is_dir());
    assert!(target_dir.join("vae").is_dir());
    assert!(target_dir.join("loras").is_dir());

    // 4. Register rejects incomplete directory with clear 400
    let missing_reg = send_json(
        &origin,
        "POST /api/v1/model-setup/register HTTP/1.1",
        &origin,
        &json!({ "pack_id": "z-image-turbo", "target_dir": target_dir }),
    );
    assert_status(&missing_reg, 400);

    // 5. Download rejects non-https custom mirror
    let bad_mirror = send_json(
        &origin,
        "POST /api/v1/model-setup/download HTTP/1.1",
        &origin,
        &json!({
            "pack_id": "z-image-turbo",
            "target_dir": target_dir,
            "mirror": "hf-mirror",
            "custom_mirror_url": "http://insecure.example.com"
        }),
    );
    assert_status(&bad_mirror, 400);

    running.abort();
}
