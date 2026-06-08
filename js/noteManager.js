/**
 * NoteManager — 笔记核心管理逻辑
 * 提供笔记的 CRUD、搜索、分类等能力，以及分类管理。
 * 不依赖 DOM，便于测试。
 */
const NoteManager = (() => {
    /** @type {Array} 内存中的笔记列表 */
    let notes = [];
    /** @type {Array} 分类列表 [{ id, name, preset }] */
    let categories = [];
    /** @type {number|null} 当前选中笔记 ID */
    let currentId = null;
    /** @type {string} 当前筛选分类 ID (或 "all") */
    let currentCategoryId = "all";
    /** @type {string} 当前搜索关键词 */
    let searchQuery = "";
    /** @type {Function|null} 变化回调 */
    let onChangeCallback = null;

    let idCounter = 1;

    // ============================================================
    // 初始化
    // ============================================================

    function init(onChange) {
        onChangeCallback = onChange || null;
        notes = Storage.loadNotes();
        categories = Storage.loadCategories();
        if (notes.length > 0) {
            idCounter = Math.max(...notes.map((n) => n.id)) + 1;
        }
        notify();
    }

    // ============================================================
    // 笔记 — 查询
    // ============================================================

    function getFilteredNotes() {
        let result = [...notes];

        // 分类筛选（按分类 ID）
        if (currentCategoryId !== "all") {
            result = result.filter((n) => n.categoryId === currentCategoryId);
        }

        // 搜索
        if (searchQuery.trim()) {
            const q = searchQuery.trim().toLowerCase();
            result = result.filter(
                (n) =>
                    n.title.toLowerCase().includes(q) ||
                    n.body.toLowerCase().includes(q)
            );
        }

        result.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
        return result;
    }

    function getNote(id) {
        return notes.find((n) => n.id === id);
    }

    function getCurrentNote() {
        if (currentId === null) return undefined;
        return getNote(currentId);
    }

    function getTotalCount() {
        return notes.length;
    }

    // ============================================================
    // 笔记 — 写操作
    // ============================================================

    function createNote(title, categoryId) {
        const catId = categoryId || getDefaultCategoryId();
        const now = new Date().toISOString();
        const note = {
            id: idCounter++,
            title: title || "未命名笔记",
            body: "",
            categoryId: catId,
            createdAt: now,
            updatedAt: now,
        };
        notes.unshift(note);
        currentId = note.id;
        saveAndNotify();
        return note;
    }

    function deleteNote(id) {
        const index = notes.findIndex((n) => n.id === id);
        if (index === -1) return false;
        notes.splice(index, 1);
        if (currentId === id) {
            currentId = notes.length > 0 ? notes[0].id : null;
        }
        saveAndNotify();
        return true;
    }

    function updateNote(id, fields) {
        const note = notes.find((n) => n.id === id);
        if (!note) return false;
        let changed = false;
        if (fields.title !== undefined && fields.title !== note.title) {
            note.title = fields.title;
            changed = true;
        }
        if (fields.body !== undefined && fields.body !== note.body) {
            note.body = fields.body;
            changed = true;
        }
        if (fields.categoryId !== undefined && fields.categoryId !== note.categoryId) {
            note.categoryId = fields.categoryId;
            changed = true;
        }
        if (changed) {
            note.updatedAt = new Date().toISOString();
            saveAndNotify();
        }
        return true;
    }

    function selectNote(id) {
        if (notes.find((n) => n.id === id)) {
            currentId = id;
            notify();
        }
    }

    // ============================================================
    // 分类管理
    // ============================================================

    function getCategories() {
        return [...categories];
    }

    function getCategoryById(catId) {
        return categories.find((c) => c.id === catId);
    }

    function getCategoryName(catId) {
        const c = getCategoryById(catId);
        return c ? c.name : "未分类";
    }

    function getDefaultCategoryId() {
        const other = categories.find((c) => c.id === "other");
        return other ? other.id : (categories[0] ? categories[0].id : "other");
    }

    /**
     * 添加自定义分类
     * @param {string} name - 分类名称
     * @returns {{ success: boolean, id?: string, error?: string }}
     */
    function addCategory(name) {
        const trimmed = (name || "").trim();
        if (!trimmed) return { success: false, error: "分类名称不能为空" };
        if (trimmed.length > 20) return { success: false, error: "分类名称不能超过20个字符" };

        // 检查同名
        if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
            return { success: false, error: `分类「${trimmed}」已存在` };
        }

        const id = "cat_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
        const cat = { id, name: trimmed, preset: false };
        categories.push(cat);
        saveCategoriesAndNotify();
        return { success: true, id };
    }

    /**
     * 重命名分类
     * @param {string} catId
     * @param {string} newName
     * @returns {{ success: boolean, error?: string }}
     */
    function renameCategory(catId, newName) {
        const trimmed = (newName || "").trim();
        if (!trimmed) return { success: false, error: "分类名称不能为空" };
        if (trimmed.length > 20) return { success: false, error: "分类名称不能超过20个字符" };

        const cat = categories.find((c) => c.id === catId);
        if (!cat) return { success: false, error: "分类不存在" };

        if (categories.some((c) => c.id !== catId && c.name.toLowerCase() === trimmed.toLowerCase())) {
            return { success: false, error: `分类「${trimmed}」已存在` };
        }

        cat.name = trimmed;
        saveCategoriesAndNotify();
        return { success: true };
    }

    /**
     * 删除自定义分类。预设分类不可删除。
     * @param {string} catId
     * @returns {{ success: boolean, error?: string }}
     */
    function deleteCategory(catId) {
        const cat = categories.find((c) => c.id === catId);
        if (!cat) return { success: false, error: "分类不存在" };
        if (cat.preset) return { success: false, error: "预设分类不可删除" };

        categories = categories.filter((c) => c.id !== catId);

        // 将使用了该分类的笔记迁移到默认分类
        const defaultId = getDefaultCategoryId();
        notes.forEach((n) => {
            if (n.categoryId === catId) {
                n.categoryId = defaultId;
            }
        });

        // 如果当前筛选的就是被删除的分类，重置为 all
        if (currentCategoryId === catId) {
            currentCategoryId = "all";
        }

        saveAndNotify();
        return { success: true };
    }

    /**
     * 添加预设分类（从内置预设选一个）
     * @param {string} presetId - 预设分类 id
     * @returns {{ success: boolean, error?: string }}
     */
    function addPresetCategory(presetId) {
        // 内置预设有 4 个：work, personal, study, other
        const presets = Storage.defaultCategories();
        const preset = presets.find((p) => p.id === presetId);
        if (!preset) return { success: false, error: "无效的预设分类" };

        // 检查是否已添加
        if (categories.some((c) => c.id === presetId)) {
            return { success: false, error: `分类「${preset.name}」已存在` };
        }

        categories.push({ ...preset });
        saveCategoriesAndNotify();
        return { success: true };
    }

    /** 获取可添加的预设分类（尚未添加的） */
    function getAvailablePresets() {
        const allPresets = Storage.defaultCategories();
        return allPresets.filter((p) => !categories.some((c) => c.id === p.id));
    }

    // ============================================================
    // 筛选 & 搜索
    // ============================================================

    function setCategory(catId) {
        currentCategoryId = catId || "all";
        notify();
    }

    function getCurrentCategoryId() {
        return currentCategoryId;
    }

    function setSearchQuery(query) {
        searchQuery = query || "";
        notify();
    }

    // ============================================================
    // 内部
    // ============================================================

    function saveAndNotify() {
        Storage.saveNotes(notes);
        Storage.saveCategories(categories);
        notify();
    }

    function saveCategoriesAndNotify() {
        Storage.saveCategories(categories);
        notify();
    }

    function notify() {
        if (typeof onChangeCallback === "function") {
            onChangeCallback();
        }
    }

    // ============================================================
    // 公开接口
    // ============================================================
    return {
        // 笔记
        init,
        getFilteredNotes,
        createNote,
        deleteNote,
        updateNote,
        getNote,
        getCurrentNote,
        selectNote,
        getTotalCount,
        setCategory,
        getCurrentCategoryId,
        setSearchQuery,
        // 分类
        getCategories,
        getCategoryById,
        getCategoryName,
        getDefaultCategoryId,
        addCategory,
        renameCategory,
        deleteCategory,
        addPresetCategory,
        getAvailablePresets,
        // 测试辅助
        _reset() {
            notes = [];
            categories = [];
            currentId = null;
            currentCategoryId = "all";
            searchQuery = "";
            idCounter = 1;
        },
        _getNotes() { return notes; },
        _setNotes(arr) {
            notes = arr;
            if (arr.length > 0) {
                idCounter = Math.max(...arr.map((n) => n.id)) + 1;
            }
        },
        _getCategories() { return categories; },
        _setCategories(arr) { categories = arr; },
    };
})();

if (typeof module !== "undefined" && module.exports) {
    module.exports = { NoteManager };
}