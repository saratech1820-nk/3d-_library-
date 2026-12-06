(function () {
  'use strict';

  const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);

  async function request(method, path, body) {
    const opts = { method, credentials: 'same-origin', headers: {} };
    if (method !== 'GET') opts.headers['X-LibraryPro-Request'] = '1';
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch('/api/v1' + path, opts);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(json?.error?.message || ('Request failed (' + res.status + ')'));
      err.status = res.status;
      err.code = json?.error?.code || 'API_ERROR';
      throw err;
    }
    return json;
  }

  const api = {
    get: (p) => request('GET', p),
    post: (p, b) => request('POST', p, b),
    patch: (p, b) => request('PATCH', p, b),
    del: (p) => request('DELETE', p),
  };

  function toast(message, type = 'info') {
    const stack = document.getElementById('entToastStack');
    if (!stack) return;
    const item = document.createElement('div');
    item.className = 'ent-toast';
    item.dataset.type = type;
    item.textContent = message;
    stack.appendChild(item);
    setTimeout(() => item.remove(), 3800);
  }

  const modalBackdrop = () => document.getElementById('entModalBackdrop');
  function openModal({ title, bodyHtml, footerHtml, onMount }) {
    const backdrop = modalBackdrop();
    document.getElementById('entModalTitle').textContent = title || 'Dialog';
    document.getElementById('entModalBody').innerHTML = bodyHtml || '';
    document.getElementById('entModalFoot').innerHTML = footerHtml || '';
    backdrop.hidden = false;
    if (typeof onMount === 'function') onMount(backdrop);
  }

  function closeModal() {
    const backdrop = modalBackdrop();
    if (backdrop) backdrop.hidden = true;
  }

  function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false }) {
    return new Promise((resolve) => {
      openModal({
        title,
        bodyHtml: `<p style="margin:0;color:var(--ent-text);">${esc(message)}</p>`,
        footerHtml: `
          <button type="button" class="ent-btn ent-btn-outline" data-confirm-no>Cancel</button>
          <button type="button" class="ent-btn ${danger ? 'ent-btn-danger' : 'ent-btn-primary'}" data-confirm-yes>${esc(confirmLabel)}</button>
        `,
        onMount(bd) {
          bd.querySelector('[data-confirm-no]').onclick = () => { closeModal(); resolve(false); };
          bd.querySelector('[data-confirm-yes]').onclick = () => { closeModal(); resolve(true); };
        },
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const bd = modalBackdrop();
    document.getElementById('entModalClose')?.addEventListener('click', closeModal);
    bd?.addEventListener('click', (e) => { if (e.target === bd) closeModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && bd && !bd.hidden) closeModal(); });
  });

  function navLineIcon(id) {
    const icons = {
      overview: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
      dashboard: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
      books: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
      catalog: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
      explore: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
      categories: '<path d="M3 7h18M3 12h18M3 17h12"/>',
      students: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>',
      librarians: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8v6M23 11h-6"/>',
      circulation: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
      issue: '<line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/>',
      return: '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
      history: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>',
      loans: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
      continue: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
      reading: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>',
      completed: '<polyline points="20 6 9 17 4 12"/>',
      bookmarks: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
      reservations: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/>',
      overdue: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
      fines: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
      reports: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
      notifications: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
      audit: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
      profile: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    };
    const path = icons[id] || '<circle cx="12" cy="12" r="4"/>';
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  }

  function statusBadge(status) {
    const s = String(status || '').toUpperCase();
    let cls = 'ent-badge-neutral';
    if (['ACTIVE', 'AVAILABLE', 'PAID', 'COMPLETED', 'FULFILLED', 'HOLD_READY', 'NEW', 'GOOD'].includes(s)) cls = 'ent-badge-success';
    else if (['QUEUED', 'PARTIAL', 'FAIR', 'PENDING_ACTIVATION', 'WAIVED'].includes(s)) cls = 'ent-badge-warning';
    else if (['OVERDUE', 'OUTSTANDING', 'INACTIVE', 'LOCKED', 'DAMAGED', 'LOST', 'CANCELLED'].includes(s)) cls = 'ent-badge-danger';
    return `<span class="ent-badge ${cls}">${esc(s)}</span>`;
  }

  function editorialHeader(kicker, title, subtitle, rightNote = '') {
    const today = rightNote || new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    return `
      <header class="ent-ed-header">
        <div>
          <span class="ent-ed-kicker">${esc(kicker)}</span>
          <h2 class="ent-ed-title">${esc(title)}</h2>
          ${subtitle ? `<p class="ent-ed-subtitle">${esc(subtitle)}</p>` : ''}
        </div>
        <div class="ent-ed-datestamp">${esc(today)}</div>
      </header>
    `;
  }

  function miniBookCover(book, idx = 0) {
    const palettes = window.libraryCatalogData?.PALETTES || [{ cover: '#19352B', ink: '#EFE3C2' }];
    const local = window.libraryCatalogData?.BOOKS?.find((b) => b.id === book.id || (b.isbn && b.isbn === book.isbn));
    const p = local?.palette || palettes[idx % palettes.length];
    return `
      <div class="ent-mini-cover" style="--mc-bg:${esc(p.cover)};--mc-ink:${esc(p.ink)};">
        <span class="ent-mini-cover-cat">${esc(book.categoryCode || local?.categoryCode || 'IIST')} · ${esc(book.publicationYear || local?.publicationYear || '2024')}</span>
        <strong class="ent-mini-cover-title">${esc(book.title)}</strong>
        <span class="ent-mini-cover-author">${esc(book.authorNames || local?.authorNames || '')}</span>
      </div>
    `;
  }

  function mountDataTable(container, {
    columns,
    rows,
    pageSize = 8,
    searchPlaceholder = 'Search records…',
    filters = [],
    toolbarRightHtml = '',
    emptyMessage = 'No matching records found.',
    onRowAction,
  }) {
    let query = '';
    let sortKey = '';
    let sortAsc = true;
    let page = 1;
    const filterValues = {};
    filters.forEach((f) => { filterValues[f.key] = ''; });

    function filteredRows() {
      const q = query.trim().toLowerCase();
      let list = rows.filter((row) => {
        for (const f of filters) {
          if (filterValues[f.key] && String(row[f.key] ?? '') !== filterValues[f.key]) return false;
        }
        if (!q) return true;
        return columns.some((col) => String(row[col.key] ?? '').toLowerCase().includes(q));
      });
      if (sortKey) {
        list = list.slice().sort((a, b) => {
          const av = a[sortKey] ?? '';
          const bv = b[sortKey] ?? '';
          if (typeof av === 'number' && typeof bv === 'number') return sortAsc ? av - bv : bv - av;
          return sortAsc ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
        });
      }
      return list;
    }

    function paint() {
      const list = filteredRows();
      const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
      if (page > totalPages) page = totalPages;
      const slice = list.slice((page - 1) * pageSize, page * pageSize);

      container.innerHTML = `
        <div class="ent-toolbar">
          <div class="ent-toolbar-group">
            <input type="search" class="ent-input" data-dt-search placeholder="${esc(searchPlaceholder)}" value="${esc(query)}" style="width:min(280px,100%);">
            ${filters.map((f) => `
              <select class="ent-select" data-dt-filter="${esc(f.key)}" style="width:auto;min-width:155px;">
                <option value="">${esc(f.allLabel || ('All ' + f.label))}</option>
                ${f.options.map((opt) => `<option value="${esc(opt.value)}" ${filterValues[f.key] === opt.value ? 'selected' : ''}>${esc(opt.label)}</option>`).join('')}
              </select>
            `).join('')}
          </div>
          <div class="ent-toolbar-group">${toolbarRightHtml}</div>
        </div>
        ${list.length === 0 ? `<div class="ent-empty">${esc(emptyMessage)}</div>` : `
          <div class="ent-table-wrap">
            <table class="ent-table">
              <thead>
                <tr>${columns.map((c) => c.sortable === false
                  ? `<th>${esc(c.label)}</th>`
                  : `<th><button type="button" class="ent-sort-btn" data-dt-sort="${esc(c.key)}">${esc(c.label)} ${sortKey === c.key ? (sortAsc ? '↑' : '↓') : ''}</button></th>`
                ).join('')}</tr>
              </thead>
              <tbody>
                ${slice.map((row) => `<tr>${columns.map((c) => `<td>${c.render ? c.render(row) : esc(row[c.key])}</td>`).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="ent-pagination">
            <span>Showing ${(page - 1) * pageSize + 1}–${Math.min(list.length, page * pageSize)} of ${list.length}</span>
            <div class="ent-toolbar-group">
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-dt-prev ${page <= 1 ? 'disabled' : ''}>Previous</button>
              <span>Page ${page} / ${totalPages}</span>
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-dt-next ${page >= totalPages ? 'disabled' : ''}>Next</button>
            </div>
          </div>
        `}
      `;

      const searchEl = container.querySelector('[data-dt-search]');
      if (searchEl) {
        searchEl.addEventListener('input', (e) => {
          query = e.target.value;
          page = 1;
          paint();
          const nextInput = container.querySelector('[data-dt-search]');
          if (nextInput) { nextInput.focus(); nextInput.setSelectionRange(query.length, query.length); }
        });
      }
      container.querySelectorAll('[data-dt-filter]').forEach((sel) => {
        sel.addEventListener('change', (e) => { filterValues[sel.dataset.dtFilter] = e.target.value; page = 1; paint(); });
      });
      container.querySelectorAll('[data-dt-sort]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.dtSort;
          if (sortKey === key) sortAsc = !sortAsc; else { sortKey = key; sortAsc = true; }
          paint();
        });
      });
      container.querySelector('[data-dt-prev]')?.addEventListener('click', () => { page--; paint(); });
      container.querySelector('[data-dt-next]')?.addEventListener('click', () => { page++; paint(); });
      if (typeof onRowAction === 'function') onRowAction(container);
    }

    paint();
  }

  function horizontalDisciplineBars(items) {
    if (!items || !items.length) return '<div class="ent-empty">No discipline data recorded.</div>';
    const max = Math.max(1, ...items.map((i) => Number(i.count) || 0));
    return `<div class="ent-hbar-list">${items.map((item) => {
      const pct = Math.max(6, Math.round(((Number(item.count) || 0) / max) * 100));
      return `
        <div class="ent-hbar-row">
          <div class="ent-hbar-meta">
            <strong>${esc(item.label)}</strong>
            <span>${esc(item.count)}</span>
          </div>
          <div class="ent-hbar-track"><div class="ent-hbar-fill" style="width:${pct}%;"></div></div>
        </div>
      `;
    }).join('')}</div>`;
  }

  function exportCsv(filename, headers, rows) {
    const csvCell = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const lines = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function mountDashboardLayout({
    user,
    navItems,
    activeNav,
    pageTitle,
    onNavigate,
    onSearch,
    onLogout,
    renderContent,
  }) {
    const root = document.getElementById('portalRoot');
    const initials = (user.fullName || user.username || 'LP').split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
    const roleLabel = user.role === 'ADMIN' ? 'Administrator' : user.role === 'LIBRARIAN' ? 'Librarian' : 'Student';
    const portalLabel = user.role === 'ADMIN' ? 'Administration' : user.role === 'LIBRARIAN' ? 'Operations' : 'Reading Room';

    root.innerHTML = `
      <div class="ent-shell">
        <aside class="ent-sidebar" id="entSidebar" data-open="false">
          <div class="ent-sidebar-head">
            <a href="/" class="ent-brand-lockup" title="Return to Public Digital Library">
              <span class="ent-crest" aria-hidden="true"><i></i><i></i><i></i></span>
              <span>
                <strong class="ent-brand-title">LibraryPro</strong>
                <span class="ent-brand-sub">IIST Central Library</span>
              </span>
            </a>
          </div>

          <nav class="ent-sidebar-nav" aria-label="${esc(roleLabel)} navigation">
            ${navItems.map((item) => {
              if (item.group) return `<div class="ent-nav-group-label">${esc(item.group)}</div>`;
              const isCurrent = item.id === activeNav;
              return `<button type="button" class="ent-nav-item" data-nav-id="${esc(item.id)}" aria-current="${isCurrent ? 'page' : 'false'}">
                ${navLineIcon(item.id)}
                <span>${esc(item.label)}</span>
              </button>`;
            }).join('')}
          </nav>

          <div class="ent-sidebar-foot">
            <div class="ent-sidebar-user">
              <span class="ent-sidebar-avatar">${esc(initials)}</span>
              <div class="ent-sidebar-user-meta">
                <strong>${esc(user.fullName)}</strong>
                <span>${esc(roleLabel)}</span>
              </div>
            </div>
            <div class="ent-sidebar-links">
              <a href="/#home" class="ent-public-link">← Digital Library</a>
              <button type="button" class="ent-public-link" data-action-logout style="border:0;background:transparent;cursor:pointer;color:#DFCA99;">Logout</button>
            </div>
          </div>
        </aside>
        <div class="ent-scrim" id="entScrim" data-open="false"></div>

        <div class="ent-main-col">
          <header class="ent-topbar">
            <div class="ent-topbar-left">
              <button type="button" class="ent-icon-btn ent-mobile-menu" id="entMenuBtn" aria-label="Toggle navigation">☰</button>
              <div class="ent-page-heading">
                <div class="ent-breadcrumb">IIST Central Library / ${esc(portalLabel)} / <span>${esc(pageTitle)}</span></div>
                <h1 id="entPageTitle">${esc(pageTitle)}</h1>
              </div>
            </div>

            <div class="ent-topbar-right">
              <div class="ent-global-search">
                <input type="search" class="ent-input" id="entGlobalSearch" placeholder="Search collection…" aria-label="Global search">
              </div>
              <span class="ent-role-pill">${esc(roleLabel)}</span>
              <button type="button" class="ent-icon-btn" id="entNotifBell" aria-label="Notifications">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                <span class="ent-notif-badge" id="entNotifCount" hidden>0</span>
              </button>
              <div class="ent-profile-wrap">
                <button type="button" class="ent-profile-trigger" id="entProfileBtn" aria-expanded="false">
                  <span class="ent-avatar">${esc(initials)}</span>
                  <span class="ent-profile-meta">
                    <strong>${esc(user.fullName)}</strong>
                    <small>${esc(user.studentProfile?.studentId || user.librarianProfile?.librarianId || user.email)}</small>
                  </span>
                </button>
                <div class="ent-dropdown" id="entProfileMenu" hidden>
                  <div class="ent-dropdown-head">
                    <strong>${esc(user.fullName)}</strong>
                    <span>${esc(user.email)}</span>
                  </div>
                  <button type="button" class="ent-dropdown-item" data-nav-id="profile">My Profile &amp; Password</button>
                  <a href="/#home" class="ent-dropdown-item" style="display:block;text-decoration:none;">Public Digital Library</a>
                  <button type="button" class="ent-dropdown-item" data-action-logout style="color:var(--ent-error);">Sign Out</button>
                </div>
              </div>
            </div>
          </header>

          <main class="ent-workspace" id="entWorkspace" tabindex="-1">
            <div class="ent-empty">Loading editorial workspace…</div>
          </main>
        </div>
      </div>
    `;

    const sidebar = document.getElementById('entSidebar');
    const scrim = document.getElementById('entScrim');
    const toggleDrawer = (open) => {
      sidebar.dataset.open = String(open);
      scrim.dataset.open = String(open);
    };
    document.getElementById('entMenuBtn')?.addEventListener('click', () => toggleDrawer(sidebar.dataset.open !== 'true'));
    scrim?.addEventListener('click', () => toggleDrawer(false));

    root.querySelectorAll('[data-nav-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        toggleDrawer(false);
        onNavigate(btn.dataset.navId);
      });
    });

    root.querySelectorAll('[data-action-logout]').forEach((btn) => {
      btn.addEventListener('click', () => (onLogout || window.entRouter?.logout)?.());
    });

    const profileBtn = document.getElementById('entProfileBtn');
    const profileMenu = document.getElementById('entProfileMenu');
    profileBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = profileMenu.hidden;
      profileMenu.hidden = !next;
      profileBtn.setAttribute('aria-expanded', String(next));
    });
    document.addEventListener('click', () => {
      if (profileMenu && !profileMenu.hidden) {
        profileMenu.hidden = true;
        profileBtn?.setAttribute('aria-expanded', 'false');
      }
    });

    document.getElementById('entNotifBell')?.addEventListener('click', async () => {
      try {
        const res = await api.get('/notifications');
        const list = res.data || [];
        openModal({
          title: 'Notifications',
          bodyHtml: list.length === 0
            ? '<div class="ent-empty">You have no notifications.</div>'
            : list.map((n) => `
              <div style="padding:12px 14px;border:1px solid var(--ent-border);border-left:3px solid ${n.isRead ? 'var(--ent-border)' : 'var(--ent-gold)'};background:var(--ent-bg-soft);">
                <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline;">
                  <strong>${esc(n.title)}</strong>
                  <small style="color:var(--ent-muted);">${esc(n.createdAt)}</small>
                </div>
                <p style="margin:5px 0 0;font-size:.84rem;color:var(--ent-muted);">${esc(n.message)}</p>
                ${n.isRead ? '' : `<button type="button" class="ent-link-btn" data-mark-read="${esc(n.id)}" style="margin-top:6px;">Mark as read</button>`}
              </div>
            `).join(''),
          footerHtml: '<button type="button" class="ent-btn ent-btn-outline" data-close-notif>Close</button>',
          onMount(bd) {
            bd.querySelector('[data-close-notif]').onclick = closeModal;
            bd.querySelectorAll('[data-mark-read]').forEach((b) => {
              b.onclick = async () => {
                await api.post(`/notifications/${b.dataset.markRead}/read`);
                b.remove();
                refreshNotifCount();
              };
            });
          },
        });
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    const gSearch = document.getElementById('entGlobalSearch');
    gSearch?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && typeof onSearch === 'function') onSearch(gSearch.value.trim());
    });

    async function refreshNotifCount() {
      try {
        const res = await api.get('/notifications');
        const unread = (res.data || []).filter((n) => !n.isRead).length;
        const badge = document.getElementById('entNotifCount');
        if (badge) { badge.hidden = unread === 0; badge.textContent = String(unread); }
      } catch {}
    }
    refreshNotifCount();

    renderContent(document.getElementById('entWorkspace'));
  }

  async function renderProfileSection(workspace, user, onRefreshUser) {
    workspace.innerHTML = `
      ${editorialHeader('Account & Security', 'My Profile', 'Review your institutional identity, contact record, and security credentials.')}
      <div class="ent-grid-2">
        <section class="ent-panel">
          <div class="ent-sec-head"><h2>Identity &amp; Contact</h2></div>
          <form class="ent-form" id="entProfileForm">
            <div class="ent-field"><label>Full Name</label><input class="ent-input" id="profName" value="${esc(user.fullName)}" ${user.role === 'STUDENT' ? 'readonly' : ''}></div>
            <div class="ent-field"><label>Email Address</label><input class="ent-input" value="${esc(user.email)}" readonly></div>
            <div class="ent-field"><label>Phone Number</label><input class="ent-input" id="profPhone" value="${esc(user.phone || '')}" placeholder="+91-..."></div>
            ${user.studentProfile ? `
              <div class="ent-form-grid-2">
                <div class="ent-field"><label>Student ID</label><input class="ent-input" value="${esc(user.studentProfile.studentId)}" readonly></div>
                <div class="ent-field"><label>Department</label><input class="ent-input" value="${esc(user.studentProfile.departmentName)}" readonly></div>
              </div>
              <div class="ent-form-grid-2">
                <div class="ent-field"><label>Course</label><input class="ent-input" value="${esc(user.studentProfile.course)}" readonly></div>
                <div class="ent-field"><label>Semester</label><input class="ent-input" value="Semester ${esc(user.studentProfile.semester)}" readonly></div>
              </div>
            ` : ''}
            ${user.librarianProfile ? `
              <div class="ent-form-grid-2">
                <div class="ent-field"><label>Librarian ID</label><input class="ent-input" value="${esc(user.librarianProfile.librarianId)}" readonly></div>
                <div class="ent-field"><label>Assigned Wing</label><input class="ent-input" value="${esc(user.librarianProfile.assignedWing)}" readonly></div>
              </div>
            ` : ''}
            <div><button type="submit" class="ent-btn ent-btn-primary">Save Contact Info</button></div>
          </form>
        </section>

        <section class="ent-panel">
          <div class="ent-sec-head"><h2>Password &amp; Access</h2></div>
          <form class="ent-form" id="entPasswordForm">
            <div class="ent-field"><label for="curPw">Current Password</label><input type="password" class="ent-input" id="curPw" required></div>
            <div class="ent-field"><label for="newPw">New Password (minimum 8 characters)</label><input type="password" class="ent-input" id="newPw" minlength="8" required></div>
            <div class="ent-field"><label for="confirmPw">Confirm New Password</label><input type="password" class="ent-input" id="confirmPw" minlength="8" required></div>
            <div><button type="submit" class="ent-btn ent-btn-gold">Update Password</button></div>
          </form>
        </section>
      </div>
    `;

    document.getElementById('entProfileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.patch('/profile', { fullName: document.getElementById('profName').value, phone: document.getElementById('profPhone').value });
        toast('Profile updated successfully.');
        if (onRefreshUser) onRefreshUser();
      } catch (err) { toast(err.message, 'error'); }
    });

    document.getElementById('entPasswordForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const cur = document.getElementById('curPw').value;
      const nxt = document.getElementById('newPw').value;
      const conf = document.getElementById('confirmPw').value;
      if (nxt !== conf) { toast('New passwords do not match.', 'error'); return; }
      try {
        await api.post('/auth/change-password', { currentPassword: cur, newPassword: nxt });
        toast('Password updated securely.');
        e.target.reset();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  window.entUI = {
    esc,
    api,
    toast,
    openModal,
    closeModal,
    confirmDialog,
    statusBadge,
    editorialHeader,
    miniBookCover,
    mountDataTable,
    horizontalDisciplineBars,
    exportCsv,
    mountDashboardLayout,
    renderProfileSection,
  };
})();
