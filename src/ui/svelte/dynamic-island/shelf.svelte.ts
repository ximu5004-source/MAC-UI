import { uniquePaths } from "./shelf";

const key = "macui.island.shelf.v1";

class FileShelf {
  private entries = $state.raw<string[]>([]);
  private saveFailed = $state(false);

  constructor() {
    try {
      this.entries = uniquePaths(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch { this.saveFailed = true; }
  }

  get files() { return this.entries; }
  get failed() { return this.saveFailed; }

  add(paths: string[]) {
    this.save(uniquePaths([...paths, ...this.entries]));
  }

  remove(path: string) {
    this.save(this.entries.filter(file => file !== path));
  }

  clear() { this.save([]); }

  private save(paths: string[]) {
    this.entries = paths;
    try {
      localStorage.setItem(key, JSON.stringify(paths));
      this.saveFailed = false;
    } catch { this.saveFailed = true; }
  }
}

export const shelf = new FileShelf();
