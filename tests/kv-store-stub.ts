// expo-sqlite/kv-store giả cho test chạy bằng Node (không có SQLite).
const mem = new Map<string, string>();
const Storage = {
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
  removeItem: async (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
};
export { Storage };
export default Storage;
