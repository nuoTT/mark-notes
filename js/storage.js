/**
 * Storage — localStorage 封装层
 * 提供笔记和分类的持久化能力。
 */
const Storage = (() => {
    const NOTES_KEY = "makenotes_data";
    const CATS_KEY = "makenotes_categories";

    // ====== 笔记 ======

    function loadNotes() {
        try {
            const raw = localStorage.getItem(NOTES_KEY);
            if (!raw) return [];
            const data = JSON.parse(raw);
            return Array.isArray(data) ? data : [];
        } catch (e) {
            console.warn("Storage.loadNotes 失败:", e);
            return [];
        }
    }

    function saveNotes(notes) {
        try {
            localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
            return true;
        } catch (e) {
            console.warn("Storage.saveNotes 失败:", e);
            return false;
        }
    }

    // ====== 分类 ======

    /** 默认预设分类 */
    function defaultCategories() {
        return [
            { id: "work", name: "工作", preset: true },
            { id: "personal", name: "个人", preset: true },
            { id: "study", name: "学习", preset: true },
            { id: "other", name: "其他", preset: true },
        ];
    }

    function loadCategories() {
        try {
            const raw = localStorage.getItem(CATS_KEY);
            if (!raw) return defaultCategories();
            const data = JSON.parse(raw);
            return Array.isArray(data) && data.length > 0 ? data : defaultCategories();
        } catch (e) {
            console.warn("Storage.loadCategories 失败:", e);
            return defaultCategories();
        }
    }

    function saveCategories(cats) {
        try {
            localStorage.setItem(CATS_KEY, JSON.stringify(cats));
            return true;
        } catch (e) {
            console.warn("Storage.saveCategories 失败:", e);
            return false;
        }
    }

    // ====== 兼容旧版 API ======
    function load() { return loadNotes(); }
    function save(notes) { return saveNotes(notes); }

    function clear() {
        try {
            localStorage.removeItem(NOTES_KEY);
            localStorage.removeItem(CATS_KEY);
            return true;
        } catch (e) {
            console.warn("Storage.clear 失败:", e);
            return false;
        }
    }

    return {
        load, save, clear,
        loadNotes, saveNotes,
        loadCategories, saveCategories,
        defaultCategories,
    };
})();

if (typeof module !== "undefined" && module.exports) {
    module.exports = { Storage };
}