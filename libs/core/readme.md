# MAC UI widget SDK

The MAC UI workspace builds `@macui/lib` from this directory. Its Rust types describe widget settings, resources, commands and events. The TypeScript API lets a widget initialize its webview, call the desktop host and subscribe to changes.

From this directory, run `deno task build:rs` to regenerate the TypeScript bindings after a Rust API change. Run `deno task build:npm` to build the local npm package used by the frontend. The root package points to `libs/core/npm`.

See the [widget runtime guide](../../documentation/widget-js-api.md), [resource guide](../../documentation/resource-guidelines.md) and [package metadata](deno.json).
