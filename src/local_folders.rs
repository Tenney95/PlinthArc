use anyhow::{Context, Result, ensure};
use std::path::{Path, PathBuf};

pub(crate) fn existing_directory(path: &Path, label: &str) -> Result<PathBuf> {
    ensure!(
        path.is_absolute(),
        "{label} must be an absolute path on the machine running Arc"
    );
    let path = path
        .canonicalize()
        .with_context(|| format!("{label} does not exist"))?;
    ensure!(path.is_dir(), "{label} must be an existing directory");
    Ok(path)
}

pub(crate) fn desktop_directory(value: &str) -> Result<PathBuf> {
    let path = Path::new(value);
    #[cfg(target_os = "windows")]
    windows::require_local_drive(path)?;
    let path = existing_directory(path, "Folder")?;
    #[cfg(target_os = "windows")]
    let path = windows::win32_directory(&path)?;
    Ok(path)
}

pub(crate) fn choose(start: Option<&str>) -> Result<Option<String>> {
    let start = start.and_then(|value| desktop_directory(value).ok());
    let Some(path) = platform::choose(start.as_deref())? else {
        return Ok(None);
    };
    let path = desktop_directory(&path).context("The selected folder is unavailable")?;
    Ok(Some(path.into_os_string().into_string().map_err(|_| {
        anyhow::anyhow!("The selected folder path is not valid UTF-8")
    })?))
}

pub(crate) fn open(path: &Path) -> Result<()> {
    platform::open(path)
}

#[cfg(target_os = "macos")]
mod platform {
    use super::*;
    use anyhow::bail;
    use std::process::Command;

    const PICKER: &str = r#"
on run argv
    try
        if (count of argv) is 0 then
            set folderChoice to choose folder with prompt "Choose a folder"
        else
            set startFolder to POSIX file (item 1 of argv) as alias
            set folderChoice to choose folder with prompt "Choose a folder" default location startFolder
        end if
        return POSIX path of folderChoice
    on error number -128
        return ""
    end try
end run
"#;

    const IS_PACKAGE: &str = r#"
ObjC.import('AppKit')
function run(argv) { return $.NSWorkspace.sharedWorkspace.isFilePackageAtPath(argv[0]) }
"#;

    pub(super) fn choose(start: Option<&Path>) -> Result<Option<String>> {
        let mut command = Command::new("/usr/bin/osascript");
        command.args(["-e", PICKER, "--"]);
        if let Some(start) = start {
            command.arg(start);
        }
        let output = command
            .output()
            .context("Could not start the macOS folder picker")?;
        ensure!(
            output.status.success(),
            "The macOS folder picker requires a desktop session"
        );
        let mut value = String::from_utf8(output.stdout)
            .context("The selected folder path is not valid UTF-8")?;
        if value.ends_with('\n') {
            value.pop();
        }
        Ok((!value.is_empty()).then_some(value))
    }

    pub(super) fn open(path: &Path) -> Result<()> {
        let package = Command::new("/usr/bin/osascript")
            .args(["-l", "JavaScript", "-e", IS_PACKAGE, "--"])
            .arg(path)
            .output()
            .context("Could not check whether the folder is a macOS package")?;
        let mut command = Command::new("/usr/bin/open");
        ensure!(
            package.status.success(),
            "Could not check whether the folder is a macOS package"
        );
        match package.stdout.as_slice() {
            // Finder reveals packages so a directory named *.app cannot launch as an application.
            b"true\n" => command.args(["-R", "--"]).arg(path),
            b"false\n" => command
                .args(["-a", "/System/Library/CoreServices/Finder.app", "--"])
                .arg(path.join(".")),
            _ => bail!("Could not recognize the folder type reported by macOS"),
        };
        let output = command.output().context("Could not start Finder")?;
        ensure!(output.status.success(), "Finder could not open the folder");
        Ok(())
    }
}

#[cfg(target_os = "windows")]
mod windows {
    use super::*;
    use anyhow::bail;
    use std::{
        os::windows::process::CommandExt,
        path::{Component, Prefix},
        process::Command,
    };

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    const PICKER: &str = r#"
$ErrorActionPreference = 'Stop'
if (-not [Environment]::UserInteractive) { throw 'A Windows desktop session is required.' }
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Windows.Forms
$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
try {
    $dialog.Description = 'Choose a folder'
    $dialog.ShowNewFolderButton = $true
    if ($env:PLINTHARC_FOLDER_PATH) { $dialog.SelectedPath = $env:PLINTHARC_FOLDER_PATH }
    if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
        [Console]::Write($dialog.SelectedPath)
    }
} finally { $dialog.Dispose() }
"#;

    const OPEN: &str = r#"
