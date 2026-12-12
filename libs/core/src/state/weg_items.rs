use std::{collections::HashSet, path::PathBuf};

use serde::{Deserialize, Serialize};

use crate::{
    resource::PluginId,
    system_state::{Relaunch, RelaunchArguments},
};

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
#[cfg_attr(all(feature = "gen-binds", not(feature = "salvo")), derive(ts_rs::TS))]
#[serde(default, rename_all = "camelCase")]
pub struct WegItemData {
    /// internal UUID to differentiate items
    pub id: uuid::Uuid,
    /// display name of the item
    pub display_name: String,
    /// Application user model id.
    pub umid: Option<String>,
    /// path to file or program.
    pub path: PathBuf,
    /// the item will persist after all windows are closed
    pub pinned: bool,
    /// this item should not be pinnable
    pub prevent_pinning: bool,
    /// custom information to relaunch this app, if none, UMID or path should be used
    pub relaunch: Option<Relaunch>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(all(feature = "gen-binds", not(feature = "salvo")), derive(ts_rs::TS))]
#[serde(tag = "type")]
pub enum WegItem {
    #[serde(alias = "PinnedApp", alias = "Pinned")]
    DeprecatedOldPinned(OldWegItemData),
    AppOrFile(WegItemData),
    Folder {
        id: uuid::Uuid,
        path: PathBuf,
    },
    Separator {
        id: uuid::Uuid,
    },
    /// Legacy media control. Accepted for migration only; Now Playing lives in the toolbar.
    Media {
        id: uuid::Uuid,
    },
    /// deprecated: migrated to `Plugin { plugin: "@default/weg-start-menu" }` on load
    #[serde(rename = "StartMenu")]
    DeprecatedStartMenu {
        id: uuid::Uuid,
    },
    /// deprecated: migrated to `Plugin { plugin: "@default/weg-show-desktop" }` on load
    #[serde(rename = "ShowDesktop")]
    DeprecatedShowDesktop {
        id: uuid::Uuid,
    },
    /// deprecated: migrated to `Plugin { plugin: "@default/weg-trash-bin" }` on load
    #[serde(rename = "TrashBin")]
    DeprecatedTrashBin {
        id: uuid::Uuid,
    },
    Plugin {
        id: uuid::Uuid,
        plugin: PluginId,
    },
}

impl WegItem {
    pub fn id(&self) -> &uuid::Uuid {
        match self {
            WegItem::DeprecatedOldPinned(data) => &data.id,
            WegItem::AppOrFile(data) => &data.id,
            WegItem::Folder { id, .. } => id,
            WegItem::Separator { id } => id,
            WegItem::Media { id } => id,
            WegItem::DeprecatedStartMenu { id } => id,
            WegItem::DeprecatedShowDesktop { id } => id,
            WegItem::DeprecatedTrashBin { id } => id,
            WegItem::Plugin { id, .. } => id,
        }
    }

