/**
 * App — 主应用层
 * 负责 DOM 渲染、事件绑定，对接 NoteManager。
 * 手动保存模式 + 动态分类管理。
 */
const App = (() => {
    const els = {};

    let unsavedChanges = false;
    let pendingAction = null;

    // ============================================================
    // DOM 缓存
    // ============================================================
    function cacheElements() {
        // 笔记列表 & 编辑器
        els.noteList = document.getElementById("note-list");
        els.editorEmpty = document.getElementById("editor-empty");
        els.editorContent = document.getElementById("editor-content");
        els.noteTitle = document.getElementById("note-title");
        els.noteBody = document.getElementById("note-body");
        els.noteCategory = document.getElementById("note-category");
        els.noteInfo = document.getElementById("note-info");
        els.noteDate = document.getElementById("note-date");
        els.saveStatus = document.getElementById("save-status");
        els.btnNewNote = document.getElementById("btn-new-note");
        els.btnSave = document.getElementById("btn-save");
        els.btnDeleteNote = document.getElementById("btn-delete-note");
        els.searchInput = document.getElementById("search-input");
        // 分类
        els.categoryList = document.getElementById("category-list");
        els.btnManageCategories = document.getElementById("btn-manage-categories");
        // 删除弹窗
        els.deleteModal = document.getElementById("delete-modal");
        els.deleteNoteTitle = document.getElementById("delete-note-title");
        els.btnCancelDelete = document.getElementById("btn-cancel-delete");
        els.btnConfirmDelete = document.getElementById("btn-confirm-delete");
        // 未保存弹窗
        els.unsavedModal = document.getElementById("unsaved-modal");
        els.btnUnsavedSave = document.getElementById("btn-unsaved-save");
        els.btnUnsavedDiscard = document.getElementById("btn-unsaved-discard");
        els.btnUnsavedCancel = document.getElementById("btn-unsaved-cancel");
        // 分类管理弹窗
        els.catModal = document.getElementById("category-modal");
        els.btnCatClose = document.getElementById("btn-cat-close");
        els.catList = document.getElementById("cat-list");
        els.catNewName = document.getElementById("cat-new-name");
        els.btnCatAddCustom = document.getElementById("btn-cat-add-custom");
        els.catPresets = document.getElementById("cat-presets");
    }

    // ============================================================
    // 保存
    // ============================================================

    function saveCurrentNote() {
        const note = NoteManager.getCurrentNote();
        if (!note) return false;

        const title = els.noteTitle.value.trim() || "未命名笔记";
        const body = els.noteBody.value;
        const categoryId = els.noteCategory.value;

        const changed = title !== note.title || body !== note.body || categoryId !== note.categoryId;
        if (!changed) {
            els.saveStatus.textContent = "📄 已是最新";
            setTimeout(() => {
                if (els.saveStatus.textContent === "📄 已是最新") {
                    els.saveStatus.textContent = "";
                }
            }, 1500);
            return true;
        }

        NoteManager.updateNote(note.id, { title, body, categoryId });
        unsavedChanges = false;
        els.saveStatus.textContent = "✅ 已保存";
        setTimeout(() => {
            if (els.saveStatus.textContent === "✅ 已保存") {
                els.saveStatus.textContent = "";
            }
        }, 2000);
        render();
        return true;
    }

    function markUnsaved() {
        if (!unsavedChanges) {
            unsavedChanges = true;
            els.saveStatus.textContent = "🟡 未保存更改";
        }
    }

    function checkUnsavedThen(action) {
        if (!unsavedChanges) {
            if (typeof action === "function") action();
            return;
        }
        pendingAction = action;
        els.unsavedModal.classList.remove("hidden");
    }

    function executePendingAction(discard) {
        els.unsavedModal.classList.add("hidden");
        if (!discard) {
            saveCurrentNote();
        } else {
            unsavedChanges = false;
            els.saveStatus.textContent = "";
        }
        if (typeof pendingAction === "function") {
            pendingAction();
            pendingAction = null;
        }
    }

    // ============================================================
    // 渲染 — 分类
    // ============================================================

    function renderCategories() {
        const cats = NoteManager.getCategories();
        const currentCatId = NoteManager.getCurrentCategoryId();

        // --- 左侧分类栏 ---
        els.categoryList.innerHTML = `
            <span class="category-item ${currentCatId === "all" ? "active" : ""}" data-cat-id="all">📋 全部笔记</span>
            ${cats.map((c) => `
                <span class="category-item ${currentCatId === c.id ? "active" : ""}" data-cat-id="${escapeHtml(c.id)}">
                    ${escapeHtml(c.name)}
                </span>
            `).join("")}
        `;

        // 分类点击事件
        els.categoryList.querySelectorAll(".category-item").forEach((el) => {
            el.addEventListener("click", () => {
                const catId = el.dataset.catId;
                // 高亮
                els.categoryList.querySelectorAll(".category-item").forEach((x) => x.classList.remove("active"));
                el.classList.add("active");
                NoteManager.setCategory(catId);
                renderNoteList();
            });
        });

        // --- 编辑器分类下拉 ---
        const currentNote = NoteManager.getCurrentNote();
        els.noteCategory.innerHTML = `
            ${cats.map((c) => `
                <option value="${escapeHtml(c.id)}" ${currentNote && currentNote.categoryId === c.id ? "selected" : ""}>
                    ${escapeHtml(c.name)}
                </option>
            `).join("")}
        `;
    }

    // ============================================================
    // 渲染 — 分类管理弹窗
    // ============================================================

    function renderCategoryModal() {
        const cats = NoteManager.getCategories();

        // 分类列表
        els.catList.innerHTML = cats.map((c) => `
            <div class="cat-item" data-cat-id="${escapeHtml(c.id)}">
                <div class="cat-item-info">
                    <span class="cat-item-name">${escapeHtml(c.name)}</span>
                    ${c.preset ? '<span class="cat-item-badge">预设</span>' : ""}
                </div>
                <div class="cat-item-actions">
                    <button class="btn-cat-rename" title="重命名">✏️</button>
                    ${c.preset ? "" : '<button class="btn-cat-delete" title="删除">🗑</button>'}
                </div>
            </div>
        `).join("");

        // 重命名
        els.catList.querySelectorAll(".btn-cat-rename").forEach((btn) => {
            btn.addEventListener("click", (e) => {
                const item = e.target.closest(".cat-item");
                const catId = item.dataset.catId;
                const nameEl = item.querySelector(".cat-item-name");
                const current = nameEl.textContent;

                const input = document.createElement("input");
                input.type = "text";
                input.className = "cat-rename-input";
                input.value = current;
                input.maxLength = 20;
                nameEl.replaceWith(input);
                input.focus();
                input.select();

                function finishRename() {
                    const val = input.value.trim();
                    if (val && val !== current) {
                        const result = NoteManager.renameCategory(catId, val);
                        if (!result.success) {
                            alert(result.error);
                        }
                    }
                    renderCategoryModal();
                    renderCategories();
                }

                input.addEventListener("blur", finishRename);
                input.addEventListener("keydown", (ev) => {
                    if (ev.key === "Enter") {
                        input.blur();
                    }
                    if (ev.key === "Escape") {
                        input.value = current;
                        input.blur();
                    }
                });
            });
        });

        // 删除
        els.catList.querySelectorAll(".btn-cat-delete").forEach((btn) => {
            btn.addEventListener("click", (e) => {
                const item = e.target.closest(".cat-item");
                const catId = item.dataset.catId;
                const cat = NoteManager.getCategoryById(catId);
                if (!cat) return;

                if (confirm(`确定要删除分类「${cat.name}」吗？\n使用该分类的笔记将自动归入默认分类。`)) {
                    const result = NoteManager.deleteCategory(catId);
                    if (!result.success) {
                        alert(result.error);
                    }
                    renderCategoryModal();
                    renderCategories();
                    renderNoteList();
                    renderEditorDropdown();
                }
            });
        });

        // 预设分类
        const presets = NoteManager.getAvailablePresets();
        if (presets.length > 0) {
            els.catPresets.innerHTML = `
                <span class="cat-presets-label">快速添加预设：</span>
                ${presets.map((p) => `
                    <button class="btn-cat-preset" data-preset-id="${escapeHtml(p.id)}">＋ ${escapeHtml(p.name)}</button>
                `).join("")}
            `;
            els.catPresets.querySelectorAll(".btn-cat-preset").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const result = NoteManager.addPresetCategory(btn.dataset.presetId);
                    if (!result.success) {
                        alert(result.error);
                    }
                    renderCategoryModal();
                    renderCategories();
                    renderEditorDropdown();
                });
            });
        } else {
            els.catPresets.innerHTML = `<span class="cat-presets-label" style="color:var(--text-muted);">所有预设分类已添加</span>`;
        }
    }

    /** 只刷新编辑器下拉（不重绘整个编辑器） */
    function renderEditorDropdown() {
        const cats = NoteManager.getCategories();
        const currentNote = NoteManager.getCurrentNote();
        const currentCatId = currentNote ? currentNote.categoryId : null;
        els.noteCategory.innerHTML = cats.map((c) => `
            <option value="${escapeHtml(c.id)}" ${currentCatId === c.id ? "selected" : ""}>
                ${escapeHtml(c.name)}
            </option>
        `).join("");
    }

    // ============================================================
    // 渲染 — 笔记列表
    // ============================================================

    function renderNoteList() {
        const filtered = NoteManager.getFilteredNotes();
        const current = NoteManager.getCurrentNote();

        els.noteList.innerHTML = "";
        if (filtered.length === 0) {
            els.noteList.innerHTML = `
                <div class="empty-list">
                    <p style="color: var(--text-muted); text-align: center; padding: 40px 0; font-size: 14px;">
                        ${NoteManager.getTotalCount() === 0 ? "还没有笔记，点击上方新建" : "没有匹配的笔记"}
                    </p>
                </div>
            `;
            return;
        }

        filtered.forEach((note) => {
            const div = document.createElement("div");
            div.className = `note-item${current && note.id === current.id ? " active" : ""}`;
            div.dataset.id = note.id;
            div.setAttribute("role", "listitem");

            const preview = note.body
                ? note.body.replace(/\n/g, " ").substring(0, 50) + (note.body.length > 50 ? "..." : "")
                : "暂无内容";
            const dateStr = formatDate(note.updatedAt);
            const catName = NoteManager.getCategoryName(note.categoryId);

            div.innerHTML = `
                <div class="note-item-title">${escapeHtml(note.title || "未命名笔记")}</div>
                <div class="note-item-preview">${escapeHtml(preview)}</div>
                <div class="note-item-meta">
                    <span class="note-item-category">${escapeHtml(catName)}</span>
                    <span class="note-item-date">${dateStr}</span>
                </div>
            `;

            els.noteList.appendChild(div);
        });
    }

    // ============================================================
    // 渲染 — 编辑器
    // ============================================================

    function renderEditor() {
        const note = NoteManager.getCurrentNote();

        if (!note) {
            els.editorEmpty.classList.remove("hidden");
            els.editorContent.classList.add("hidden");
            return;
        }

        els.editorEmpty.classList.add("hidden");
        els.editorContent.classList.remove("hidden");

        els.noteTitle.value = note.title || "";
        els.noteBody.value = note.body || "";

        // 更新分类下拉
        renderEditorDropdown();

        els.noteDate.textContent = `创建于 ${formatDate(note.createdAt)}`;
        updateFooterInfo();

        unsavedChanges = false;
        els.saveStatus.textContent = "";
    }

    function render() {
        renderCategories();
        renderNoteList();
        renderEditor();
    }

    // ============================================================
    // UI 工具
    // ============================================================

    function updateFooterInfo() {
        const text = els.noteBody.value || "";
        const wordCount = text.replace(/\s/g, "").length;
        const cnCount = (text.match(/[\u4e00-\u9fff]/g) || []).length;
        els.noteInfo.textContent = `${wordCount} 字符 | ${cnCount} 中文字`;
    }

    function formatDate(isoString) {
        if (!isoString) return "";
        try {
            const d = new Date(isoString);
            const now = new Date();
            const diffMs = now - d;
            const diffMin = Math.floor(diffMs / 60000);
            const diffHour = Math.floor(diffMs / 3600000);
            const diffDay = Math.floor(diffMs / 86400000);

            if (diffMin < 1) return "刚刚";
            if (diffMin < 60) return `${diffMin} 分钟前`;
            if (diffHour < 24) return `${diffHour} 小时前`;
            if (diffDay < 7) return `${diffDay} 天前`;

            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, "0");
            const day = String(d.getDate()).padStart(2, "0");
            const hh = String(d.getHours()).padStart(2, "0");
            const mm = String(d.getMinutes()).padStart(2, "0");
            return `${y}-${m}-${day} ${hh}:${mm}`;
        } catch {
            return "";
        }
    }

    function escapeHtml(str) {
        const div = document.createElement("div");
        div.textContent = str;
        return div.innerHTML;
    }

    // ============================================================
    // 事件绑定
    // ============================================================
    function bindEvents() {
        // 保存
        els.btnSave.addEventListener("click", saveCurrentNote);
        document.addEventListener("keydown", (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "s") {
                e.preventDefault();
                saveCurrentNote();
            }
        });

        // 新建
        els.btnNewNote.addEventListener("click", () => {
            checkUnsavedThen(() => {
                const note = NoteManager.createNote("", NoteManager.getDefaultCategoryId());
                unsavedChanges = false;
                els.saveStatus.textContent = "";
                render();
            });
        });

        // 笔记列表点击切换
        els.noteList.addEventListener("click", (e) => {
            const item = e.target.closest(".note-item");
            if (!item) return;
            const id = parseInt(item.dataset.id);
            const current = NoteManager.getCurrentNote();
            if (current && current.id === id) return;

            checkUnsavedThen(() => {
                NoteManager.selectNote(id);
                unsavedChanges = false;
                els.saveStatus.textContent = "";
                render();
            });
        });

        // 删除
        els.btnDeleteNote.addEventListener("click", () => {
            const note = NoteManager.getCurrentNote();
            if (!note) return;
            els.deleteNoteTitle.textContent = note.title || "未命名笔记";
            els.deleteModal.classList.remove("hidden");
        });

        els.btnConfirmDelete.addEventListener("click", () => {
            const note = NoteManager.getCurrentNote();
            if (note) {
                NoteManager.deleteNote(note.id);
                unsavedChanges = false;
                render();
            }
            els.deleteModal.classList.add("hidden");
        });
        els.btnCancelDelete.addEventListener("click", () => { els.deleteModal.classList.add("hidden"); });
        els.deleteModal.addEventListener("click", (e) => {
            if (e.target === els.deleteModal) els.deleteModal.classList.add("hidden");
        });

        // 未保存弹窗
        els.btnUnsavedSave.addEventListener("click", () => executePendingAction(false));
        els.btnUnsavedDiscard.addEventListener("click", () => executePendingAction(true));
        els.btnUnsavedCancel.addEventListener("click", () => {
            els.unsavedModal.classList.add("hidden");
            pendingAction = null;
        });
        els.unsavedModal.addEventListener("click", (e) => {
            if (e.target === els.unsavedModal) {
                els.unsavedModal.classList.add("hidden");
                pendingAction = null;
            }
        });

        // 编辑输入 -> 未保存标记
        els.noteTitle.addEventListener("input", markUnsaved);
        els.noteBody.addEventListener("input", () => { markUnsaved(); updateFooterInfo(); });
        els.noteCategory.addEventListener("change", markUnsaved);

        // 搜索
        els.searchInput.addEventListener("input", () => {
            NoteManager.setSearchQuery(els.searchInput.value);
            renderNoteList();
        });

        // ---- 分类管理弹窗 ----
        els.btnManageCategories.addEventListener("click", () => {
            renderCategoryModal();
            els.catModal.classList.remove("hidden");
        });

        els.btnCatClose.addEventListener("click", () => {
            els.catModal.classList.add("hidden");
        });
        els.catModal.addEventListener("click", (e) => {
            if (e.target === els.catModal) els.catModal.classList.add("hidden");
        });

        // 添加自定义分类
        els.btnCatAddCustom.addEventListener("click", () => {
            const name = els.catNewName.value.trim();
            if (!name) return;
            const result = NoteManager.addCategory(name);
            if (!result.success) {
                alert(result.error);
                return;
            }
            els.catNewName.value = "";
            renderCategoryModal();
            renderCategories();
            renderEditorDropdown();
        });
        els.catNewName.addEventListener("keydown", (e) => {
            if (e.key === "Enter") els.btnCatAddCustom.click();
        });

        // 快捷键
        document.addEventListener("keydown", (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "n") {
                e.preventDefault();
                els.btnNewNote.click();
            }
            if (e.key === "Escape") {
                els.deleteModal.classList.add("hidden");
                els.unsavedModal.classList.add("hidden");
                els.catModal.classList.add("hidden");
                pendingAction = null;
            }
        });

        // 刷新提醒
        window.addEventListener("beforeunload", (e) => {
            if (unsavedChanges) {
                e.preventDefault();
                e.returnValue = "";
            }
        });
    }

    // ============================================================
    // 启动
    // ============================================================
    function start() {
        cacheElements();
        NoteManager.init(() => {
            render();
        });
        bindEvents();
        render();
    }

    return { start };
})();

document.addEventListener("DOMContentLoaded", () => {
    App.start();
});