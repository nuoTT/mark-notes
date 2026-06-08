/**
 * NoteManager 单元测试：笔记 CRUD + 分类管理
 */

// Mock localStorage
const store = {};
global.localStorage = {
    getItem: jest.fn((key) => store[key] ?? null),
    setItem: jest.fn((key, val) => { store[key] = val; }),
    removeItem: jest.fn((key) => { delete store[key]; }),
    clear: jest.fn(() => { Object.keys(store).forEach(k => delete store[k]); }),
};

const { Storage } = require("../js/storage");
global.Storage = Storage;
const { NoteManager } = require("../js/noteManager");

function clearStore() {
    Object.keys(store).forEach(k => delete store[k]);
}

beforeEach(() => {
    clearStore();
    global.localStorage.clear();
    NoteManager._reset();
});

// ============================================================
// Storage
// ============================================================
describe("Storage", () => {
    test("loadNotes 空数据返回空数组", () => {
        expect(Storage.loadNotes()).toEqual([]);
    });

    test("loadCategories 空数据返回默认预设", () => {
        const cats = Storage.loadCategories();
        expect(cats.length).toBe(4);
        expect(cats[0].id).toBe("work");
        expect(cats[0].preset).toBe(true);
    });

    test("saveNotes 和 loadNotes 能正确存取", () => {
        const notes = [{ id: 1, title: "测试", body: "内容", categoryId: "work" }];
        expect(Storage.saveNotes(notes)).toBe(true);
        expect(Storage.loadNotes()).toEqual(notes);
    });

    test("saveCategories 和 loadCategories 能正确存取", () => {
        const cats = [{ id: "mycat", name: "自定义", preset: false }];
        expect(Storage.saveCategories(cats)).toBe(true);
        expect(Storage.loadCategories()).toEqual(cats);
    });

    test("兼容旧 API load/save", () => {
        const notes = [{ id: 1, title: "旧" }];
        Storage.save(notes);
        expect(Storage.load()).toEqual(notes);
    });
});

