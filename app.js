(function () {
  const STORAGE_KEY = 'study_notebook_v1';

  /** @type {{ subjects: Array<{id:string, name:string, notes:string, updatedAt:number}>, selectedId: string|null }} */
  let state = loadState();

  const els = {
    addBtn: document.getElementById('add-subject-btn'),
    deleteBtn: document.getElementById('delete-subject-btn'),
    subjectsList: document.getElementById('subjects-list'),
    subjectName: document.getElementById('subject-name'),
    notesArea: document.getElementById('notes-area'),
    search: document.getElementById('search-input'),
    exportBtn: document.getElementById('export-btn'),
    importBtn: document.getElementById('import-btn'),
    importFile: document.getElementById('import-file'),
    tbBold: document.getElementById('tb-bold'),
    tbItalic: document.getElementById('tb-italic'),
    tbUl: document.getElementById('tb-ul'),
    tbCheck: document.getElementById('tb-check'),
    printBtn: document.getElementById('print-btn')
  };

  init();

  function init() {
    if (state.subjects.length === 0) {
      const created = createSubject('Minha primeira matéria');
      selectSubject(created.id);
    }
    renderSubjects();
    renderCurrent();

    els.addBtn.addEventListener('click', onAddSubject);
    els.deleteBtn.addEventListener('click', onDeleteSubject);
    els.subjectName.addEventListener('input', onRenameSubject);
    els.notesArea.addEventListener('input', debounce(onEditNotes, 250));
    els.search.addEventListener('input', debounce(onSearch, 150));
    els.exportBtn.addEventListener('click', onExport);
    els.importBtn.addEventListener('click', () => els.importFile.click());
    els.importFile.addEventListener('change', onImportFile);
    els.tbBold.addEventListener('click', () => surroundSelection('**', '**'));
    els.tbItalic.addEventListener('click', () => surroundSelection('*', '*'));
    els.tbUl.addEventListener('click', () => insertPrefix('- '));
    els.tbCheck.addEventListener('click', () => insertPrefix('- [ ] '));
    els.printBtn.addEventListener('click', onPrint);
    document.addEventListener('keydown', onEditorShortcuts);
  }

  function onAddSubject() {
    const s = createSubject('Nova matéria');
    selectSubject(s.id);
    renderSubjects();
    renderCurrent();
  }

  function onDeleteSubject() {
    if (!state.selectedId) return;
    const subject = state.subjects.find(s => s.id === state.selectedId);
    if (!subject) return;
    const confirmed = confirm(`Excluir a matéria "${subject.name}"?`);
    if (!confirmed) return;

    state.subjects = state.subjects.filter(s => s.id !== state.selectedId);
    state.selectedId = state.subjects[0] ? state.subjects[0].id : null;
    persist();
    renderSubjects();
    renderCurrent();
  }

  function onRenameSubject(e) {
    const value = String(e.target.value || '').trimStart();
    const s = getSelected();
    if (!s) return;
    s.name = value;
    s.updatedAt = Date.now();
    persist();
    renderSubjects();
  }

  function onEditNotes(e) {
    const s = getSelected();
    if (!s) return;
    s.notes = String(e.target.value || '');
    s.updatedAt = Date.now();
    persist();
    renderSubjectsMetaOnly();
  }

  function createSubject(name) {
    const subject = {
      id: cryptoRandomId(),
      name: name,
      notes: '',
      updatedAt: Date.now()
    };
    state.subjects.unshift(subject);
    persist();
    return subject;
  }

  function selectSubject(id) {
    state.selectedId = id;
    persist();
  }

  function getSelected() {
    return state.subjects.find(s => s.id === state.selectedId) || null;
  }

  function renderSubjects() {
    els.subjectsList.innerHTML = '';
    const items = filterSubjects(state.subjects)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .forEach(subject => {
        const li = document.createElement('li');
        li.dataset.id = subject.id;
        li.className = subject.id === state.selectedId ? 'active' : '';

        // drag & drop
        li.draggable = true;
        li.addEventListener('dragstart', (e) => onDragStart(e, subject.id));
        li.addEventListener('dragover', (e) => onDragOver(e, subject.id));
        li.addEventListener('dragleave', (e) => onDragLeave(e));
        li.addEventListener('drop', (e) => onDrop(e, subject.id));

        const title = document.createElement('div');
        title.className = 'title';
        title.textContent = subject.name || 'Sem nome';

        const meta = document.createElement('div');
        meta.className = 'meta';
        meta.textContent = formatDate(subject.updatedAt);

        li.appendChild(title);
        li.appendChild(meta);
        li.addEventListener('click', () => {
          selectSubject(subject.id);
          renderSubjects();
          renderCurrent();
        });
        els.subjectsList.appendChild(li);
      });
  }

  function renderSubjectsMetaOnly() {
    // Update only the date/meta without rebuilding all listeners
    const items = Array.from(els.subjectsList.querySelectorAll('li'));
    items.forEach(li => {
      const id = li.dataset.id;
      const s = state.subjects.find(x => x.id === id);
      if (!s) return;
      const meta = li.querySelector('.meta');
      const title = li.querySelector('.title');
      if (meta) meta.textContent = formatDate(s.updatedAt);
      if (title) title.textContent = s.name || 'Sem nome';
      li.className = s.id === state.selectedId ? 'active' : '';
    });
  }

  function renderCurrent() {
    const s = getSelected();
    if (!s) {
      els.subjectName.value = '';
      els.notesArea.value = '';
      els.subjectName.disabled = true;
      els.notesArea.disabled = true;
      els.deleteBtn.disabled = true;
      return;
    }
    els.subjectName.disabled = false;
    els.notesArea.disabled = false;
    els.deleteBtn.disabled = false;
    els.subjectName.value = s.name;
    els.notesArea.value = s.notes;
  }

  function onSearch() {
    renderSubjects();
  }

  function filterSubjects(list) {
    const q = (els.search.value || '').toLowerCase().trim();
    if (!q) return list;
    return list.filter(s =>
      (s.name && s.name.toLowerCase().includes(q)) ||
      (s.notes && s.notes.toLowerCase().includes(q))
    );
  }

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { subjects: [], selectedId: null };
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.subjects)) {
        return { subjects: [], selectedId: null };
      }
      return parsed;
    } catch (_) {
      return { subjects: [], selectedId: null };
    }
  }

  function formatDate(ts) {
    try {
      const d = new Date(ts);
      return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(d);
    } catch (_) {
      return '';
    }
  }

  function debounce(fn, wait) {
    let t = null;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  // Toolbar helpers
  function surroundSelection(prefix, suffix) {
    const el = els.notesArea;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const value = el.value;
    const selected = value.slice(start, end);
    const before = value.slice(0, start);
    const after = value.slice(end);
    const newValue = before + prefix + selected + suffix + after;
    el.value = newValue;
    el.selectionStart = start + prefix.length;
    el.selectionEnd = end + prefix.length;
    onEditNotes({ target: el });
  }

  function insertPrefix(prefix) {
    const el = els.notesArea;
    const start = el.selectionStart;
    const value = el.value;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const newValue = value.slice(0, lineStart) + prefix + value.slice(lineStart);
    el.value = newValue;
    const newPos = start + prefix.length;
    el.selectionStart = el.selectionEnd = newPos;
    onEditNotes({ target: el });
  }

  function onEditorShortcuts(e) {
    if (e.target === els.subjectName) return;
    if (e.target !== els.notesArea) return;
    if (e.ctrlKey && e.key.toLowerCase() === 'b') { e.preventDefault(); surroundSelection('**', '**'); }
    if (e.ctrlKey && e.key.toLowerCase() === 'i') { e.preventDefault(); surroundSelection('*', '*'); }
  }

  // Export/Import
  function onExport() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'caderno_estudo.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function onImportFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || '{}'));
        if (!data || !Array.isArray(data.subjects)) throw new Error('arquivo inválido');
        state = data;
        persist();
        renderSubjects();
        renderCurrent();
      } catch (err) {
        alert('Falha ao importar: ' + (err && err.message ? err.message : 'erro desconhecido'));
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  }

  // Print current subject
  function onPrint() {
    const s = getSelected();
    if (!s) return;
    const win = window.open('', '_blank');
    if (!win) return;
    const safeNotes = (s.notes || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\n/g, '<br>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/^- \[ \] /gm, '☐ ')
      .replace(/^- /gm, '• ');
    win.document.write(
      `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(s.name || 'Matéria')}</title>
       <style>body{font-family:system-ui,Segoe UI,Roboto,Arial;margin:32px;line-height:1.6;color:#111}h1{margin-top:0}hr{margin:16px 0}</style>
       </head><body><h1>${escapeHtml(s.name || 'Matéria')}</h1><hr><div>${safeNotes}</div></body></html>`
    );
    win.document.close();
    win.focus();
    win.print();
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Drag & Drop reorder
  let dragSrcId = null;
  function onDragStart(e, id) {
    dragSrcId = id;
    e.dataTransfer.effectAllowed = 'move';
  }
  function onDragOver(e, targetId) {
    e.preventDefault();
    const li = e.currentTarget;
    li.classList.add('drag-over');
    e.dataTransfer.dropEffect = 'move';
  }
  function onDragLeave(e) {
    const li = e.currentTarget;
    li.classList.remove('drag-over');
  }
  function onDrop(e, targetId) {
    e.preventDefault();
    const li = e.currentTarget;
    li.classList.remove('drag-over');
    if (!dragSrcId || dragSrcId === targetId) return;
    const fromIdx = state.subjects.findIndex(s => s.id === dragSrcId);
    const toIdx = state.subjects.findIndex(s => s.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = state.subjects.splice(fromIdx, 1);
    state.subjects.splice(toIdx, 0, moved);
    persist();
    renderSubjects();
  }

  function cryptoRandomId() {
    if (window.crypto && window.crypto.getRandomValues) {
      const buf = new Uint8Array(16);
      window.crypto.getRandomValues(buf);
      return Array.from(buf).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
})();