    fn set_id(&mut self, identifier: uuid::Uuid) {
        match self {
            WegItem::DeprecatedOldPinned(data) => data.id = identifier,
            WegItem::AppOrFile(data) => data.id = identifier,
            WegItem::Folder { id, .. } => *id = identifier,
            WegItem::Separator { id } => *id = identifier,
            WegItem::Media { id } => *id = identifier,
            WegItem::DeprecatedStartMenu { id } => *id = identifier,
            WegItem::DeprecatedShowDesktop { id } => *id = identifier,
            WegItem::DeprecatedTrashBin { id } => *id = identifier,
            WegItem::Plugin { id, .. } => *id = identifier,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[cfg_attr(all(feature = "gen-binds", not(feature = "salvo")), derive(ts_rs::TS))]
#[serde(default, rename_all = "camelCase")]
#[cfg_attr(all(feature = "gen-binds", not(feature = "salvo")), ts(export))]
pub struct WegItems {
    /// Whether the reordering possible on the weg
    pub is_reorder_disabled: bool,
    pub left: Vec<WegItem>,
    pub center: Vec<WegItem>,
    pub right: Vec<WegItem>,
}

impl WegItems {
    fn migrate_item(item: WegItem) -> Option<WegItem> {
        let mut data = match item {
            WegItem::Media { .. } => return None,
            WegItem::DeprecatedOldPinned(data) => data,
            WegItem::DeprecatedStartMenu { id } => {
                return Some(WegItem::Plugin {
                    id,
                    plugin: "@default/weg-start-menu".into(),
                });
            }
            WegItem::DeprecatedShowDesktop { id } => {
                return Some(WegItem::Plugin {
                    id,
                    plugin: "@default/weg-show-desktop".into(),
                });
            }
            WegItem::DeprecatedTrashBin { id } => {
                return Some(WegItem::Plugin {
                    id,
                    plugin: "@default/weg-trash-bin".into(),
                });
            }
            other => return Some(other),
        };

        // migration step for items before v2.1.6
        if data.subtype == OldWegItemSubtype::UnknownV2_1_6 {
            data.subtype = if data.relaunch_program.to_lowercase().contains(".exe") {
                OldWegItemSubtype::App
            } else if data.path.is_dir() {
                OldWegItemSubtype::Folder
            } else {
                OldWegItemSubtype::File
            };
        }

        if data.subtype == OldWegItemSubtype::Folder {
            return Some(WegItem::Folder {
                id: data.id,
                path: data.path,
            });
        }

        // migration of old scheme before v2.5
        if let Some(args) = &data.relaunch_args
            && data.relaunch_program.contains("explorer")
            && args.to_string().starts_with("shell:AppsFolder")
        {
            data.relaunch_program = args.to_string();
            data.relaunch_args = None;
        }

        if data.relaunch_program.is_empty() {
            data.relaunch_program = data.path.to_string_lossy().to_string();
        }

        let relaunch = Some(Relaunch {
            command: data.relaunch_program,
            args: data.relaunch_args,
            working_dir: data.relaunch_in,
            icon: None,
        });

        Some(WegItem::AppOrFile(WegItemData {
            id: data.id,
            display_name: data.display_name,
            umid: data.umid,
            path: data.path,
            pinned: true,
            prevent_pinning: data.pin_disabled,
            relaunch,
        }))
    }

    fn migrate_items(items: Vec<WegItem>) -> Vec<WegItem> {
        items.into_iter().filter_map(Self::migrate_item).collect()
    }

    pub fn migrate(&mut self) {
        self.left = Self::migrate_items(std::mem::take(&mut self.left));
        self.center = Self::migrate_items(std::mem::take(&mut self.center));
        self.right = Self::migrate_items(std::mem::take(&mut self.right));
    }

    fn sanitize_items(dict: &mut HashSet<uuid::Uuid>, items: Vec<WegItem>) -> Vec<WegItem> {
        let mut result = Vec::new();
        for mut item in items {
            if let WegItem::AppOrFile(data) = &item {
                let should_ensure_path =
                    data.umid.is_none() || data.path.extension().is_some_and(|e| e == "lnk");
                if should_ensure_path && !data.path.exists() {
                    continue;
                }
            }

            if item.id().is_nil() {
                item.set_id(uuid::Uuid::new_v4());
            }

            if !dict.contains(item.id()) {
                dict.insert(*item.id());
                result.push(item);
            }
        }
        result
    }

    pub fn sanitize(&mut self) {
        self.migrate();
        let mut dict = HashSet::new();
        self.left = Self::sanitize_items(&mut dict, std::mem::take(&mut self.left));
        self.center = Self::sanitize_items(&mut dict, std::mem::take(&mut self.center));
        self.right = Self::sanitize_items(&mut dict, std::mem::take(&mut self.right));
    }
}

#[derive(Debug, Serialize)]
#[cfg_attr(all(feature = "gen-binds", not(feature = "salvo")), derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct DockFolderEntry {
    pub path: PathBuf,
    pub name: String,
    pub directory: bool,
    pub created_ms: f64,
    pub modified_ms: f64,
}

// ===================== DEPRECATED STRUCTS =====================

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(all(feature = "gen-binds", not(feature = "salvo")), derive(ts_rs::TS))]
#[cfg_attr(all(feature = "gen-binds", not(feature = "salvo")), ts(repr(enum = name)))]
pub enum OldWegItemSubtype {
    File,
    Folder,
    App,
    #[default]
    UnknownV2_1_6,
}

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(all(feature = "gen-binds", not(feature = "salvo")), derive(ts_rs::TS))]
#[serde(default, rename_all = "camelCase")]
pub struct OldWegItemData {
    /// internal UUID to differentiate items
    pub id: uuid::Uuid,
    /// Subtype of the item (mandatory, but is optional for backward compatibility)
    pub subtype: OldWegItemSubtype,
    /// Application user model id.
    pub umid: Option<String>,
    /// path to file, folder or program.
    pub path: PathBuf,
    /// program to be executed
    pub relaunch_program: String,
    /// arguments to be passed to the relaunch program
    pub relaunch_args: Option<RelaunchArguments>,
    /// path where ejecute the relaunch command
    pub relaunch_in: Option<PathBuf>,
    /// display name of the item
    pub display_name: String,
    /// This intention is to prevent pinned state change, when this is neccesary
    #[serde(skip_deserializing)]
    pub pin_disabled: bool,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn folder_mapping_survives_offline_drives_and_legacy_migration() {
        let id = uuid::Uuid::new_v4();
        let path = PathBuf::from(r"Z:\offline\设计");
        let mut items = WegItems {
            left: vec![],
            center: vec![],
            right: vec![WegItem::DeprecatedOldPinned(OldWegItemData {
                id,
                path: path.clone(),
                subtype: OldWegItemSubtype::Folder,
                ..Default::default()
            })],
            is_reorder_disabled: false,
        };
        items.sanitize();
        let mut loaded: WegItems =
            serde_json::from_value(serde_json::to_value(items).unwrap()).unwrap();
        loaded.sanitize();
        assert!(
            matches!(loaded.right.as_slice(), [WegItem::Folder { id: key, path: dir }] if *key == id && dir == &path)
        );
    }

