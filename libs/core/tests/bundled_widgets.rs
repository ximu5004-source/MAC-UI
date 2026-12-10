use std::path::Path;

use macui_core::{resource::MacUiResource, state::Widget};

#[tokio::test]
async fn bundled_widgets_load_with_the_runtime_schema() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../src/static/widgets");
    for entry in std::fs::read_dir(root).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            Widget::load(&path)
                .await
                .unwrap_or_else(|error| panic!("{}: {error}", path.display()));
        }
    }
}

#[test]
fn legacy_settings_cannot_restart_window_layout_or_disable_other_widgets() {
    use macui_core::{resource::WidgetId, state::Settings};

    let mut settings = Settings::default();
    let retired = WidgetId::known_wm();
    settings.by_widget.wm.enabled = true;
    assert!(!settings.is_widget_enabled(&retired));
    settings.by_widget.set_enabled(&retired, true);
    assert!(!settings.is_widget_enabled(&retired));
    let switcher: WidgetId = "@macui/task-switcher".into();
    settings.by_widget.set_enabled(&switcher, true);
    assert!(settings.is_widget_enabled(&switcher));
    let directory = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../src/static/widgets");
    assert!(!directory.join("window-manager/metadata.yml").exists());
    assert!(directory.join("task-switcher/metadata.yml").is_file());
}
