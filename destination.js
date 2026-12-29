// Keep the directory handle separate from resume data, history and backups.
export function pdfFolder(value) {
  return preference("pdfFolder", value);
}
export function preference(key, value) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("jianli-preferences", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("settings");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(
          "settings",
          value === undefined ? "readonly" : "readwrite",
        );
        const store = tx.objectStore("settings");
        const request =
          value === undefined
            ? store.get(key)
            : value === null
              ? store.delete(key)
              : store.put(value, key);
        tx.oncomplete = () => resolve(request.result ?? null);
        tx.onabort = () => reject(tx.error);
      } catch (e) {
        reject(e);
      } finally {
        db.close();
      }
    };
  });
}

export async function allowFolder(dir) {
  const mode = { mode: "readwrite" };
  return (
    !dir.requestPermission || (await dir.requestPermission(mode)) === "granted"
  );
}

export async function saveInFolder(dir, filename, bytes) {
  // Serialize downloads across tabs so two exports don't choose the same suffix.
  async function save() {
    for (let i = 0; i < 10000; i++) {
      const name = i ? filename.slice(0, -4) + " (" + i + ").pdf" : filename;
      try {
        await dir.getFileHandle(name);
        continue;
      } catch (e) {
        if (e.name === "TypeMismatchError") continue;
        if (e.name !== "NotFoundError") throw e;
      }
      const handle = await dir.getFileHandle(name, { create: true });
      const writer = await handle.createWritable();
      try {
        await writer.write(bytes);
        await writer.close();
        return name;
      } catch (e) {
        await writer.abort().catch(() => {});
        throw e;
      }
    }
    throw Error("同名文件太多，请更改简历名称");
  }
  return navigator.locks
    ? navigator.locks.request("jianli-save-pdf", save)
    : save();
}