    #[test]
    fn media_migration_preserves_layout_and_pinned_app_data() {
        let left_id = uuid::Uuid::new_v4();
        let app_id = uuid::Uuid::new_v4();
        let separator_id = uuid::Uuid::new_v4();
        let right_id = uuid::Uuid::new_v4();
        let mut items = WegItems {
            is_reorder_disabled: true,
            left: vec![
                WegItem::Media {
                    id: uuid::Uuid::new_v4(),
                },
                WegItem::Plugin {
                    id: left_id,
                    plugin: "@default/weg-start-menu".into(),
                },
            ],
            center: vec![
                WegItem::AppOrFile(WegItemData {
                    id: app_id,
                    display_name: "Pinned app".into(),
                    umid: Some("MACUI.Test.App".into()),
                    path: "C:\\fake-test-app.exe".into(),
                    pinned: true,
                    prevent_pinning: true,
                    relaunch: None,
                }),
                WegItem::Media {
                    id: uuid::Uuid::new_v4(),
                },
                WegItem::Separator { id: separator_id },
            ],
            right: vec![
                WegItem::Plugin {
                    id: right_id,
                    plugin: "@default/weg-trash-bin".into(),
                },
                WegItem::Media {
                    id: uuid::Uuid::new_v4(),
                },
            ],
        };

        items.sanitize();
        assert!(items.is_reorder_disabled);
        assert_eq!(
            items.left.iter().map(WegItem::id).collect::<Vec<_>>(),
            vec![&left_id]
        );
        assert_eq!(
            items.center.iter().map(WegItem::id).collect::<Vec<_>>(),
            vec![&app_id, &separator_id]
        );
        assert_eq!(
            items.right.iter().map(WegItem::id).collect::<Vec<_>>(),
            vec![&right_id]
        );
        let WegItem::AppOrFile(app) = &items.center[0] else {
            panic!("Pinned app was removed");
        };
        assert!(app.pinned && app.prevent_pinning);
        assert_eq!(app.display_name, "Pinned app");

        let after = serde_json::to_value(&items).unwrap();
        items.sanitize();
        assert_eq!(
            serde_json::to_value(&items).unwrap(),
            after,
            "Migration must be idempotent"
        );
    }

    #[test]
    fn legacy_media_items_still_deserialize_but_are_removed_on_load() {
        let media_id = uuid::Uuid::new_v4();
        let mut items: WegItems = serde_json::from_value(serde_json::json!({
            "left": [], "center": [], "right": [{ "type": "Media", "id": media_id }]
        }))
        .unwrap();
        assert!(matches!(items.right[0], WegItem::Media { .. }));
        items.sanitize();
        assert!(items.left.is_empty() && items.center.is_empty() && items.right.is_empty());
    }
}
