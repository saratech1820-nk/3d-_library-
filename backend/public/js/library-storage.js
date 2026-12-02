(function () {
  'use strict';

  const STORAGE_KEY = 'librarypro.reader.v1';

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { books: {}, history: [], imports: {} };
      const parsed = JSON.parse(raw);
      return {
        books: parsed && typeof parsed.books === 'object' && parsed.books ? parsed.books : {},
        history: Array.isArray(parsed?.history) ? parsed.history : [],
        imports: parsed && typeof parsed.imports === 'object' && parsed.imports ? parsed.imports : {},
      };
    } catch {
      return { books: {}, history: [], imports: {} };
    }
  }

  function saveStore(store) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      return true;
    } catch {
      return false;
    }
  }

  function clampPage(page, totalPages) {
    const total = Math.max(1, Number(totalPages) || 200);
    return Math.min(total, Math.max(1, Math.round(Number(page) || 1)));
  }

  function getBookProgress(bookId, totalPages) {
    const store = loadStore();
    const total = Math.max(1, Number(totalPages) || 200);
    const entry = store.books[bookId] || {};
    const lastPage = entry.lastPage ? clampPage(entry.lastPage, total) : 1;
    const maxPage = entry.maxPage ? clampPage(entry.maxPage, total) : (entry.lastPage ? lastPage : 0);
    const completed = Boolean(entry.completed);
    const percent = completed ? 100 : (maxPage > 0 ? Math.min(100, Math.round((maxPage / total) * 100)) : 0);
    const bookmarks = Array.isArray(entry.bookmarks)
      ? entry.bookmarks.slice().sort((a, b) => a.pageNumber - b.pageNumber)
      : [];

    return {
      bookId,
      lastPage,
      maxPage,
      hasStarted: Boolean(entry.lastPage),
      percent,
      bookmarks,
      completed,
      updatedAt: entry.updatedAt || null,
    };
  }

  function setLastPage(bookId, pageNumber, totalPages) {
    const store = loadStore();
    const total = Math.max(1, Number(totalPages) || 200);
    const page = clampPage(pageNumber, total);
    const prev = store.books[bookId] || {};
    const maxPage = Math.max(page, Number(prev.maxPage) || 0);
    const now = new Date().toISOString();
    const completed = Boolean(prev.completed) || page >= total;

    store.books[bookId] = {
      ...prev,
      lastPage: page,
      maxPage,
      completed,
      updatedAt: now,
      bookmarks: Array.isArray(prev.bookmarks) ? prev.bookmarks : [],
    };

    store.history = [
      { bookId, lastPage: page, updatedAt: now },
      ...store.history.filter((item) => item.bookId !== bookId),
    ].slice(0, 30);

    saveStore(store);
    return getBookProgress(bookId, total);
  }

  function toggleBookmark(bookId, pageNumber, chapterTitle, totalPages) {
    const store = loadStore();
    const total = Math.max(1, Number(totalPages) || 200);
    const page = clampPage(pageNumber, total);
    const prev = store.books[bookId] || { lastPage: page, maxPage: page, bookmarks: [] };
    const existing = Array.isArray(prev.bookmarks) ? prev.bookmarks : [];
    const idx = existing.findIndex((b) => b.pageNumber === page);
    let added = false;

    if (idx >= 0) {
      existing.splice(idx, 1);
    } else {
      existing.push({
        pageNumber: page,
        label: chapterTitle || ('Page ' + page),
        createdAt: new Date().toISOString(),
      });
      added = true;
    }

    store.books[bookId] = {
      ...prev,
      bookmarks: existing,
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    return { added, progress: getBookProgress(bookId, total) };
  }

  function setCompleted(bookId, completed, totalPages) {
    const store = loadStore();
    const total = Math.max(1, Number(totalPages) || 200);
    const prev = store.books[bookId] || { lastPage: 1, maxPage: 1, bookmarks: [] };
    store.books[bookId] = {
      ...prev,
      completed: Boolean(completed),
      maxPage: completed ? total : Math.min(total, Number(prev.maxPage) || 1),
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    return getBookProgress(bookId, total);
  }

  function getReadingHistory() {
    return loadStore().history.slice();
  }

  function saveImportedBookContent(bookId, payload) {
    const store = loadStore();
    store.imports[bookId] = payload;
    saveStore(store);
  }

  function getImportedBookContent(bookId) {
    return loadStore().imports[bookId] || null;
  }

  function clearImportedBookContent(bookId) {
    const store = loadStore();
    delete store.imports[bookId];
    saveStore(store);
  }

  window.libraryStorage = {
    getBookProgress,
    setLastPage,
    toggleBookmark,
    setCompleted,
    getReadingHistory,
    saveImportedBookContent,
    getImportedBookContent,
    clearImportedBookContent,
  };
})();

