use std::{
    collections::HashMap,
    path::{Path, PathBuf},
};

use macui_core::{
    handlers::MacUiEvent,
    rect::Rect,
    state::{DockFolderEntry, WegItem, WegItemData},
};
use tauri_plugin_shell::ShellExt;

use crate::{
    app::{emit_to_webviews, get_app_handle},
    error::Result,
    state::application::WEG_ITEMS_MANAGER,
    windows_api::{WindowsApi, window::Window},
};
use windows::Win32::UI::WindowsAndMessaging::WM_CLOSE;

#[tauri::command(async)]
pub fn weg_close_app(hwnd: isize) -> Result<()> {
    let window = Window::from(hwnd);
    WindowsApi::post_message(window.hwnd(), WM_CLOSE, 0, 0)?;
    Ok(())
}

#[tauri::command(async)]
pub fn weg_kill_app(hwnd: isize) -> Result<()> {
    let window = Window::from(hwnd);
    get_app_handle()
        .shell()
        .command("taskkill.exe")
        .args(["/F", "/PID", &window.process().id().to_string()])
        .spawn()?;
    Ok(())
}

#[tauri::command(async)]
pub fn weg_toggle_window_state(
    hwnd: isize,
    was_focused: bool,
    minimize_target: Option<Rect>,
) -> Result<()> {
    let window = Window::from(hwnd);
    // was_focused is intented to know if the window was focused before click on the dock item
    // on click the items makes the dock being focused.
    let target = minimize_target.or_else(|| super::genie::targets::target_for(window));
    super::genie::toggle(window, was_focused, target)
}

/// Only the actual Dock webview may publish physical positions of its icons.
#[tauri::command(async)]
pub fn weg_set_window_animation_targets(
    webview: tauri::WebviewWindow,
    targets: HashMap<isize, Rect>,
) -> Result<()> {
    super::genie::targets::set_targets(webview, targets)
}

#[tauri::command(async)]
pub fn weg_pin_item(path: PathBuf) -> Result<()> {
    if path.is_dir() && path.is_absolute() {
        let folder = WegItem::Folder {
            id: uuid::Uuid::new_v4(),
            path,
        };
        emit_to_webviews(MacUiEvent::WegAddFolder, folder);
        return Ok(());
    }
    if !path.is_file() {
        return Err("Invalid path".into());
    }

    let umid = WindowsApi::get_file_umid(&path).ok();
    let display_name = WindowsApi::get_executable_display_name(&path).unwrap_or_else(|_| {
        path.file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "Unknown".to_string())
    });

    let item = WegItemData {
        id: uuid::Uuid::new_v4(),
        display_name,
        umid,
        path,
        pinned: true,
        prevent_pinning: false,
        relaunch: None,
    };

    emit_to_webviews(MacUiEvent::WegAddItem, &item);
    Ok(())
}

#[tauri::command(async)]
pub async fn weg_read_folder(
    webview: tauri::WebviewWindow,
    path: PathBuf,
) -> Result<Vec<DockFolderEntry>> {
    check_folder_access(&webview, &path)?;
    tokio::task::spawn_blocking(move || read_folder(path))
        .await
        .map_err(|e| e.to_string())?
}

fn check_folder_access(webview: &tauri::WebviewWindow, path: &Path) -> Result<()> {
    let label = crate::widgets::webview::WidgetWebviewLabel::try_from_raw(webview.label())?;
    let allowed = match label.widget_id.as_str() {
        "@macui/weg-preview" => true,
        "@macui/weg" => {
            // The Dock only needs the first level of a pinned stack.
            let items = WEG_ITEMS_MANAGER.get();
            let mut all = items.left.iter().chain(&items.center).chain(&items.right);
            all.any(|item| matches!(item, WegItem::Folder { path: mapped, .. } if mapped == path))
        }
        _ => false,
    };
    if !allowed || !path.is_absolute() {
        return Err("Directory browsing is limited to the Dock folder panel".into());
    }
    Ok(())
}

#[tauri::command(async)]
pub async fn weg_folder_thumbnail(
    webview: tauri::WebviewWindow,
    path: PathBuf,
) -> Result<Option<String>> {
    check_folder_access(&webview, path.parent().ok_or("Missing parent directory")?)?;
    // Limit simultaneous thumbnail providers across monitors and stacks.
    static SLOTS: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(3);
    let permit = SLOTS.acquire().await.map_err(|e| e.to_string())?;
    tokio::task::spawn_blocking(move || {
        let _permit = permit;
        folder_thumbnail(&path).ok()
    })
    .await
    .map_err(|e| e.to_string().into())
}

