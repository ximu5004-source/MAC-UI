# Changelog

## [4.3.9] — 2026-12-13

- 文件资源管理器和启动台固定在 Dock 左端。分隔线右侧依次显示未固定的运行中应用、映射文件夹和回收站。
- Dock 文件夹按目录记住视图和排序。扇形视图沿弧线滚动，列表、网格和自动视图可以随时切换。可在「Dock 与启动台」预览和调整图标放大与启动弹跳。
- 桌面整理盒在完全透明时也能从标题栏拖动。按 Esc 取消移动，折叠后移动会保留展开高度。映射目录恢复访问后会自动刷新。
- 顶部栏提前加载已启用的常用面板，关闭面板后保留窗口供再次打开。关闭磨砂效果时，桌面整理盒和控制条不再创建额外的磨砂窗口。
- 设置支持浅色、深色和跟随系统的自动模式。同一类别的选项在一页中连续排列，可按 Ctrl + K 搜索。

- 替换随程序提供的桌面、文件夹、音乐、开始菜单与回收站等图标，更新默认壁纸预览，清理旧宣传素材。

- 移除窗口布局工具、专用快捷键和按应用的平铺规则。

## [4.3.8] — 2026-12-10

- 灵动岛新增独立的「番茄钟」页，支持专注、短休息和长休息。黑色表盘显示剩余时间和进度，动效跟随计时、暂停与完成状态，并尊重系统的减少动态效果设置。

- 修复灵动岛配置读取失败导致设置入口与顶栏胶囊消失的问题。在「设置 → 顶部栏与通知」中可以启用、调整和打开灵动岛。
- 天气、待办、日历和时钟现在支持桌面网格吸附。拖动预览与松手后保存的位置一致，关闭「网格吸附」可自由摆放。
- 灵动岛性能页扩大为实时仪表盘，显示 CPU、内存用量、GPU 和网络收发速率，并绘制最近 60 秒的趋势。

## [4.3.7] — 2026-12-10

- 单击顶栏应用图标可打开对应的软件，已最小化的窗口会恢复到前台。右键仍可打开该图标的原生托盘菜单。

## [4.3.6] — 2026-12-10

- 灵动岛将日期和时间合入纯黑顶栏胶囊，从胶囊原位展开和收起。
- 展开后可切换活动、日历和性能，查看今日进度、设置倒数日、控制音乐和专注计时，或查看 CPU 和内存占用。

## [4.3.5] — 2026-12-10

- 灵动岛支持延迟悬停展开、移出自动收起、动画速度和轻微回弹。空闲胶囊可显示本地时间。
- 灵动岛展开面板显示日期、时间、媒体和专注计时，动画遵循 Windows 减少动态效果设置。
- 「桌面小组件」新增可单独移动的本地时钟，显示日期和今日进度。首次启用多张卡片时按实际高度排列，空间不足时自动换列。

## [4.3.4] — 2026-12-08

- 设置里的「桌面」可以开关天气、待办事项和日历，每张卡片可单独拖动并记住位置。小组件位置可独立锁定。
- 在「顶部栏与通知」中可以直接打开灵动岛。升级旧布局时会将入口加入顶栏，已有模块保留原位。
- 微信和企业微信的新消息图标在线性渐隐与渐显之间循环，按钮位置保持稳定。

## [4.3.3] — 2026-11-24

- 使用优化的 Release 构建，主程序与后台服务以 Windows 图形程序运行。
- 保留完整 Windows 原生桌面菜单、MAC UI 桌面子菜单及菜单文字明暗自适应。
- 内置资源使用发布密钥签名，并在启动时校验签名与文件完整性。

## [4.3.2] — 2026-11-23

- Dock 右键菜单及子菜单根据背景亮度自动选择浅色或深色文字、图标与分隔线。
- 桌面空白处保留完整 Windows 原生菜单、第三方菜单项与 MAC UI 桌面子菜单。
- Windows 返回参数错误时检查已生成菜单的结构与命令编号，继续使用有效的原生菜单。
- 配置文件原子替换支持短暂文件占用重试，并保留布局备份。

## [4.3.1] — 2026-11-23

- 安装包附带 Microsoft Visual C++ 与 WebView2 离线安装程序，按需准备运行依赖。
- 桌面右键菜单使用标准 Windows 菜单参数，保留原生菜单项与 MAC UI 桌面入口。
- 整理盒按鼠标位置连续移动，支持跨显示器拖动和不同缩放比例。
- 整理盒边缘吸附范围为 12 DIP，按住 Shift 可临时关闭吸附，松手后保留当前位置。
- 整理盒使用显示器可用区域，折叠状态下保留展开高度。
- 桌面操作日志包含 Windows 版本、接口名称和错误码。

## [4.3.0] — 2026-11-23

