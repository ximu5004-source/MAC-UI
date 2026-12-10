# MAC UI

English · [简体中文](README.zh-CN.md)

MAC UI is JONA’s desktop customization project for Windows 11. Pin an app to the top bar, open it from the Dock, or group files into desktop stacks. The Dynamic Island expands from the clock to show media, a calendar, a Pomodoro timer and live system performance.

![MAC UI settings with a capsule title bar and category navigation](documentation/images/mac-ui/current/settings.png)

## Dynamic Island

Choose **Pomodoro** for a focus session, a short break or a long break. The ring tracks the time remaining, and the clock capsule keeps the timer visible when the panel closes. **Performance** charts CPU load, memory use, GPU activity and network traffic over the last minute.

| Pomodoro | Performance |
| --- | --- |
| ![Focus timer with a progress ring and pause button](documentation/images/mac-ui/current/pomodoro.png) | ![CPU, memory, GPU and network charts](documentation/images/mac-ui/current/performance.png) |

## Desktop and Dock

- Drag a stack by its title to move it. Weather, to-do, calendar and clock widgets can snap to the desktop grid.
- The desktop context menu includes Windows shell commands alongside MAC UI’s organization controls.
- Adjust the Dock’s size and appearance, pin frequently used apps to the top bar, or press the configured shortcut to open Launchpad.
- Settings groups desktop, Dock, top bar, shortcuts, appearance and system preferences. Per-display wallpaper, toolbar and Dock controls are under **System**.

![Native desktop widgets showing weather, a clock, to-dos and a calendar](documentation/images/mac-ui/current/desktop-widgets.png)

Screenshots show the application with sample data. See the [changelog](changelog.md) for the differences between 4.3.8 and the current source.

## Install and develop

Windows x64 packages are listed on the [releases page](https://github.com/ximu5004-source/MAC-UI/releases). Check the version and assets attached to each release. Updates are manual and require the WebView2 runtime.

The desktop organizer uses C#, .NET Framework 4.8 and WPF. The shell uses Rust and Tauri, with Svelte and React interfaces. On Windows, install Node.js, npm, Deno, the Rust MSVC toolchain, Microsoft C++ Build Tools, the Windows SDK and WebView2. From the repository root, run:

```powershell
npm install
npm run build:ui
npm run type-check
cargo check --workspace
npm run dev
```

For native builds and packaging, see the [desktop development guide](documentation/NATIVE-DESKTOP.md) and [resource signing code](src/build.rs). The [Launchpad guide](documentation/LAUNCHPAD.md) and [system panels guide](documentation/MAC-PANELS.md) describe the corresponding controls.

## License and credits

[GNU AGPL-3.0-or-later](LICENSE) · [Copyright and third-party notices](NOTICE.md) · [Source provenance](SOURCE-PROVENANCE.json)
