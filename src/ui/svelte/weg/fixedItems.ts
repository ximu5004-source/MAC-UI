import type { WegItem } from "@macui/lib/types";

const launchpad = "@default/weg-start-menu";
const trash = "@default/weg-trash-bin";

export function isTrashBin(item: WegItem) {
  return item.type === "Plugin" && item.plugin === trash;
}

export function isFixedPlugin(id: string) {
  return id === launchpad || id === trash;
}

export function isFixedItem(item: WegItem) {
  if (item.type === "Plugin") return isFixedPlugin(item.plugin);
  if (item.type !== "AppOrFile" || item.umid !== "Microsoft.Windows.Explorer") return false;
  const args = item.relaunch?.args;
  return !(Array.isArray(args) ? args.join(" ") : args)?.trim();
}

export function isTemporaryApp(item: WegItem) {
  return item.type === "AppOrFile" && !item.pinned && !isFixedItem(item);
}

export function followsDockDivider(item: WegItem) {
  return isTemporaryApp(item) || item.type === "Folder" || isTrashBin(item);
}

export function arrangeDockItems(items: WegItem[]): WegItem[] {
  let explorer: WegItem | undefined;
  let launcher: WegItem | undefined;
  let bin: WegItem | undefined;
  const middle: WegItem[] = [];
  const running: WegItem[] = [];
  const folders: WegItem[] = [];
  for (const item of items) {
    if (item.type === "Folder") folders.push(item);
    else if (isTemporaryApp(item)) running.push(item);
    else if (!isFixedItem(item)) middle.push(item);
    else if (item.type === "AppOrFile") explorer ??= item;
    else if (item.type === "Plugin" && item.plugin === launchpad) launcher ??= item;
    else bin ??= item;
  }
  if (launcher) middle.unshift(launcher);
  if (explorer) middle.unshift(explorer);
  middle.push(...running, ...folders);
  if (bin) middle.push(bin);
  return middle;
}
