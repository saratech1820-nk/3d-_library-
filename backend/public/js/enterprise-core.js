(function () {
  'use strict';

  const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);

  async function request(method, path, body) {
    const opts = {
      method,
      credentials: 'same-origin',
      headers: {},
    };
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
    const closeBtn = document.getElementById('entModalClose');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (bd) {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) closeModal();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && bd && !bd.hidden) closeModal();
    });
  });

  function statCard(label, value, foot = '', accent = '') {
    return `<article class="ent-stat-card">
      <span class="ent-stat-label">${esc(label)}</span>
      <strong class="ent-stat-value" ${accent ? `style="color:${esc(accent)}"` : ''}>${esc(value)}</strong>
      ${foot ? `<span class="ent-stat-foot">${esc(foot)}</span>` : ''}
    </article>`;
  }

  function statusBadge(status) {
    const s = String(status || '').toUpperCase();
    let cls = 'ent-badge-neutral';
    if (['ACTIVE', 'AVAILABLE', 'PAID', 'COMPLETED', 'FULFILLED', 'HOLD_READY', 'NEW', 'GOOD'].includes(s)) cls = 'ent-badge-success';
    else if (['QUEUED', 'PARTIAL', 'FAIR', 'PENDING_ACTIVATION', 'WAIVED'].includes(s)) cls = 'ent-badge-warning';
    else if (['OVERDUE', 'OUTSTANDING', 'INACTIVE', 'LOCKED', 'DAMAGED', 'LOST', 'CANCELLED'].includes(s)) cls = 'ent-badge-danger';
    return `<span class="ent-badge ${cls}">${esc(s)}</span>`;
  }

  // Reusable DataTable with Search, Sort, Filter, Pagination & Empty State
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
          return sortAsc
            ? String(av).localeCompare(String(bv))
            : String(bv).localeCompare(String(av));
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
              <select class="ent-select" data-dt-filter="${esc(f.key)}" style="width:auto;min-width:150px;">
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
          if (nextInput) {
            nextInput.focus();
            nextInput.setSelectionRange(query.length, query.length);
          }
        });
      }
      container.querySelectorAll('[data-dt-filter]').forEach((sel) => {
        sel.addEventListener('change', (e) => {
          filterValues[sel.dataset.dtFilter] = e.target.value;
          page = 1;
          paint();
        });
      });
      container.querySelectorAll('[data-dt-sort]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.dtSort;
          if (sortKey === key) sortAsc = !sortAsc;
          else { sortKey = key; sortAsc = true; }
          paint();
        });
      });
      container.querySelector('[data-dt-prev]')?.addEventListener('click', () => { page--; paint(); });
      container.querySelector('[data-dt-next]')?.addEventListener('click', () => { page++; paint(); });
      if (typeof onRowAction === 'function') onRowAction(container);
    }

    paint();
  }

  function svgBarChart(items, { labelKey = 'label', valueKey = 'value', color = '#b6914f', height = 160 } = {}) {
    if (!items || !items.length) return '<div class="ent-empty">No chart data available.</div>';
    const max = Math.max(1, ...items.map((i) => Number(i[valueKey]) || 0));
    const width = 420;
    const barW = Math.max(24, Math.floor((width - 30) / items.length) - 14);
    const bars = items.map((item, idx) => {
      const val = Number(item[valueKey]) || 0;
      const barH = Math.max(4, Math.round((val / max) * (height - 46)));
      const x = 20 + idx * (barW + 14);
      const y = height - 26 - barH;
      return `
        <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="4" fill="${esc(color)}"></rect>
        <text x="${x + barW / 2}" y="${y - 5}" text-anchor="middle" font-size="11" font-weight="600" fill="#1b221e">${val}</text>
        <text x="${x + barW / 2}" y="${height - 8}" text-anchor="middle" font-size="10.5" fill="#5d6861">${esc(String(item[labelKey]).slice(0, 10))}</text>
      `;
    }).join('');
    return `<svg viewBox="0 0 ${width} ${height}" style="width:100%;max-height:${height}px;display:block;" role="img" aria-label="Analytics bar chart">${bars}</svg>`;
  }

  function exportCsv(filename, headers, rows) {
    const csvCell = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const lines = [
      headers.map(csvCell).join(','),
      ...rows.map((r) => r.map(csvCell).join(',')),
    ];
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

  // Shared DashboardLayout shell (Sidebar + TopNavigation + ProfileDropdown + NotificationDrawer)
  function mountDashboardLayout({
    user,
    navItems,
    activeNav,
    pageTitle,
    pageSubtitle,
    onNavigate,
    onSearch,
    onLogout,
    renderContent,
  }) {
    const root = document.getElementById('portalRoot');
    const initials = (user.fullName || user.username || 'LP').split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
    const roleLabel = user.role === 'ADMIN' ? 'Administrator' : user.role === 'LIBRARIAN' ? 'Librarian' : 'Student';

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
                <span class="ent-nav-left"><span class="ent-nav-dot" aria-hidden="true"></span><span>${esc(item.label)}</span></span>
              </button>`;
            }).join('')}
          </nav>
          <div class="ent-sidebar-foot">
            <a href="/#home" class="ent-public-link">← Public Digital Library</a>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-action-logout style="background:#213028;border-color:#34493e;color:#e8ece8;">Logout</button>
          </div>
        </aside>
        <div class="ent-scrim" id="entScrim" data-open="false"></div>

        <div class="ent-main-col">
          <header class="ent-topbar">
            <div class="ent-topbar-left">
              <button type="button" class="ent-icon-btn ent-mobile-menu" id="entMenuBtn" aria-label="Toggle navigation">☰</button>
              <div class="ent-page-heading">
                <h1 id="entPageTitle">${esc(pageTitle)}</h1>
                <p id="entPageSubtitle">${esc(pageSubtitle || '')}</p>
              </div>
            </div>
            <div class="ent-topbar-right">
              <div class="ent-global-search">
                <input type="search" class="ent-input" id="entGlobalSearch" placeholder="Quick search…" aria-label="Global search">
              </div>
              <span class="ent-role-pill">${esc(roleLabel)}</span>
              <button type="button" class="ent-icon-btn" id="entNotifBell" aria-label="Notifications">
                🔔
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
                  <button type="button" class="ent-dropdown-item" data-action-logout style="color:var(--ent-danger);">Sign Out</button>
                </div>
              </div>
            </div>
          </header>

          <main class="ent-workspace" id="entWorkspace" tabindex="-1">
            <div class="ent-empty">Loading workspace…</div>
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
        const id = btn.dataset.navId;
        toggleDrawer(false);
        if (id === 'logout') {
          (onLogout || window.entRouter?.logout)?.();
          return;
        }
        onNavigate(id);
      });
    });

    root.querySelectorAll('[data-action-logout]').forEach((btn) => btn.addEventListener('click', () => (onLogout || window.entRouter?.logout)?.()));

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
              <div class="ent-card" style="padding:12px;border-left:3px solid ${n.isRead ? '#d6d2c6' : 'var(--ent-gold)'};">
                <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
                  <strong>${esc(n.title)}</strong>
                  <small style="color:var(--ent-muted);">${esc(n.createdAt)}</small>
                </div>
                <p style="margin:6px 0 0;font-size:.84rem;color:var(--ent-muted);">${esc(n.message)}</p>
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
      if (e.key === 'Enter' && typeof onSearch === 'function') {
        onSearch(gSearch.value.trim());
      }
    });

    async function refreshNotifCount() {
      try {
        const res = await api.get('/notifications');
        const unread = (res.data || []).filter((n) => !n.isRead).length;
        const badge = document.getElementById('entNotifCount');
        if (badge) {
          badge.hidden = unread === 0;
          badge.textContent = String(unread);
        }
      } catch {}
    }
    refreshNotifCount();

    const workspace = document.getElementById('entWorkspace');
    renderContent(workspace);
  }

  async function renderProfileSection(workspace, user, onRefreshUser) {
    workspace.innerHTML = `
      <div class="ent-grid-2">
        <section class="ent-card">
          <header class="ent-card-head"><h3>Account Identity</h3></header>
          <div class="ent-card-body">
            <form class="ent-form" id="entProfileForm">
              <div class="ent-field">
                <label>Full Name</label>
                <input class="ent-input" id="profName" value="${esc(user.fullName)}" ${user.role === 'STUDENT' ? 'readonly' : ''}>
              </div>
              <div class="ent-field">
                <label>Email Address</label>
                <input class="ent-input" value="${esc(user.email)}" readonly>
              </div>
              <div class="ent-field">
                <label>Phone Number</label>
                <input class="ent-input" id="profPhone" value="${esc(user.phone || '')}" placeholder="+91-...">
              </div>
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
          </div>
        </section>

        <section class="ent-card">
          <header class="ent-card-head"><h3>Security &amp; Password</h3></header>
          <div class="ent-card-body">
            <form class="ent-form" id="entPasswordForm">
              <div class="ent-field">
                <label for="curPw">Current Password</label>
                <input type="password" class="ent-input" id="curPw" required>
              </div>
              <div class="ent-field">
                <label for="newPw">New Password (minimum 8 characters)</label>
                <input type="password" class="ent-input" id="newPw" minlength="8" required>
              </div>
              <div class="ent-field">
                <label for="confirmPw">Confirm New Password</label>
                <input type="password" class="ent-input" id="confirmPw" minlength="8" required>
              </div>
              <div><button type="submit" class="ent-btn ent-btn-gold">Update Password</button></div>
            </form>
          </div>
        </section>
      </div>
    `;

    document.getElementById('entProfileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.patch('/profile', {
          fullName: document.getElementById('profName').value,
          phone: document.getElementById('profPhone').value,
        });
        toast('Profile updated successfully.');
        if (onRefreshUser) onRefreshUser();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.getElementById('entPasswordForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const cur = document.getElementById('curPw').value;
      const nxt = document.getElementById('newPw').value;
      const conf = document.getElementById('confirmPw').value;
      if (nxt !== conf) {
        toast('New passwords do not match.', 'error');
        return;
      }
      try {
        await api.post('/auth/change-password', { currentPassword: cur, newPassword: nxt });
        toast('Password updated securely.');
        e.target.reset();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  window.entUI = {
    esc,
    api,
    toast,
    openModal,
    closeModal,
    confirmDialog,
    statCard,
    statusBadge,
    mountDataTable,
    svgBarChart,
    exportCsv,
    mountDashboardLayout,
    renderProfileSection,
  };
})();
