//! Minimal sd-cli process for verifying the HTTP worker's actual argument vector.
use std::{env, fs};

fn main() {
    let args: Vec<_> = env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        Some("--version") => println!("wiring test engine"),
        Some("--list-devices") => println!("CPU\ttest processor\nCUDA0\ttest graphics device"),
        Some("-M") => {
            let engine = env::current_exe().unwrap();
            let fixtures = engine.parent().unwrap();
            fs::write(fixtures.join("args.txt"), args.join("\n")).unwrap();
            fs::copy(fixtures.join("fixture.png"), "result.png").unwrap();
        }
        _ => std::process::exit(2),
    }
}
