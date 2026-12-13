import { ConfigProvider, theme } from "antd";
import { useEffect } from "react";
import { Widget } from "@macui/lib";

import { SettingsDialogHost } from "./components/SettingsDialogs";
import { Routing } from "./router.tsx";
import { ThumbnailGeneratorModal } from "./components/ThumbnailGeneratorModal/index.tsx";
import { WelcomeModal } from "./components/WelcomeModal/infra.tsx";
import { darkAppearance, enhancedContrast } from "./state/colorScheme";

export function App() {
  const dark = darkAppearance.value;
  const enhanced = enhancedContrast.value;

  useEffect(() => {
    setTimeout(() => {
      let splashscreen = document.getElementById("splashscreen");
      splashscreen?.classList.add("vanish");
      setTimeout(() => splashscreen?.classList.add("hidden"), 300);
    }, 300);

    Widget.self.ready();
  }, []);

  return (
    <ConfigProvider
      componentSize="middle"
      button={{ autoInsertSpace: false }}
      theme={{
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: {
          colorPrimary: dark ? "#4b93ff" : "#2071e6",
          fontFamily: '"Segoe UI Variable", "Segoe UI", "Microsoft YaHei UI", sans-serif',
          fontSize: 14,
          colorText: dark ? "#f1f4fa" : enhanced ? "#101622" : "#202635",
          colorTextSecondary: dark ? "#c5cad4" : "#505b6b",
          colorTextPlaceholder: dark ? "#aeb6c3" : "#636e7d",
          colorTextDisabled: dark ? "#a5adbb" : "#637083",
          borderRadius: 10,
          colorBgContainer: dark ? "#303542" : "#ffffff",
          colorBgElevated: dark ? "#272b35" : "#ffffff",
          controlHeight: 34,
        },
      }}
    >
      <SettingsDialogHost />
      <Routing />
      <ThumbnailGeneratorModal />
      <WelcomeModal />
    </ConfigProvider>
  );
}
