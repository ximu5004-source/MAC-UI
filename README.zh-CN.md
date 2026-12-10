# MAC UI

[English](README.md) · 简体中文

MAC UI 是 JONA 开发维护的 Windows 11 桌面定制项目。你可以把常用应用固定到顶栏，从 Dock 启动应用，用整理框收纳桌面文件。点开顶栏时钟，灵动岛会从原位展开，显示媒体、日历、番茄钟或系统性能。

![MAC UI 设置窗口，顶部为胶囊栏，侧边为分类导航](documentation/images/mac-ui/current/settings.png)

## 灵动岛

在**番茄钟**里选择专注、短休息或长休息，圆环会随剩余时间变化。收起面板后，顶栏胶囊仍显示倒计时。切到**性能**页，可以查看最近一分钟的 CPU 负载、内存用量、GPU 活动和网络收发速率。

| 番茄钟 | 性能 |
| --- | --- |
| ![正在专注的番茄钟、进度环和暂停按钮](documentation/images/mac-ui/current/pomodoro.png) | ![CPU、内存、GPU 和网络收发趋势](documentation/images/mac-ui/current/performance.png) |

## 桌面与 Dock

- 拖动标题栏即可移动整理框。天气、待办、日历和时钟小组件支持网格吸附。
- 桌面右键菜单同时提供 Windows 原生命令和 MAC UI 的桌面整理操作。
- Dock 可调节大小和外观。常用应用可固定到顶栏，也可以通过快捷键打开启动台。
- 设置分为桌面、Dock 与启动台、顶部栏与通知、窗口与快捷键、外观、系统设置。每台显示器的壁纸、顶部栏和 Dock 可以在「系统设置」中单独调整。

![使用示例数据的天气、时钟、待办事项和日历小组件](documentation/images/mac-ui/current/desktop-widgets.png)

截图使用应用实际界面和示例数据。4.3.8 与当前源码的差异见[更新记录](changelog.md)。

## 安装与开发

Windows x64 安装包见[发布页面](https://github.com/ximu5004-source/MAC-UI/releases)，下载时请核对对应版本的附件。软件使用 WebView2 运行时，目前采用手动更新。

原生桌面整理组件使用 C#、.NET Framework 4.8 和 WPF。桌面环境使用 Rust 与 Tauri，界面使用 Svelte 和 React。在 Windows 上准备好 Node.js、npm、Deno、Rust MSVC 工具链、Microsoft C++ Build Tools、Windows SDK 和 WebView2 后，在仓库根目录运行以下命令。

```powershell
npm install
npm run build:ui
npm run type-check
cargo check --workspace
npm run dev
```

原生组件构建和打包见[原生桌面开发说明](documentation/NATIVE-DESKTOP.md)及[资源签名实现](src/build.rs)。启动台和各系统面板的操作分别见[启动台文档](documentation/LAUNCHPAD.md)和[系统面板文档](documentation/MAC-PANELS.md)。

## 许可与署名

[GNU AGPL-3.0-or-later](LICENSE) · [版权与第三方声明](NOTICE.md) · [源码来源记录](SOURCE-PROVENANCE.json)
