use std::sync::Once;

use macui_core::{
    handlers::MacUiEvent,
    system_state::{ClipboardData, ClipboardPreview},
};

use crate::{
    app::emit_to_webviews,
    error::{Result, ResultLogExt},
    modules::clipboard::application::ClipboardManager,
    widgets::webview::WidgetWebviewLabel,
    windows_api::input::Keyboard,
};

fn get_clipboard_manager() -> &'static ClipboardManager {
    static TAURI_EVENT_REGISTRATION: Once = Once::new();
    TAURI_EVENT_REGISTRATION.call_once(|| {
        ClipboardManager::subscribe(|_| {
            emit_to_webviews(
                MacUiEvent::ClipboardDataChanged,
                ClipboardManager::instance().get_data(),
            );
        });
    });
    ClipboardManager::instance()
}

/// Starts the clipboard manager (history restore + capture) without registering
/// the webview bridge, which still happens lazily on first command access.
/// Called at startup so history is captured even if no widget requests it.
pub fn init_clipboard_manager() {
    ClipboardManager::instance();
}

#[tauri::command(async)]
pub fn clipboard_get_data() -> ClipboardData {
    get_clipboard_manager().get_data()
}

fn require_island(webview: &tauri::WebviewWindow) -> Result<()> {
    let label = WidgetWebviewLabel::try_from_raw(webview.label())?;
    if label.widget_id.as_str() != "@macui/dynamic-island" {
        return Err("This command is reserved for the Dynamic Island".into());
    }
    Ok(())
}

#[tauri::command(async)]
pub fn clipboard_list(webview: tauri::WebviewWindow) -> Result<Vec<ClipboardPreview>> {
    require_island(&webview)?;
    static REGISTER: Once = Once::new();
    REGISTER.call_once(|| {
        ClipboardManager::subscribe(|_| {
            emit_to_webviews(MacUiEvent::ClipboardHistoryChanged, ());
        });
    });
    Ok(ClipboardManager::instance().previews())
}

#[tauri::command(async)]
pub fn clipboard_copy_files(webview: tauri::WebviewWindow, paths: Vec<String>) -> Result<()> {
    require_island(&webview)?;
    ClipboardManager::copy_files(paths)
}

#[tauri::command(async)]
pub async fn drag_file(webview: tauri::WebviewWindow, path: std::path::PathBuf) -> Result<()> {
    use windows::{
        Win32::{
            Foundation::HWND,
            System::{Com::IDataObject, Ole::DROPEFFECT_COPY},
            UI::Shell::{BHID_DataObject, IShellItem, SHCreateItemFromParsingName, SHDoDragDrop},
        },
        core::HSTRING,
    };
    require_island(&webview)?;
    if !path.is_absolute() || !path.exists() {
        return Err("Invalid file path".into());
    }
    let hwnd = webview.hwnd()?.0 as isize;
    let (send, receive) = tokio::sync::oneshot::channel();
    // The WebView's UI thread owns the pointer and the OLE apartment.
    webview.run_on_main_thread(move || {
        let result = (|| -> Result<()> {
            unsafe {
                let item: IShellItem =
                    SHCreateItemFromParsingName(&HSTRING::from(path.as_os_str()), None)?;
                let data: IDataObject = item.BindToHandler(None, &BHID_DataObject)?;
                SHDoDragDrop(Some(HWND(hwnd as _)), &data, None, DROPEFFECT_COPY)?;
            }
            Ok(())
        })();
        let _ = send.send(result);
    })?;
    receive.await.map_err(|e| e.to_string())?
}

#[tauri::command(async)]
pub fn clipboard_delete_entry(id: String) -> Result<()> {
    ClipboardManager::delete_entry(&id)
}

#[tauri::command(async)]
pub fn clipboard_clear_history() -> Result<()> {
    ClipboardManager::clear_history()
}

#[tauri::command(async)]
pub fn clipboard_pin_entry(id: String) -> Result<()> {
    ClipboardManager::pin_entry(&id)
}

#[tauri::command(async)]
pub fn clipboard_unpin_entry(id: String) -> Result<()> {
    ClipboardManager::unpin_entry(&id)
}

#[tauri::command(async)]
pub fn clipboard_set_content(id: String) -> Result<()> {
    ClipboardManager::set_clipboard_content(&id, false)
}

/// Sets the given history entry as current clipboard content and simulates Ctrl+V
/// so the previously focused window receives a paste event.
/// A small delay is introduced to allow the widget to fully hide and focus to
/// return to the target window before the keystrokes are sent.
///
/// When `plain` is `true`, only plain text is placed on the clipboard, so the
/// target app receives plain text instead of any rich (HTML/RTF/...) content.
#[tauri::command(async)]
pub fn clipboard_paste(id: String, plain: bool) -> Result<()> {
    get_clipboard_manager();
    ClipboardManager::set_clipboard_content(&id, plain)?;
    Keyboard::new().send_keys("{ctrl}v").log_error();
    Ok(())
}
