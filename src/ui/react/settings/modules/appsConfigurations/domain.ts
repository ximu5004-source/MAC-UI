import { type AppConfig, AppExtraFlag } from "@macui/lib/types";

export const editableAppFlags = [AppExtraFlag.NoInteractive, AppExtraFlag.VdPinned];

export interface AppConfigurationExtended extends AppConfig {
  key: number;
}