// ============================================================
// NoteManager — 基础笔记操作
// ============================================================
describe("NoteManager 笔记", () => {
    test("init 加载空数据并创建默认分类", () => {
        NoteManager.init();
        expect(NoteManager.getFilteredNotes()).toEqual([]);
        expect(NoteManager.getTotalCount()).toBe(0);
        expect(NoteManager.getCategories().length).toBe(4);
    });

    test("createNote 创建成功并自动选中", () => {
        NoteManager.init();
        const note = NoteManager.createNote("我的笔记", "work");
        expect(note).toBeDefined();
        expect(note.id).toBe(1);
        expect(note.title).toBe("我的笔记");
        expect(note.categoryId).toBe("work");
        expect(note.body).toBe("");
        expect(NoteManager.getCurrentNote().id).toBe(note.id);
        expect(NoteManager.getTotalCount()).toBe(1);
    });

    test("createNote 默认参数", () => {
        NoteManager.init();
        const note = NoteManager.createNote();
        expect(note.title).toBe("未命名笔记");
        expect(note.categoryId).toBe("other");
    });

    test("ID 自增", () => {
        NoteManager.init();
        const n1 = NoteManager.createNote();
        const n2 = NoteManager.createNote();
        expect(n2.id).toBe(n1.id + 1);
    });

    test("deleteNote 删除已有笔记", () => {
        NoteManager.init();
        const note = NoteManager.createNote("待删除");
        expect(NoteManager.getTotalCount()).toBe(1);
        expect(NoteManager.deleteNote(note.id)).toBe(true);
        expect(NoteManager.getTotalCount()).toBe(0);
    });

    test("deleteNote 删除不存在返回 false", () => {
        NoteManager.init();
        expect(NoteManager.deleteNote(999)).toBe(false);
    });

    test("deleteNote 后自动切换到其他笔记", () => {
        NoteManager.init();
        const n1 = NoteManager.createNote("笔记1");
        const n2 = NoteManager.createNote("笔记2");
        NoteManager.selectNote(n1.id);
        NoteManager.deleteNote(n1.id);
        expect(NoteManager.getCurrentNote().id).toBe(n2.id);
    });

    test("deleteNote 后无笔记时 currentId 为 null", () => {
        NoteManager.init();
        const note = NoteManager.createNote("唯一笔记");
        NoteManager.deleteNote(note.id);
        expect(NoteManager.getCurrentNote()).toBeUndefined();
    });

    test("updateNote 更新标题和内容", () => {
        NoteManager.init();
        const note = NoteManager.createNote("旧标题");
        expect(NoteManager.updateNote(note.id, { title: "新标题", body: "新内容" })).toBe(true);
        const updated = NoteManager.getNote(note.id);
        expect(updated.title).toBe("新标题");
        expect(updated.body).toBe("新内容");
        expect(new Date(updated.updatedAt).getTime()).toBeGreaterThanOrEqual(
            new Date(note.createdAt).getTime()
        );
    });

    test("updateNote 更新分类", () => {
        NoteManager.init();
        const note = NoteManager.createNote("标题", "work");
        NoteManager.updateNote(note.id, { categoryId: "personal" });
        expect(NoteManager.getNote(note.id).categoryId).toBe("personal");
    });

    test("updateNote 不存在返回 false", () => {
        NoteManager.init();
        expect(NoteManager.updateNote(999, { title: "x" })).toBe(false);
    });

    test("selectNote 选中已有笔记", () => {
        NoteManager.init();
        const n1 = NoteManager.createNote("A");
        NoteManager.createNote("B");
        NoteManager.selectNote(n1.id);
        expect(NoteManager.getCurrentNote().id).toBe(n1.id);
    });

    test("selectNote 不存在的笔记不变化", () => {
        NoteManager.init();
        const note = NoteManager.createNote("A");
        NoteManager.selectNote(999);
        expect(NoteManager.getCurrentNote().id).toBe(note.id);
    });

    // ============================================================
    // 分类筛选
    // ============================================================
    describe("分类筛选", () => {
        beforeEach(() => {
            NoteManager.init();
            NoteManager.createNote("工作笔记1", "work");
            NoteManager.createNote("工作笔记2", "work");
            NoteManager.createNote("个人笔记", "personal");
            NoteManager.createNote("学习笔记", "study");
        });

        test("默认 all 返回全部", () => {
            expect(NoteManager.getFilteredNotes().length).toBe(4);
        });

        test("按分类筛选", () => {
            NoteManager.setCategory("work");
            const list = NoteManager.getFilteredNotes();
            expect(list.length).toBe(2);
            list.forEach((n) => expect(n.categoryId).toBe("work"));
        });

        test("分类切换后恢复 all", () => {
            NoteManager.setCategory("personal");
            expect(NoteManager.getFilteredNotes().length).toBe(1);
            NoteManager.setCategory("all");
            expect(NoteManager.getFilteredNotes().length).toBe(4);
        });
    });

    // ============================================================
    // 搜索
    // ============================================================
    describe("搜索", () => {
        beforeEach(() => {
            NoteManager.init();
            NoteManager.createNote("React 学习笔记", "study");
            NoteManager.createNote("Vue 入门教程", "study");
            NoteManager.createNote("购物清单", "personal");
        });

        test("按标题搜索", () => {
            NoteManager.setSearchQuery("React");
            const list = NoteManager.getFilteredNotes();
            expect(list.length).toBe(1);
            expect(list[0].title).toContain("React");
        });

        test("按内容搜索", () => {
            const note = NoteManager.getNote(1);
            NoteManager.updateNote(note.id, { body: "这是一个关于 React 的笔记" });
            NoteManager.setSearchQuery("关于 React");
            expect(NoteManager.getFilteredNotes().length).toBe(1);
        });

        test("搜索不区分大小写", () => {
            NoteManager.setSearchQuery("react");
            expect(NoteManager.getFilteredNotes().length).toBe(1);
        });

        test("空搜索返回全部", () => {
            NoteManager.setSearchQuery("不存在的内容");
            expect(NoteManager.getFilteredNotes().length).toBe(0);
            NoteManager.setSearchQuery("");
            expect(NoteManager.getFilteredNotes().length).toBe(3);
        });

        test("搜索和分类同时生效", () => {
            NoteManager.setCategory("study");
            NoteManager.setSearchQuery("Vue");
            const list = NoteManager.getFilteredNotes();
            expect(list.length).toBe(1);
            expect(list[0].title).toBe("Vue 入门教程");
        });
    });

    // ============================================================
    // 持久化
    // ============================================================
    describe("持久化", () => {
        test("createNote 后数据写入 localStorage", () => {
            NoteManager.init();
            NoteManager.createNote("持久化测试", "work");
            expect(global.localStorage.setItem).toHaveBeenCalled();
            const saved = JSON.parse(store["makenotes_data"]);
            expect(saved.length).toBe(1);
            expect(saved[0].title).toBe("持久化测试");
        });

        test("init 从 localStorage 恢复笔记数据", () => {
            const now = new Date().toISOString();
            store["makenotes_data"] = JSON.stringify([
                { id: 10, title: "已保存", body: "内容", categoryId: "study", createdAt: now, updatedAt: now },
            ]);
            store["makenotes_categories"] = JSON.stringify([
                { id: "study", name: "学习", preset: true },
            ]);
            NoteManager.init();
            expect(NoteManager.getTotalCount()).toBe(1);
            expect(NoteManager.getNote(10).title).toBe("已保存");
            expect(NoteManager.getCategories().length).toBe(1);
        });

        test("init 从 localStorage 恢复分类数据", () => {
            store["makenotes_categories"] = JSON.stringify([
                { id: "travel", name: "旅行", preset: false },
            ]);
            NoteManager.init();
            const cats = NoteManager.getCategories();
            expect(cats.length).toBe(1);
            expect(cats[0].name).toBe("旅行");
        });
    });

    // ============================================================
    // 排序
    // ============================================================
    test("按更新时间降序排列", () => {
        NoteManager.init();
        const n1 = NoteManager.createNote("旧的");
        const n2 = NoteManager.createNote("新的");
        const list = NoteManager.getFilteredNotes();
        expect(list[0].id).toBe(n2.id);
        expect(list[1].id).toBe(n1.id);
    });

    // ============================================================
    // onChange 回调
    // ============================================================
    test("init 时设置的回调在数据变化时触发", () => {
        const onChange = jest.fn();
        NoteManager.init(onChange);
        onChange.mockClear();
        NoteManager.createNote("触发回调");
        expect(onChange).toHaveBeenCalled();
        NoteManager.deleteNote(1);
        expect(onChange).toHaveBeenCalledTimes(2);
    });

    // ============================================================
    // 分类管理
    // ============================================================
    describe("分类管理", () => {
        beforeEach(() => {
            NoteManager.init();
        });

        test("默认有 4 个预设分类", () => {
            const cats = NoteManager.getCategories();
            expect(cats.length).toBe(4);
            const names = cats.map((c) => c.name).sort();
            expect(names).toEqual(["个人", "其他", "学习", "工作"]);
            cats.forEach((c) => expect(c.preset).toBe(true));
        });

        test("getCategoryName 返回正确", () => {
            expect(NoteManager.getCategoryName("work")).toBe("工作");
            expect(NoteManager.getCategoryName("nonexist")).toBe("未分类");
        });

        test("addCategory 添加自定义分类", () => {
            const result = NoteManager.addCategory("旅行");
            expect(result.success).toBe(true);
            const cats = NoteManager.getCategories();
            expect(cats.length).toBe(5);
            expect(cats.some((c) => c.name === "旅行" && !c.preset)).toBe(true);
        });

        test("addCategory 空名称返回错误", () => {
            expect(NoteManager.addCategory("").success).toBe(false);
            expect(NoteManager.addCategory("   ").success).toBe(false);
        });

        test("addCategory 重复名称返回错误", () => {
            const r = NoteManager.addCategory("工作");
            expect(r.success).toBe(false);
            expect(r.error).toContain("已存在");
        });

        test("addCategory 超长名称返回错误", () => {
            const r = NoteManager.addCategory("这是一个超过二十个字符的分类名称测试！！！");
            expect(r.success).toBe(false);
        });

        test("renameCategory 重命名", () => {
            NoteManager.addCategory("旅行");
            const cat = NoteManager.getCategories().find((c) => c.name === "旅行");
            const r = NoteManager.renameCategory(cat.id, "度假");
            expect(r.success).toBe(true);
            expect(NoteManager.getCategoryById(cat.id).name).toBe("度假");
        });

        test("renameCategory 重命名为已有名称返回错误", () => {
            const r = NoteManager.renameCategory("work", "学习");
            expect(r.success).toBe(false);
        });

        test("deleteCategory 删除自定义分类", () => {
            NoteManager.addCategory("旅行");
            expect(NoteManager.getCategories().length).toBe(5);
            const cat = NoteManager.getCategories().find((c) => c.name === "旅行");
            expect(NoteManager.deleteCategory(cat.id).success).toBe(true);
            expect(NoteManager.getCategories().length).toBe(4);
        });

        test("deleteCategory 预设分类不可删除", () => {
            expect(NoteManager.deleteCategory("work").success).toBe(false);
            expect(NoteManager.getCategories().length).toBe(4);
        });

        test("deleteCategory 笔记迁移到默认分类", () => {
            const catResult = NoteManager.addCategory("旅行");
            const note = NoteManager.createNote("旅行笔记", catResult.id);
            expect(note.categoryId).toBe(catResult.id);
            NoteManager.deleteCategory(catResult.id);
            expect(NoteManager.getNote(note.id).categoryId).toBe("other");
        });

        test("addPresetCategory 重复添加预设返回错误", () => {
            const r = NoteManager.addPresetCategory("work");
            expect(r.success).toBe(false);
            expect(r.error).toContain("已存在");
        });

        test("getAvailablePresets 已全部添加时返回空", () => {
            expect(NoteManager.getAvailablePresets().length).toBe(0);
        });

        test("getDefaultCategoryId 返回 other", () => {
            expect(NoteManager.getDefaultCategoryId()).toBe("other");
        });
    });
});