$ErrorActionPreference = 'Stop'
if (-not [Environment]::UserInteractive) { throw 'A Windows desktop session is required.' }
$shell = New-Object -ComObject Shell.Application
$shell.Explore($env:PLINTHARC_FOLDER_PATH)
"#;

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetDriveTypeW(root: *const u16) -> u32;
    }

    pub(super) fn require_local_drive(path: &Path) -> Result<()> {
        let drive = match path.components().next() {
            Some(Component::Prefix(prefix)) => match prefix.kind() {
                Prefix::Disk(drive) | Prefix::VerbatimDisk(drive) => drive,
                _ => bail!("Only folders on a local Windows drive can be opened"),
            },
            _ => bail!("Folder must be an absolute path on a local Windows drive"),
        };
        ensure!(
            path.is_absolute(),
            "Folder must be an absolute path on a local Windows drive"
        );
        let root = [u16::from(drive), b':' as u16, b'\\' as u16, 0];
        // The drive root is a null-terminated UTF-16 string, as required by GetDriveTypeW.
        let kind = unsafe { GetDriveTypeW(root.as_ptr()) };
        ensure!(
            matches!(kind, 2 | 3 | 5 | 6),
            "Only folders on a local Windows drive can be opened"
        );
        Ok(())
    }

    pub(super) fn win32_directory(canonical: &Path) -> Result<PathBuf> {
        require_local_drive(canonical)?;
        let text = canonical
            .to_str()
            .context("The folder path is not valid UTF-8")?;
        let path = PathBuf::from(text.strip_prefix(r"\\?\").unwrap_or(text));
        ensure!(
            path.canonicalize().ok().as_deref() == Some(canonical),
            "The folder cannot be represented as a Windows Explorer path"
        );
        Ok(path)
    }

    fn powershell(script: &str, path: Option<&Path>) -> Result<std::process::Output> {
        let root = std::env::var_os("SystemRoot")
            .context("The Windows system directory is unavailable")?;
        let program = PathBuf::from(root).join(r"System32\WindowsPowerShell\v1.0\powershell.exe");
        let mut command = Command::new(program);
        command.creation_flags(CREATE_NO_WINDOW).args([
            "-NoProfile",
            "-NonInteractive",
            "-STA",
            "-Command",
            script,
        ]);
        command.env_remove("PLINTHARC_FOLDER_PATH");
        if let Some(path) = path {
            command.env("PLINTHARC_FOLDER_PATH", path);
        }
        command
            .output()
            .context("Could not start Windows PowerShell")
    }

    pub(super) fn choose(start: Option<&Path>) -> Result<Option<String>> {
        let output = powershell(PICKER, start)?;
        ensure!(
            output.status.success(),
            "The Windows folder picker requires a desktop session"
        );
        let value = String::from_utf8(output.stdout)
            .context("The selected folder path is not valid UTF-8")?;
        Ok((!value.is_empty()).then_some(value))
    }

    pub(super) fn open(path: &Path) -> Result<()> {
        let output = powershell(OPEN, Some(path))?;
        ensure!(
            output.status.success(),
            "Windows Explorer could not open the folder"
        );
        Ok(())
    }
}

#[cfg(target_os = "windows")]
use windows as platform;

#[cfg(target_os = "linux")]
mod platform {
    use super::*;
    use std::{
        ffi::OsString,
        io::ErrorKind,
        process::{Command, Output, Stdio},
        thread,
        time::Duration,
    };

    fn require_desktop() -> Result<()> {
        ensure!(
            ["DISPLAY", "WAYLAND_DISPLAY"]
                .into_iter()
                .any(|key| std::env::var_os(key).is_some_and(|value| !value.is_empty())),
            "Folder operations require a Linux graphical desktop session"
        );
        Ok(())
    }

    fn selection(output: Output) -> Result<Option<String>> {
        let diagnostics = String::from_utf8_lossy(&output.stderr).to_ascii_lowercase();
        if [
            "cannot open display",
            "could not connect to display",
            "qt platform plugin",
        ]
        .into_iter()
        .any(|message| diagnostics.contains(message))
        {
            anyhow::bail!("The Linux folder picker could not connect to the graphical desktop");
        }
        // Cancel and closing the window both use exit 1. GTK and Qt may still write warnings.
        if output.status.code() == Some(1) && output.stdout.is_empty() {
            return Ok(None);
        }
        ensure!(
            output.status.success(),
            "The Linux desktop folder picker could not open"
        );
        let mut value = String::from_utf8(output.stdout)
            .context("The selected folder path is not valid UTF-8")?;
        if value.ends_with('\n') {
            value.pop();
        }
        Ok((!value.is_empty()).then_some(value))
    }

    pub(super) fn choose(start: Option<&Path>) -> Result<Option<String>> {
        require_desktop()?;
        let mut zenity = Command::new("zenity");
        zenity.args(["--file-selection", "--directory", "--title=Choose a folder"]);
        if let Some(start) = start {
            let mut filename = OsString::from("--filename=");
            filename.push(start);
            filename.push("/");
            zenity.arg(filename);
        }
        match zenity.output() {
            Ok(output) => return selection(output),
            Err(error) if error.kind() == ErrorKind::NotFound => (),
            Err(error) => return Err(error).context("Could not start Zenity"),
        }
        let home = dirs::home_dir();
        let start = start.or(home.as_deref()).unwrap_or(Path::new("/"));
        let output = Command::new("kdialog")
            .args(["--title", "Choose a folder", "--getexistingdirectory"])
            .arg(start)
            .output()
            .context("Install Zenity or KDialog to choose folders from the browser")?;
        selection(output)
    }

    pub(super) fn open(path: &Path) -> Result<()> {
        require_desktop()?;
        let mut launcher = Command::new("xdg-open")
            .arg(path.join("."))
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .context("Install xdg-open to open folders from the browser")?;
        // Some file managers stay attached to xdg-open until their window closes.
        thread::sleep(Duration::from_millis(200));
        if let Some(status) = launcher
            .try_wait()
            .context("Could not check the file manager launch")?
        {
            ensure!(
                status.success(),
                "The Linux file manager could not open the folder"
            );
        } else {
            thread::spawn(move || {
                let _ = launcher.wait();
            });
        }
        Ok(())
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
mod platform {
    use super::*;
    use anyhow::bail;

    pub(super) fn choose(_: Option<&Path>) -> Result<Option<String>> {
        bail!("The folder picker is unavailable on this platform")
    }

    pub(super) fn open(_: &Path) -> Result<()> {
        bail!("Opening folders is unavailable on this platform")
    }
}
