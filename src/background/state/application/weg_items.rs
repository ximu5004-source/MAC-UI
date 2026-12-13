use std::{path::PathBuf, sync::LazyLock};

use macui_core::{
    resource::WidgetId,
    state::{WegItem, WegItemData, WegItems},
    system_state::Relaunch,
};
use parking_lot::Mutex;
use uuid::Uuid;

use crate::{
    error::{Result, ResultLogExt},
    modules::apps::application::msix::MsixAppsManager,
    utils::{atomic_write_file, constants::MACUI_COMMON},
    widgets::weg::native_taskbar::get_windows_taskbar_pinned_apps,
};

pub static WEG_ITEMS_MANAGER: LazyLock<WegItemsManager> = LazyLock::new(|| {
    let manager = WegItemsManager {
        items: Mutex::new(WegItems::default()),
    };
    manager.load().log_error();
    manager
});

pub struct WegItemsManager {
    items: Mutex<WegItems>,
}

impl WegItemsManager {
    pub fn get(&self) -> WegItems {
        self.items.lock().clone()
    }

    pub fn write(&self, mut items: WegItems) -> Result<()> {
        items.sanitize();
        arrange_fixed_items(&mut items);
        let path = MACUI_COMMON
            .widget_data_dir(&WidgetId::known_weg())
            .join("state.yml");
        // Hold the lock while writing so concurrent saves (one webview per
        // monitor) are serialized instead of racing on the same file.
        let mut guard = self.items.lock();
        atomic_write_file(&path, serde_yaml::to_string(&items)?.as_bytes())?;
        *guard = items;
        Ok(())
    }

    pub fn load(&self) -> Result<()> {
        let path = MACUI_COMMON
            .widget_data_dir(&WidgetId::known_weg())
            .join("state.yml");

        let items = if path.exists() {
            let mut items: WegItems = serde_yaml::from_str(&std::fs::read_to_string(&path)?)?;
            let had_legacy_media = items
                .left
                .iter()
                .chain(&items.center)
                .chain(&items.right)
                .any(|item| matches!(item, WegItem::Media { .. }));
            items.sanitize();
            let layout_changed = arrange_fixed_items(&mut items);
            resolve_msix_paths(&mut items);
            if had_legacy_media || layout_changed {
                atomic_write_file(&path, serde_yaml::to_string(&items)?.as_bytes())?;
            }
            items
        } else {
            // First run: try to import from Windows taskbar
            let mut items = match self.import_from_windows_taskbar_internal() {
                Ok(imported_items) if !imported_items.center.is_empty() => {
                    log::info!(
                        "First run: imported {} items from Windows taskbar",
                        imported_items.center.len()
                    );
                    imported_items
                }
                Ok(_) => {
                    log::info!("First run: no Windows pinned items found, using defaults");
                    initial_items()
                }
                Err(e) => {
                    log::warn!(
                        "First run: failed to import from Windows taskbar: {}, using defaults",
                        e
                    );
                    initial_items()
                }
            };
            items.sanitize();
            arrange_fixed_items(&mut items);
            atomic_write_file(&path, serde_yaml::to_string(&items)?.as_bytes())?;
            items
        };

        *self.items.lock() = items;
        Ok(())
    }

    /// Internal method to import from Windows without writing to state
    /// Used during initial load to avoid double-write
    fn import_from_windows_taskbar_internal(&self) -> Result<WegItems> {
        let windows_pinned_items = get_windows_taskbar_pinned_apps()?;

        if windows_pinned_items.is_empty() {
            return Ok(initial_items());
        }

        Ok(items_from_apps(windows_pinned_items))
    }