fn folder_thumbnail(path: &Path) -> Result<String> {
    use crate::{utils::icon_extractor::convert_hbitmap_to_rgba_image, windows_api::Com};
    use std::os::windows::fs::MetadataExt;
    use windows::Win32::{
        Foundation::SIZE,
        Storage::FileSystem::{
            FILE_ATTRIBUTE_OFFLINE, FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS,
            FILE_ATTRIBUTE_RECALL_ON_OPEN,
        },
        UI::Shell::{IShellItemImageFactory, SIIGBF_THUMBNAILONLY},
    };
    use windows_core::{Interface, Owned};

    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();
    if !matches!(
        ext.as_str(),
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "bmp" | "heic" | "avif" | "tif" | "tiff"
    ) {
        return Err("Unsupported thumbnail".into());
    }
    let meta = path.symlink_metadata()?;
    let offline = FILE_ATTRIBUTE_OFFLINE.0
        | FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS.0
        | FILE_ATTRIBUTE_RECALL_ON_OPEN.0;
    if !meta.is_file() || meta.file_attributes() & offline != 0 {
        return Err("Not a local image".into());
    }
    Com::run_with_mta_context(|| {
        let factory: IShellItemImageFactory = WindowsApi::get_shell_item(path)?.cast()?;
        let size = SIZE { cx: 128, cy: 128 };
        let bitmap = unsafe { Owned::new(factory.GetImage(size, SIIGBF_THUMBNAILONLY)?) };
        let image = convert_hbitmap_to_rgba_image(*bitmap)?;
        WindowsApi::dynamic_image_to_webp_base64(image.into())
    })
}

fn read_folder(path: PathBuf) -> Result<Vec<DockFolderEntry>> {
    use std::os::windows::fs::MetadataExt;
    use windows::Win32::Storage::FileSystem::{FILE_ATTRIBUTE_HIDDEN, FILE_ATTRIBUTE_SYSTEM};

    let timestamp = |time: std::io::Result<std::time::SystemTime>| {
        time.ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map_or(0.0, |t| t.as_millis() as f64)
    };
    let mut entries = Vec::new();
    for item in std::fs::read_dir(path)? {
        let item = item?;
        let Ok(meta) = item.metadata() else { continue };
        if meta.file_attributes() & (FILE_ATTRIBUTE_HIDDEN.0 | FILE_ATTRIBUTE_SYSTEM.0) != 0 {
            continue;
        }
        entries.push(DockFolderEntry {
            name: item.file_name().to_string_lossy().into_owned(),
            path: item.path(),
            directory: meta.is_dir(),
            created_ms: timestamp(meta.created()),
            modified_ms: timestamp(meta.modified()),
        });
    }
    Ok(entries)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stack_preview_uses_a_bounded_shell_thumbnail() {
        use base64::{Engine, engine::general_purpose::STANDARD};

        let path = std::env::temp_dir().join(format!("{}.png", uuid::Uuid::new_v4()));
        image::RgbImage::from_pixel(512, 320, image::Rgb([72, 150, 202]))
            .save(&path)
            .unwrap();
        let result = folder_thumbnail(&path);
        std::fs::remove_file(&path).unwrap();
        let bytes = STANDARD.decode(result.unwrap()).unwrap();
        let preview = image::load_from_memory(&bytes).unwrap();
        assert!(preview.width() <= 128 && preview.height() <= 128);
        assert!(preview.width() > preview.height());
        assert!(folder_thumbnail(Path::new("not-an-image.exe")).is_err());
    }

    #[test]
    fn directory_listing_is_one_level_and_refreshes() {
        let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        let folder = root.join("子目录");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("inner.txt"), b"inside").unwrap();
        let items = read_folder(root.clone()).unwrap();
        assert_eq!(items.len(), 1);
        assert!(items[0].directory);
        assert_eq!(items[0].path, folder);
        let file = root.join("item 2.txt");
        std::fs::write(&file, b"hello").unwrap();
        let refreshed = read_folder(root.clone()).unwrap();
        assert!(
            refreshed
                .iter()
                .any(|item| item.path == file && !item.directory)
        );
        assert!(read_folder(file.clone()).is_err());
        std::fs::remove_file(file).unwrap();
        std::fs::remove_file(folder.join("inner.txt")).unwrap();
        std::fs::remove_dir(folder).unwrap();
        std::fs::remove_dir(root).unwrap();
    }
}

#[tauri::command(async)]
pub fn weg_import_pinned_taskbar_items() -> Result<usize> {
    let count = WEG_ITEMS_MANAGER.import_from_windows_taskbar()?;

    // Emit event to notify all webviews about the updated items
    if count > 0 {
        let items = WEG_ITEMS_MANAGER.get();
        emit_to_webviews(MacUiEvent::WegItemsChanged, items);
    }

    Ok(count)
}
