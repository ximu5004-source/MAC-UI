# MAC UI

English · [简体中文](README.zh-CN.md)

MAC UI is a Windows 11 desktop environment developed and maintained by JONA. Keep apps in the Dock or pin them to the top bar, organize desktop files into stacks, and click the black clock capsule to control music, start a focus timer or check system performance.

![MAC UI settings with a capsule title bar, category navigation and per-display controls](documentation/images/mac-ui/current/settings.png)

## Desktop stacks and widgets

- **Organize files.** The desktop brings together items from the user's and public Desktop folders. Group them by type, define a stack with extension rules, or map a stack to a real folder. Dropping a file into a mapped folder moves it on disk. Sort stacks by name, type, time or size, or browse recent and frequently used files.
- **Arrange the desktop.** Drag a stack by its title bar, resize its edges or collapse it. Adjust icon size and spacing, keep a layout per display, and restore a layout backup. Grid snapping controls placement, while a separate switch shows the alignment guides. Drag stacks between displays or snap them to neighboring edges. Hold Shift during a drag to bypass snapping. Stacks and widgets have independent position locks.
- **Use Windows file commands.** Rectangle, Ctrl and Shift selection work with copy, cut, paste, rename, open file location and recycle. Right-clicking the desktop background opens the Windows Shell menu with its registered extensions and a MAC UI submenu for desktop organization.
- **Place individual widgets.** In **Settings → Desktop**, enable weather, to-do, clock and calendar cards separately. Weather searches by city and shows current, high and low temperatures from Open-Meteo. Add, check off or remove tasks. The clock includes the local date and the day's progress. Drag a card onto the grid and release to save its position.

![Weather, clock, to-do and calendar cards with sample data](documentation/images/mac-ui/current/desktop-widgets.png)

## Top bar, system tray and Dynamic Island

Unlock the top bar to reorder modules across its left, center and right sections. It can show the foreground app and title, virtual desktops, current track, CPU, memory, disk, network, battery and clock. Pin a tray app from the icon grid. Left-click its icon to open or restore the app, or right-click for its native tray menu.

Enable or open the Dynamic Island under **Settings → Top bar and notifications**. The solid black capsule holds the date and time. The panel expands downward from the same spot and retracts into the clock. Click to open, or configure hover delay, collapse on pointer exit, animation speed and spring motion. The animation respects the system's reduced-motion preference.

| Tab | What you can do |
| --- | --- |
| Activity | View the current track and its artwork, play or pause, and skip between tracks. |
| Calendar | Browse months, check the day's progress and set a countdown to a date. |
| Pomodoro | Choose focus, short break or long break, select a duration, then start, pause or resume. A progress ring, rolling seconds and a breathing animation follow the timer. The remaining time stays visible in the collapsed capsule. |
| Performance | Four cards chart up to 60 seconds of CPU, memory, GPU and network activity. Memory shows used and total capacity. Network separates receive and send rates. GPU shows the busiest engine or indicates when the driver has no reading. The cards form a single column in a narrow panel. |
| Clipboard | Search local history and select an entry to copy it again. Pin entries to keep them when clearing history, or send files to the file shelf. |
| File shelf | Drop files on the capsule or panel, or select Add files. Drag items out, copy one or all files, or reveal them in Explorer. The shelf stores paths. Removing an entry keeps the original file. |

| Pomodoro | Performance |
| --- | --- |
| ![Focus timer with a progress ring and pause button](documentation/images/mac-ui/current/pomodoro.png) | ![CPU, memory, GPU and network charts](documentation/images/mac-ui/current/performance.png) |

## Dock, Launchpad and window switching