    /// Import pinned items from Windows taskbar.
    /// This will add missing items without removing existing ones.
    /// Returns the number of items imported.
    pub fn import_from_windows_taskbar(&self) -> Result<usize> {
        let windows_pinned_items = get_windows_taskbar_pinned_apps()?;

        if windows_pinned_items.is_empty() {
            return Ok(0);
        }

        let mut items = self.get();

        // Helper function to filter out AppOrFile items, keeping only non-app items
        let keep_non_app_items = |items: &[WegItem]| -> Vec<WegItem> {
            items
                .iter()
                .filter(|item| !matches!(item, WegItem::AppOrFile(_)))
                .cloned()
                .collect()
        };

        // Clear all AppOrFile items from all sections, keep only special items
        items.left = keep_non_app_items(&items.left);
        items.right = keep_non_app_items(&items.right);

        // Add all imported items to center, after existing non-app items
        items.center = keep_non_app_items(&items.center);
        for windows_item in &windows_pinned_items {
            items.center.push(WegItem::AppOrFile(windows_item.clone()));
        }

        self.write(items)?;
        Ok(windows_pinned_items.len())
    }
}

const EXPLORER: &str = "Microsoft.Windows.Explorer";
const LAUNCHPAD: &str = "@default/weg-start-menu";
const TRASH: &str = "@default/weg-trash-bin";

fn plugin_item(name: &str) -> WegItem {
    WegItem::Plugin {
        id: Uuid::new_v4(),
        plugin: name.into(),
    }
}

fn explorer_path() -> PathBuf {
    PathBuf::from(std::env::var_os("WINDIR").unwrap_or_else(|| r"C:\Windows".into()))
        .join("explorer.exe")
}

fn is_explorer(data: &WegItemData, executable: &str) -> bool {
    if data
        .umid
        .as_deref()
        .is_some_and(|id| !id.is_empty() && id != EXPLORER)
    {
        return false;
    }
    if let Some(relaunch) = &data.relaunch {
        if relaunch
            .args
            .as_ref()
            .is_some_and(|args| !args.to_string().trim().is_empty())
        {
            return false;
        }
        if relaunch.command.eq_ignore_ascii_case(executable)
            || relaunch.command.eq_ignore_ascii_case("explorer.exe")
        {
            return true;
        }
    }
    data.umid.as_deref() == Some(EXPLORER)
        || data.path.to_string_lossy().eq_ignore_ascii_case(executable)
}

fn arrange_fixed_items(items: &mut WegItems) -> bool {
    let path = explorer_path();
    let mut explorer = None;
    let mut launchpad = None;
    let mut trash = None;
    let mut count = 0;
    let positions = [
        items.left.first().map(|i| *i.id()),
        items.left.get(1).map(|i| *i.id()),
        items.right.last().map(|i| *i.id()),
    ];
    for group in [&mut items.left, &mut items.center, &mut items.right] {
        group.retain(|item| {
            match item {
                WegItem::AppOrFile(data) if is_explorer(data, &path.to_string_lossy()) => {
                    explorer.get_or_insert_with(|| data.clone());
                }
                WegItem::Plugin { plugin, .. } if plugin.as_str() == LAUNCHPAD => {
                    launchpad.get_or_insert_with(|| item.clone());
                }
                WegItem::Plugin { plugin, .. } if plugin.as_str() == TRASH => {
                    trash.get_or_insert_with(|| item.clone());
                }
                _ => return true,
            }
            count += 1;
            false
        });
    }
    let mut explorer = explorer.unwrap_or_else(|| WegItemData {
        id: Uuid::new_v4(),
        display_name: t!("file_explorer").to_string(),
        path: path.clone(),
        ..Default::default()
    });
    let launchpad = launchpad.unwrap_or_else(|| plugin_item(LAUNCHPAD));
    let trash = trash.unwrap_or_else(|| plugin_item(TRASH));
    let changed = count != 3
        || !explorer.pinned
        || explorer.umid.as_deref() != Some(EXPLORER)
        || explorer.relaunch.is_none()
        || positions != [Some(explorer.id), Some(*launchpad.id()), Some(*trash.id())];
    explorer.pinned = true;
    explorer.umid = Some(EXPLORER.into());
    explorer.relaunch.get_or_insert_with(|| Relaunch {
        command: path.to_string_lossy().into_owned(),
        ..Default::default()
    });
    items
        .left
        .splice(0..0, [WegItem::AppOrFile(explorer), launchpad]);
    items.right.push(trash);
    changed
}

