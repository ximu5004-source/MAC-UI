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