- 桌面管理采用 C#、WPF 与 Windows Shell，支持文件拖放、整理盒分组、映射文件夹和原生文件操作。
- 整理盒、菜单和控制条使用可调透明度与磨砂强度的玻璃材质。
- 整理盒支持边缘吸附、网格、布局锁定和覆盖式自动隐藏滚动条。
- 框选覆盖整理盒的完整内容区域，拖动文件时显示跟随指针的原生图像。
- 桌面、整理盒和控制条保持在普通窗口下方，不单独出现在任务栏与 Alt+Tab 中。
- 桌面设置集中到 MAC UI 设置页，窗口按钮使用居中的矢量图标。
- 退出时等待文件操作结束，恢复 Explorer 桌面图标，并结束桌面管理与服务进程。

## [4.2.0] — 2026-11-22

- 设置按桌面、Dock 与启动台、顶部栏、窗口、外观和系统分类，采用卡片与二级页面。
- 设置窗口使用可透出背景的液态玻璃，提供蓝色强调色、红色退出按钮和圆形窗口按钮。
- 设置内页采用紧凑分栏布局，将相关选项集中排列，支持搜索与键盘操作。
- 增加桌面整理的排列方式、图标大小、网格、吸附和布局锁定设置。
- 统一右键菜单与通知浮层的玻璃效果，优化系统托盘图标的居中显示。
- 调整音频设备的媒体与通话按钮间距，保持两种输出设置独立操作。

## [4.1.1] — 2026-11-19

- 更新 MAC UI 标志，设置窗口采用蓝色强调色。

- 设置改用无边框圆角窗口，首页提供功能卡片和消息弹窗开关。
- 修复微信和企业微信未读数量递增时的漏报，并修复通知在勿扰查询和其他浮层初始化期间丢失的问题。

## [4.1.0] — 2026-11-19

- Hover over a running Dock application to preview its windows. Move into the preview to select or close a window.
- Settings uses the Material Studio layout. Its header switches between original glass and a higher-contrast finish with
  neutral edges over bright wallpapers.
- Read visible text fields of supported WeChat notification popups, including separately exposed sender and body.

## [4.0.0] — MAC UI, 2026-11-02

- Preserve the accepted desktop UI and saved layout while improving native file menus and removing file-icon hover
  operation hints.
- Add office-notification fallback collection and system minimize/restore event animation with reversible
  native-animation custody.
- Remove native window queries from shared list locks and check standalone frontend embedding.
- User-confirmed verification; local Windows x64 installer and matching source snapshot. No GitHub upload.

## [3.0.1] — MAC UI, 2026-10-05

### MAC UI fixes

- Add an explicit Launchpad enable switch to its shortcut group and accept standalone Win in the shortcut editor.
- Subscribe to settings updates before the initial fetch; refresh the live settings snapshot when the main settings file
  or its sidecars change.
- Keep keyboard capture alive when shortcuts are temporarily disabled, allowing re-enabling without restarting the
  service.
- Isolate shortcut recordings by request identity and clean up listeners on accept, cancel, failure and dialog close.
- Exclude nightly-only debug symbols from stable installers at compile time.
- Retain the accepted 3.0 visuals and saved preferences. The user confirmed the shortcut issue resolved on 2026-10-05
  and authorized 3.0.1 packaging.
- Genie minimization remains disabled; no new animation functionality is enabled in this maintenance release.

## [3.0.0] — MAC UI, 2026-10-05

### MAC UI updates

- Unify built-in glass popovers, the calendar, account menu and session sheet with neutral frosted interiors, edge-only
  gloss and clear text.
- Use a macOS-inspired Launchpad application grid without Quick Access or a right sidebar; opening folders hides the
  underlying application grid.
- Restore the editable standalone Win-key Launchpad shortcut. Trigger only on release and preserve native Win-key
  combinations.
- Keep application icons free of added glow and retain proportional Dock sizing, transparency and gloss controls.
- Dismiss Launchpad/account panels before opening the session sheet; preserve cancellation-first focus and explicit
  confirmation for destructive actions.
- Retain saved layouts, pinned applications and compatibility identifiers. The user accepted the current test build on
  2026-10-05.
- Genie mesh/capture work remains gated off in production; this release does not enable a replacement for Windows
  minimize animations.

## [2.8.7] — MAC UI, 2026-10-04

### MAC UI fixes

- Use the native Windows Start menu by default. The custom Launchpad is opt-in; its saved layout is retained.
- Remove added icon-edge glow and artwork shadows from desktop, Dock and Launchpad icons while preserving icon geometry.
- Retain Dock overall-size, transparency and gloss controls and the existing desktop-management improvements.
- Keep MAC UI / JONA product branding and upstream attribution; do not modify Windhawk or patch Windows system files.

### enhancements

- customizable widgets show/hide animations, themes can style them via the `data-widget-hidden` attribute on the root
  element. The default theme includes a fade in/out.

## Earlier history

For MAC UI 2.8.6 packaging and changes, see the [development archive](documentation/MAC-UI.md). The imported code's original release history is recorded at the [upstream baseline](https://github.com/eythaann/Seelen-UI/blob/3907ad68c08a49f71a6649c7d5dc3e61e74623f8/changelog.md).
