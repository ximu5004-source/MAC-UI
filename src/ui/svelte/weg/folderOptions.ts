import type { DockFolderEntry } from "@macui/lib/types";

export const folderChoices = {
  sort: ["name", "kind", "modified", "created"],
  display: ["folder", "stack"],
  view: ["fan", "grid", "list", "auto"],
} as const;

type Option = keyof typeof folderChoices;
export const optionsChanged = "macui:dock-folder-options";

function key(path: string, option: Option) {
  return "macui.dock." + option + "." + path.toLowerCase();
}

export function folderOptions(path: string, storage: Pick<Storage, "getItem"> = localStorage) {
  return readFolderOptions({
    sort: storage.getItem(key(path, "sort")),
    display: storage.getItem(key(path, "display")),
    view: storage.getItem(key(path, "view")),
  });
}

export function readFolderOptions(selection: unknown) {
  const settings = selection as Partial<Record<Option, unknown>> | null;
  return {
    sort: folderChoices.sort.find(value => value === settings?.sort) ?? "name",
    display: folderChoices.display.find(value => value === settings?.display) ?? "stack",
    view: folderChoices.view.find(value => value === settings?.view) ?? "auto",
  } as const;
}

export type FolderOptions = ReturnType<typeof folderOptions>;

export function saveFolderOption(path: string, action: string, storage: Pick<Storage, "setItem"> = localStorage) {
  for (const option of Object.keys(folderChoices) as Option[]) {
    const match = folderChoices[option].find(value => action === "folder-" + option + "-" + value);
    if (!match) continue;
    storage.setItem(key(path, option), match);
    return true;
  }
  return false;
}

export function folderView(view: FolderOptions["view"], count: number, side: string) {
  if (view !== "auto") return view;
  const horizontal = side === "Bottom" || side === "Top";
  return horizontal && count > 0 && count <= 6 ? "fan" : "grid";
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function extension(name: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1) : "";
}

export function sortedFolder(entries: DockFolderEntry[], sort: ReturnType<typeof folderOptions>["sort"]) {
  return entries.slice().sort((a, b) => {
    const delta = sort === "modified" ? b.modifiedMs - a.modifiedMs
      : sort === "created" ? b.createdMs - a.createdMs : Number(b.directory) - Number(a.directory);
    const kind = sort === "kind" && !a.directory && !b.directory ? collator.compare(extension(a.name), extension(b.name)) : 0;
    return delta || kind || collator.compare(a.name, b.name);
  });
}
