use std::{sync::atomic::Ordering, time::Duration};

use macui_core::{
    resource::WidgetId,
    state::{ToolbarItem2, ToolbarState, WidgetInstanceMode},
};

use crate::{
    get_tokio_handle,
    state::application::{FULL_STATE, TOOLBAR_ITEMS_MANAGER},
    widgets::{
        manager::{GAME_MODE_ACTIVE, WIDGET_MANAGER},
        webview::WidgetWebviewLabel,
    },
};

// The toolbar can contain the same control on several monitors. Prepare each
// singleton once, without emitting a trigger or changing the foreground window.
const PANELS: &[(&str, &str)] = &[
    ("@macui/tb-quick-settings", "@macui/quick-settings"),
    ("@macui/tb-notifications", "@macui/notifications"),
    ("@macui/tb-media-popup", "@macui/media-popup"),
    ("@macui/tb-network-popup", "@macui/network-popup"),
    ("@macui/tb-bluetooth-popup", "@macui/bluetooth-popup"),
    ("@macui/tb-keyboard-selector", "@macui/keyboard-selector"),
    ("@macui/tb-system-tray", "@macui/system-tray"),
];

fn configured_panels(layout: &ToolbarState) -> Vec<WidgetId> {
    PANELS
        .iter()
        .filter_map(|&(plugin, panel)| {
            layout
                .left
                .iter()
                .chain(&layout.center)
                .chain(&layout.right)
                .any(|item| matches!(item, ToolbarItem2::Plugin(id) if id.as_str() == plugin))
                .then(|| panel.into())
        })
        .collect()
}

pub(crate) fn prepare(toolbar: WidgetWebviewLabel) {
    get_tokio_handle().spawn(async move {
        // Leave the initial desktop paint and window placement ahead of the panels.
        tokio::time::sleep(Duration::from_millis(600)).await;
        for id in configured_panels(&TOOLBAR_ITEMS_MANAGER.get()) {
            if GAME_MODE_ACTIVE.load(Ordering::Acquire) || !WIDGET_MANAGER.is_ready(&toolbar) {
                break;
            }
            if !FULL_STATE.load().is_widget_enabled(&id) {
                continue;
            }
            WIDGET_MANAGER.deployments.get(&id, |deployment| {
                if deployment.definition.lazy
                    && deployment.definition.instances == WidgetInstanceMode::Single
                {
                    deployment.start_webview(&WidgetWebviewLabel::new(&id, None, None));
                }
            });
            tokio::time::sleep(Duration::from_millis(350)).await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_configured_singleton_panels_are_prepared_once() {
        let mut toolbar = ToolbarState::default();
        assert!(configured_panels(&toolbar).is_empty());
        toolbar
            .left
            .push(ToolbarItem2::Plugin("@macui/tb-system-tray".into()));
        toolbar
            .center
            .push(ToolbarItem2::Plugin("@macui/tb-dynamic-island".into()));
        toolbar
            .right
            .push(ToolbarItem2::Plugin("@macui/tb-system-tray".into()));
        toolbar
            .right
            .push(ToolbarItem2::Plugin("@macui/tb-media-popup".into()));
        assert_eq!(
            configured_panels(&toolbar),
            vec![
                WidgetId::from("@macui/media-popup"),
                WidgetId::from("@macui/system-tray")
            ]
        );
    }
}
