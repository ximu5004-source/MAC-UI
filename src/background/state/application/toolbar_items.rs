use std::{collections::HashSet, sync::LazyLock};

use macui_core::{
    resource::WidgetId,
    state::{ToolbarItem, ToolbarItem2, ToolbarState},
};
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};

use crate::{
    error::{Result, ResultLogExt},
    utils::{atomic_write_file, constants::MACUI_COMMON},
};

pub static TOOLBAR_ITEMS_MANAGER: LazyLock<ToolbarItemsManager> = LazyLock::new(|| {
    let manager = ToolbarItemsManager {
        items: Mutex::new(ToolbarState::default()),
    };
    manager.load().log_error();
    manager
});

pub struct ToolbarItemsManager {
    items: Mutex<ToolbarState>,
}

const ISLAND_PLUGIN: &str = "@macui/tb-dynamic-island";

#[derive(Deserialize, Serialize)]
struct StoredLayout {
    #[serde(rename = "layoutVersion", default)]
    version: u8,
    #[serde(flatten)]
    items: ToolbarState,
}

impl StoredLayout {
    fn upgrade(&mut self) -> bool {
        if self.version >= 1 {
            return false;
        }
        let pinned = self
            .items
            .left
            .iter()
            .chain(&self.items.center)
            .chain(&self.items.right)
            .any(|item| matches!(item, ToolbarItem2::Plugin(id) if id.as_str() == ISLAND_PLUGIN));
        if !pinned {
            self.items
                .center
                .insert(0, ToolbarItem2::Plugin(ISLAND_PLUGIN.into()));
        }
        self.version = 1;
        true
    }
}

impl ToolbarItemsManager {
    pub fn get(&self) -> ToolbarState {
        self.items.lock().clone()
    }

    pub fn write(&self, mut items: ToolbarState) -> Result<()> {
        items.sanitize();
        let path = MACUI_COMMON
            .widget_data_dir(&WidgetId::known_toolbar())
            .join("state.yml");
        // Hold the lock while writing so concurrent saves (one webview per
        // monitor) are serialized instead of racing on the same file.
        let mut guard = self.items.lock();
        let layout = StoredLayout {
            version: 1,
            items: items.clone(),
        };
        atomic_write_file(&path, serde_yaml::to_string(&layout)?.as_bytes())?;
        *guard = items;
        Ok(())
    }

    pub fn load(&self) -> Result<()> {
        let path = MACUI_COMMON
            .widget_data_dir(&WidgetId::known_toolbar())
            .join("state.yml");

        let items = if path.exists() {
            let mut layout: StoredLayout = serde_yaml::from_str(&std::fs::read_to_string(&path)?)?;
            layout.items.sanitize();
            if layout.upgrade() {
                atomic_write_file(&path, serde_yaml::to_string(&layout)?.as_bytes())?;
            }
            layout.items
        } else {
            let mut items = initial_items();
            items.sanitize();
            let layout = StoredLayout {
                version: 1,
                items: items.clone(),
            };
            atomic_write_file(&path, serde_yaml::to_string(&layout)?.as_bytes())?;
            items
        };

        *self.items.lock() = items;
        Ok(())
    }
}

fn initial_items() -> ToolbarState {
    ToolbarState {
        left: vec![
            ToolbarItem2::Plugin("@macui/tb-user-menu".into()),
            ToolbarItem2::Inline(Box::new(ToolbarItem {
                template: "return \"|\"".into(),
                ..Default::default()
            })),
            ToolbarItem2::Plugin("@default/focused-app".into()),
            ToolbarItem2::Inline(Box::new(ToolbarItem {
                scopes: HashSet::from(["FocusedApp".to_owned()]),
                template: "return focusedApp.title ? \"-\" : \"\"".into(),
                ..Default::default()
            })),
            ToolbarItem2::Plugin("@default/focused-app-title".into()),
        ],
        center: vec![
            ToolbarItem2::Plugin("@macui/tb-dynamic-island".into()),
            ToolbarItem2::Plugin("@macui/tb-calendar-popup".into()),
        ],
        right: vec![
            ToolbarItem2::Plugin("@macui/tb-now-playing".into()),
            ToolbarItem2::Plugin("@macui/tb-system-tray".into()),
            ToolbarItem2::Plugin("@macui/tb-keyboard-selector".into()),
            ToolbarItem2::Plugin("@macui/tb-bluetooth-popup".into()),
            ToolbarItem2::Plugin("@macui/tb-network-popup".into()),
            ToolbarItem2::Plugin("@macui/tb-media-popup".into()),
            ToolbarItem2::Plugin("@default/power".into()),
            ToolbarItem2::Plugin("@macui/tb-notifications".into()),
            ToolbarItem2::Plugin("@macui/tb-quick-settings".into()),
        ],
        ..Default::default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn upgrades_saved_layout_once_and_respects_removal() {
        let old = "left: ['@default/power']\ncenter: ['@default/date']\nright: []\n";
        let mut layout: StoredLayout = serde_yaml::from_str(old).unwrap();
        assert!(layout.upgrade());
        assert_eq!(layout.items.center.len(), 2);
        assert_eq!(layout.items.left.len(), 1);
        layout.items.center.remove(0);
        let mut saved: StoredLayout =
            serde_yaml::from_str(&serde_yaml::to_string(&layout).unwrap()).unwrap();
        assert!(!saved.upgrade());
        assert_eq!(saved.items.center.len(), 1);
    }

    #[test]
    fn keeps_existing_island_in_its_chosen_group() {
        let old = "center: []\nright: ['@macui/tb-dynamic-island']\n";
        let mut layout: StoredLayout = serde_yaml::from_str(old).unwrap();
        assert!(layout.upgrade());
        assert!(layout.items.center.is_empty());
        assert_eq!(layout.items.right.len(), 1);
    }
}