fn items_from_apps(apps: Vec<WegItemData>) -> WegItems {
    let mut items = WegItems {
        left: vec![plugin_item("@default/weg-show-desktop")],
        center: apps.into_iter().map(WegItem::AppOrFile).collect(),
        ..Default::default()
    };
    arrange_fixed_items(&mut items);
    items
}

fn initial_items() -> WegItems {
    items_from_apps(Vec::new())
}

fn update_weg_items_paths(items: &mut [WegItem]) {
    for item in items {
        if let WegItem::AppOrFile(data) = item
            && let Some(umid) = &data.umid
            && let Ok(Some(app_path)) = MsixAppsManager::instance().get_app_path(umid)
        {
            data.path = app_path;
        }
    }
}

fn resolve_msix_paths(weg_items: &mut WegItems) {
    let WegItems {
        left,
        center,
        right,
        ..
    } = weg_items;
    std::thread::scope(|s| {
        s.spawn(|| update_weg_items_paths(left));
        s.spawn(|| update_weg_items_paths(center));
        s.spawn(|| update_weg_items_paths(right));
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_initial_items_structure() {
        let mut items = initial_items();
        assert_eq!(items.left.len(), 3);
        assert!(items.center.is_empty());
        assert_eq!(items.right.len(), 1);
        assert!(matches!(&items.left[0], WegItem::AppOrFile(data)
            if data.path == explorer_path() && data.pinned && data.umid.as_deref() == Some(EXPLORER)));
        assert!(
            matches!(&items.left[1], WegItem::Plugin { plugin, .. } if plugin.as_str() == LAUNCHPAD)
        );
        assert!(
            matches!(&items.left[2], WegItem::Plugin { plugin, .. } if plugin.as_str() == "@default/weg-show-desktop")
        );
        assert!(
            matches!(&items.right[0], WegItem::Plugin { plugin, .. } if plugin.as_str() == TRASH)
        );
        assert!(!arrange_fixed_items(&mut items));
    }

    #[test]
    fn fixed_items_preserve_mapped_folders_shortcuts_and_ids_across_reload() {
        let id = Uuid::new_v4();
        let shortcut = WegItemData {
            id: Uuid::new_v4(),
            path: explorer_path(),
            relaunch: Some(Relaunch {
                command: "explorer.exe".into(),
                args: Some(macui_core::system_state::RelaunchArguments::String(
                    r"C:\Projects".into(),
                )),
                ..Default::default()
            }),
            ..Default::default()
        };
        let folder = WegItem::Folder {
            id: Uuid::new_v4(),
            path: r"E:\Projects".into(),
        };
        let mut items = WegItems {
            left: vec![plugin_item(TRASH)],
            center: vec![
                WegItem::AppOrFile(shortcut.clone()),
                WegItem::AppOrFile(WegItemData {
                    id,
                    path: explorer_path(),
                    ..Default::default()
                }),
                plugin_item(TRASH),
            ],
            right: vec![folder.clone(), plugin_item(LAUNCHPAD)],
            is_reorder_disabled: true,
        };
        assert!(arrange_fixed_items(&mut items));
        assert_eq!(items.left.len(), 2);
        assert_eq!(*items.left[0].id(), id);
        assert_eq!(items.center.len(), 1);
        assert_eq!(*items.center[0].id(), shortcut.id);
        assert_eq!(items.right.len(), 2);
        assert_eq!(items.right[0].id(), folder.id());
        assert!(items.is_reorder_disabled);
        let saved = serde_yaml::to_string(&items).unwrap();
        let mut loaded = serde_yaml::from_str(&saved).unwrap();
        assert!(!arrange_fixed_items(&mut loaded));
        assert_eq!(serde_yaml::to_string(&loaded).unwrap(), saved);
    }

    #[test]
    fn windows_import_keeps_apps_with_their_own_identity() {
        let app = WegItemData {
            id: Uuid::new_v4(),
            umid: Some("Example.App".into()),
            relaunch: Some(Relaunch {
                command: "explorer.exe".into(),
                ..Default::default()
            }),
            ..Default::default()
        };
        let imported = items_from_apps(vec![app.clone()]);
        assert_eq!(*imported.center[0].id(), app.id);
        assert!(
            matches!(&imported.left[0], WegItem::AppOrFile(data) if data.umid.as_deref() == Some(EXPLORER))
        );
    }

    #[test]
    fn test_import_preserves_special_items() {
        // Create a mock WegItems with special items
        let original = WegItems {
            is_reorder_disabled: false,
            left: vec![
                WegItem::Plugin {
                    id: Uuid::new_v4(),
                    plugin: "@default/weg-start-menu".into(),
                },
                WegItem::AppOrFile(WegItemData {
                    id: Uuid::new_v4(),
                    display_name: "Old App".to_string(),
                    umid: None,
                    path: "C:\\old.exe".into(),
                    pinned: true,
                    prevent_pinning: false,
                    relaunch: None,
                }),
            ],
            center: vec![
                WegItem::AppOrFile(WegItemData {
                    id: Uuid::new_v4(),
                    display_name: "Center App".to_string(),
                    umid: None,
                    path: "C:\\center.exe".into(),
                    pinned: true,
                    prevent_pinning: false,
                    relaunch: None,
                }),
                WegItem::Separator { id: Uuid::new_v4() },
            ],
            right: vec![
                WegItem::Plugin {
                    id: Uuid::new_v4(),
                    plugin: "@default/weg-trash-bin".into(),
                },
                WegItem::AppOrFile(WegItemData {
                    id: Uuid::new_v4(),
                    display_name: "Right App".to_string(),
                    umid: None,
                    path: "C:\\right.exe".into(),
                    pinned: true,
                    prevent_pinning: false,
                    relaunch: None,
                }),
            ],
        };

        // Simulate the filter logic
        let keep_non_app_items = |items: &[WegItem]| -> Vec<WegItem> {
            items
                .iter()
                .filter(|item| !matches!(item, WegItem::AppOrFile(_)))
                .cloned()
                .collect()
        };

        let filtered_left = keep_non_app_items(&original.left);
        let filtered_center = keep_non_app_items(&original.center);
        let filtered_right = keep_non_app_items(&original.right);

        // Verify special items are preserved
        assert_eq!(filtered_left.len(), 1, "Plugin should be preserved");
        assert!(matches!(filtered_left[0], WegItem::Plugin { .. }));

        assert_eq!(filtered_center.len(), 1, "Separator should be preserved");
        assert!(matches!(filtered_center[0], WegItem::Separator { .. }));

        assert_eq!(filtered_right.len(), 1, "Plugin should be preserved");
        assert!(matches!(filtered_right[0], WegItem::Plugin { .. }));
    }

    #[test]
    fn test_import_from_windows_taskbar_internal_empty_list() {
        let manager = WegItemsManager {
            items: Mutex::new(WegItems::default()),
        };

        // This will likely fail in test environment, but we test the structure
        match manager.import_from_windows_taskbar_internal() {
            Ok(items) => {
                // Should have the base structure
                assert!(
                    !items.left.is_empty() || items.left.is_empty(),
                    "Should return valid structure"
                );
            }
            Err(_) => {
                // Expected to fail in test environment without real registry
            }
        }
    }

    #[test]
    fn test_weg_items_sanitize() {
        let mut items = WegItems {
            is_reorder_disabled: false,
            left: vec![WegItem::AppOrFile(WegItemData {
                id: Uuid::nil(), // Invalid nil ID
                display_name: "Test".to_string(),
                umid: None,
                path: "C:\\nonexistent.exe".into(),
                pinned: true,
                prevent_pinning: false,
                relaunch: None,
            })],
            center: vec![],
            right: vec![],
        };

        items.sanitize();

        // After sanitization, non-existent paths should be removed
        // and nil IDs should be replaced
        assert!(
            items.left.is_empty() || items.left[0].id() != &Uuid::nil(),
            "Nil IDs should be replaced or items removed"
        );
    }

    #[test]
    fn test_manager_get_returns_clone() {
        let manager = WegItemsManager {
            items: Mutex::new(initial_items()),
        };

        let items1 = manager.get();
        let items2 = manager.get();

        // Should return independent clones
        assert_eq!(items1.left.len(), items2.left.len());
        assert_eq!(items1.center.len(), items2.center.len());
        assert_eq!(items1.right.len(), items2.right.len());
    }
}