- **Dock.** Pin apps and files, add separators, or import Windows taskbar pins. Group running windows or show them separately. Hover over previews to select or close a window. Adjust position, size, spacing, glass opacity, middle-click behavior and which items appear per monitor. Auto-hide supports screen-edge activation and configurable delays. Window animations offer native and Genie modes, subject to performance and system animation settings.
- **Folders.** Drag a directory onto the Dock or right-click and select Map folder. Click to open or close it. Right-click its icon to choose Folder or Stack, a sort order, and a view. Fan uses a transparent background. Grid and List use Liquid Glass. Automatic chooses a view based on the item count and Dock position. Browse subfolders, press Ctrl+F to search, or open the folder in Explorer. Unmapping keeps the directory.
- **Icon motion.** Apps, Launchpad, folders and Trash magnify as the pointer approaches. An app icon bounces during launch until its window appears. Both effects respect reduced motion.
- **Launchpad.** Enable it to open the app grid from the Dock or with a standalone press and release of the Windows key. Windows shortcuts such as Win + E and Win + D remain available. Search across applications, switch between All Apps and Favorites, import Start menu entries, drag to reorder, or create folders. An open folder has its own view. Clearing Favorites can be undone.
- **Windows and virtual desktops.** Alt + Tab cycles forward and Alt + Shift + Tab cycles back. Ctrl + Alt + Tab keeps the switcher open while you choose a window. You can limit it to the current monitor. Win + Tab opens the workspace overview, and the top bar can represent desktops by name, number or dots. Keyboard shortcuts are configurable.

## Notifications, Control Center and wallpaper

| Feature | Controls and behavior |
| --- | --- |
| Notifications | The center collects Windows notifications and alerts exposed by WeChat, WeCom, DingTalk and Feishu/Lark. WeChat and WeCom icons fade out and back in with a linear animation when signaling a new message. Open the client from a notification, dismiss an item or clear the list. Popups respect Do Not Disturb. |
| Control Center | Adjust volume, choose a speaker or microphone, use the per-app mixer, or manage Wi-Fi, Bluetooth pairing, mobile hotspot and keyboard input. Compatible hardware exposes brightness and HDR. Dark mode and Night light are available here too. |
| System panels | Enable flyouts for volume, brightness, media, workspace changes and notifications individually. Calendar, user and power panels share rounded surfaces. Session actions such as shutdown open a confirmation with Cancel focused first. |
| Wallpaper | Set playlists for monitors and workspaces, change the rotation interval, shuffle or fit, and pause playback when covered. Flip or blur a wallpaper. The default preview follows the system accent color. |

## Settings and local data

Six categories organize Desktop, Dock and Launchpad, Top bar and notifications, Windows and shortcuts, Appearance, and System. Ctrl + K opens search. The title capsule and outer window have concentric corners. The layout reflows at narrower widths. Choose original or higher-contrast glass. Dock menus and submenus adapt text, icon and divider colors to the background. Desktop stacks and their control bar also have adjustable opacity and frost. Settings can be saved or reverted, and closing with pending changes prompts first.

System settings include startup, language, date format, first day of the week, per-monitor settings, application rules, hardware acceleration, game mode and system polling. Preferences and desktop layouts are stored locally. Everyday use requires no cloud account. Load, unload or bundle local widgets, plugins and wallpapers with `macui-cli`, and share them as `.maui` files. [Resource authoring guide](documentation/resource-guidelines.md)

## Versions and development

This page describes `main`. The local 4.3.8 installer includes the Pomodoro and performance views. The category-based settings UI, retirement of the window layout tool and artwork refresh are subsequent source changes. Screenshots show the application UI, some with sample data. Public versions and their attachments are listed in [GitHub Releases](https://github.com/ximu5004-source/MAC-UI/releases). See the [changelog](changelog.md) for version details.

The x64 desktop app uses WebView2. Rust and Tauri host the app, Svelte and React/Preact provide its web interfaces, and C#, WPF and .NET Framework 4.8 power the native desktop organizer. On Windows, install Node.js, npm, Deno, the Rust MSVC toolchain, C++ Build Tools, the Windows SDK and WebView2. From the repository root, run the following commands.

```powershell
npm install
npm run build:ui
npm run type-check
cargo check --workspace
npm run dev
```

[Native desktop implementation](documentation/NATIVE-DESKTOP.md) · [Notification sources and behavior](documentation/COMMUNICATION-NOTIFICATIONS.md) · [Launchpad interaction](src/ui/svelte/apps-menu/README.md) · [Widget SDK](libs/core/readme.md)

## License and attribution

[GNU AGPL-3.0-or-later](LICENSE) · [Copyright and third-party notices](NOTICE.md) · [Source provenance](SOURCE-PROVENANCE.json)
