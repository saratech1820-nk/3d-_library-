(function () {
  'use strict';

  const {
    esc,
    api,
    toast,
    openModal,
    closeModal,
    confirmDialog,
    statusBadge,
    editorialHeader,
    horizontalDisciplineBars,
    mountDataTable,
    exportCsv,
    mountDashboardLayout,
    renderProfileSection,
  } = window.entUI;

  const NAV_ITEMS = [
    { group: 'Overview' },
    { id: 'overview', label: 'Dashboard' },
    { group: 'Collection' },
    { id: 'books', label: 'Book Management' },
    { id: 'categories', label: 'Categories' },
    { group: 'People' },
    { id: 'students', label: 'Student Management' },
    { id: 'librarians', label: 'Librarian Management' },
    { group: 'Operations' },
    { id: 'circulation', label: 'Book Circulation' },
    { id: 'reservations', label: 'Reservations' },
    { id: 'fines', label: 'Fine Management' },
    { group: 'Intelligence' },
    { id: 'reports', label: 'Reports & Analytics' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'audit', label: 'Audit Logs' },
    { group: 'System' },
    { id: 'settings', label: 'System Settings' },
    { id: 'profile', label: 'My Profile' },
  ];

  const TITLES = {
    overview: ['Library Administration', 'Institutional Governance', 'Curated academic inventory, scholar records, circulation oversight, and fine ledger.'],
    books: ['Book Management', 'Collection', 'Catalog metadata, cover curation, physical copy quantities, and archive governance.'],
    categories: ['Academic Disciplines', 'Collection', 'Taxonomy across Computer Science, Artificial Intelligence, Data Management, and Software Engineering.'],
    students: ['Student Management', 'People', 'Provision scholar accounts with atomic server-side IDs (IIST26AI0001), inspect history, and export records.'],
    librarians: ['Librarian Management', 'People', 'Manage circulation staff credentials, wing assignments, and operational scopes.'],
    circulation: ['Book Circulation', 'Operations', 'Issue, return, renew, and audit active physical copy loans across Floor 01 shelves.'],
    reservations: ['Reservations Queue', 'Operations', 'Allocate available copies to waiting holds or release expired reservations.'],
    fines: ['Fine Management', 'Operations', 'Audit overdue fine assessments, collect desk payments, and record authorized waivers.'],
    reports: ['Reports & Analytics', 'Intelligence', 'Live collection inventory, circulation volume, scholar activity, and fine reconciliation with CSV & PDF export.'],
    notifications: ['Institutional Dispatches', 'Intelligence', 'Compose targeted campus announcements and inspect delivery history.'],
    audit: ['Audit Logs', 'Intelligence', 'Immutable PostgreSQL ledger of authentication, identity provisioning, and circulation events.'],
    settings: ['System Settings', 'System', 'Configure IIST borrowing policies, loan durations, renewal allowances, and overdue fine rates.'],
    profile: ['Administrator Profile', 'System', 'Manage institutional contact credentials and password security.'],
  };

  const DISCIPLINE_NAMES = {
    CS: 'Computer Science',
    AI: 'Artificial Intelligence',
    SE: 'Software Engineering',
    DM: 'Data Management',
  };

  function mapDisciplineLabel(code) {
    const clean = String(code || '').trim().toUpperCase();
    return DISCIPLINE_NAMES[clean] || 'Other';
  }

  function render(user, section = 'overview', options = {}) {
    const [title, group] = TITLES[section] || TITLES.overview;
    mountDashboardLayout({
      user,
      navItems: NAV_ITEMS,
      activeNav: section,
      pageTitle: title,
      pageSubtitle: group,
      onNavigate: (next) => render(user, next, options),
      onSearch: (q) => render(user, 'books', { ...options, query: q, category: '' }),
      onLogout: options.onLogout,
      renderContent: (ws) => loadSection(ws, user, section, options),
    });
  }

  async function loadSection(ws, user, section, options = {}) {
    ws.innerHTML = '<div class="ent-empty">Loading institutional records from PostgreSQL…</div>';
    try {
      if (section === 'overview') return await renderOverview(ws, user);
      if (section === 'books') return await renderBooks(ws, user, options);
      if (section === 'categories') return await renderCategories(ws, user, options);
      if (section === 'students') return await renderStudents(ws, user);
      if (section === 'librarians') return await renderLibrarians(ws, user);
      if (section === 'circulation') return await renderCirculation(ws, user);
      if (section === 'reservations') return await renderReservations(ws, user);
      if (section === 'fines') return await renderFines(ws, user);
      if (section === 'reports') return await renderReports(ws, user);
      if (section === 'notifications') return await renderNotifications(ws);
      if (section === 'settings') return await renderSettings(ws);
      if (section === 'audit') return await renderAudit(ws);
      if (section === 'profile') return await renderProfileSection(ws, user, options.onRefreshUser);
    } catch (err) {
      ws.innerHTML = `<div class="ent-alert ent-alert-error">${esc(err.message)}</div>`;
    }
  }

  async function renderOverview(ws, user) {
    const { data } = await api.get('/admin/overview');
    const k = data.kpis || {};
    const [, kicker, subtitle] = TITLES.overview;

    // Aggregate category counts cleanly in case backend emits lowercase/alias codes
    const bucketMap = new Map();
    ['Computer Science', 'Artificial Intelligence', 'Software Engineering', 'Data Management'].forEach((n) => bucketMap.set(n, 0));
    (data.categoryDistribution || []).forEach((item) => {
      const label = mapDisciplineLabel(item.category);
      bucketMap.set(label, (bucketMap.get(label) || 0) + Number(item.count || 0));
    });
    const disciplineItems = Array.from(bucketMap.entries())
      .filter(([label, count]) => label !== 'Other' || count > 0)
      .map(([label, count]) => ({ label, count }));

    const activityRows = (data.recentActivity || []).slice(0, 10);

    ws.innerHTML = `
      ${editorialHeader(kicker, 'Library Administration', subtitle, 'IIST Central Archive · PostgreSQL Live')}

      <section class="ent-admin-metrics-grid">
        <article class="ent-hero-stat">
          <div>
            <span class="ent-metric-label">Total Catalog Volumes</span>
            <div class="ent-hero-stat-num">${esc(k.totalBooks ?? 0)}</div>
          </div>
          <p>Active scholarly titles curated across Computer Science, Artificial Intelligence, Software Engineering, and Data Management.</p>
        </article>

        <div class="ent-tri-metrics">
          <div class="ent-metric-col">
            <span class="ent-metric-label">Total Students</span>
            <div class="ent-metric-col-num" data-tone="forest">${esc(k.totalStudents ?? 0)}</div>
            <span class="ent-metric-note">Registered academic borrowers</span>
          </div>
          <div class="ent-metric-col">
            <span class="ent-metric-label">Books Issued</span>
            <div class="ent-metric-col-num">${esc(k.booksIssued ?? 0)}</div>
            <span class="ent-metric-note">Active physical circulation</span>
          </div>
          <div class="ent-metric-col">
            <span class="ent-metric-label">Overdue Books</span>
            <div class="ent-metric-col-num" data-tone="${Number(k.overdueBooks) > 0 ? 'error' : 'forest'}">${esc(k.overdueBooks ?? 0)}</div>
            <span class="ent-metric-note">${Number(k.overdueBooks) > 0 ? 'Requires notice dispatch' : 'All loans in standing'}</span>
          </div>
        </div>

        <div class="ent-secondary-strip">
          <div class="ent-strip-item">
            <span class="ent-metric-label">Total Librarians</span>
            <strong>${esc(k.totalLibrarians ?? 0)}</strong>
            <span class="ent-metric-note">Circulation desk staff</span>
          </div>
          <div class="ent-strip-item">
            <span class="ent-metric-label">Books Available</span>
            <strong>${esc(k.booksAvailable ?? 0)}</strong>
            <span class="ent-metric-note">Ready on Floor 01 shelves</span>
          </div>
          <div class="ent-strip-item">
            <span class="ent-metric-label">Pending Reservations</span>
            <strong>${esc(k.pendingReservations ?? 0)}</strong>
            <span class="ent-metric-note">Queued or hold-ready</span>
          </div>
          <div class="ent-strip-item">
            <span class="ent-metric-label">Outstanding Fines</span>
            <strong style="${Number(k.totalOutstandingFines) > 0 ? 'color:var(--ent-warning);' : ''}">₹${Number(k.totalOutstandingFines || 0).toFixed(2)}</strong>
            <span class="ent-metric-note">Uncollected ledger balance</span>
          </div>
        </div>
      </section>

      <section class="ent-asym-2">
        <article class="ent-panel">
          <header class="ent-sec-head">
            <div>
              <h2>Collection by Discipline</h2>
              <p>Title distribution across institutional faculties</p>
            </div>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="admGoReports">Full Reports</button>
          </header>
          ${horizontalDisciplineBars(disciplineItems)}
        </article>

        <article class="ent-panel">
          <header class="ent-sec-head">
            <div>
              <h2>Administrative Shortcuts</h2>
              <p>Direct institutional actions</p>
            </div>
          </header>
          <div class="ent-shortcut-list">
            <button type="button" class="ent-shortcut-btn" id="admQuickAddStudent">
              <div>
                <strong>Create Student ID</strong>
                <small>Atomic sequence generation (IIST26AI0001)</small>
              </div>
              <span class="ent-arrow">&rarr;</span>
            </button>
            <button type="button" class="ent-shortcut-btn" id="admQuickAddBook">
              <div>
                <strong>Add New Book</strong>
                <small>Catalog volume, shelf tag, and physical copies</small>
              </div>
              <span class="ent-arrow">&rarr;</span>
            </button>
            <button type="button" class="ent-shortcut-btn" id="admQuickAddLib">
              <div>
                <strong>Add Librarian</strong>
                <small>Provision circulation desk staff credentials</small>
              </div>
              <span class="ent-arrow">&rarr;</span>
            </button>
            <button type="button" class="ent-shortcut-btn" id="admQuickSettings">
              <div>
                <strong>Policy Settings</strong>
                <small>Loan window, renewal limits, and fine tariff</small>
              </div>
              <span class="ent-arrow">&rarr;</span>
            </button>
          </div>
        </article>
      </section>

      <section class="ent-panel">
        <header class="ent-sec-head">
          <div>
            <h2>Recent Institutional Activity</h2>
            <p>Latest entries from the immutable audit ledger</p>
          </div>
          <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="admAllAudit">View All Activity</button>
        </header>
        <div class="ent-table-wrap">
          <table class="ent-table">
            <thead>
              <tr>
                <th>Activity</th>
                <th>Responsible User</th>
                <th>Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${activityRows.map((a) => `
                <tr>
                  <td>
                    <strong>${esc(a.action)}</strong> · <span style="color:var(--ent-muted);">${esc(a.entityType)} ${esc(a.entityId)}</span>
                    ${a.details ? `<div style="font-size:.77rem;color:var(--ent-muted);margin-top:2px;">${esc(a.details)}</div>` : ''}
                  </td>
                  <td>
                    <span>${esc(a.actorName || a.actorRole || 'System')}</span>
                  </td>
                  <td style="font-family:var(--ent-mono);font-size:.75rem;color:var(--ent-muted);">${esc(a.createdAt)}</td>
                  <td>${statusBadge(a.actorRole || 'ACTIVE')}</td>
                </tr>
              `).join('') || '<tr><td colspan="4" class="ent-empty">No recent institutional activity recorded.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;

    document.getElementById('admGoReports').onclick = () => render(user, 'reports');
    document.getElementById('admAllAudit').onclick = () => render(user, 'audit');
    document.getElementById('admQuickAddStudent').onclick = () => openAddStudentModal(user, () => render(user, 'students'));
    document.getElementById('admQuickAddBook').onclick = () => openBookModal(null, () => render(user, 'books'));
    document.getElementById('admQuickAddLib').onclick = () => openAddLibrarianModal(() => render(user, 'librarians'));
    document.getElementById('admQuickSettings').onclick = () => render(user, 'settings');
  }

  function openBookModal(existing, onDone) {
    const isEdit = Boolean(existing);
    let uploadedCoverData = existing?.coverImageUrl || '';
    openModal({
      title: isEdit ? 'Edit Book Details' : 'Add New Book to Catalog',
      bodyHtml: `
        <form class="ent-form" id="admBookForm">
          <div class="ent-field"><label>Book Title *</label><input class="ent-input" id="bkTitle" required value="${esc(existing?.title || '')}"></div>
          <div class="ent-field"><label>Subtitle</label><input class="ent-input" id="bkSubtitle" value="${esc(existing?.subtitle || '')}"></div>
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>ISBN *</label><input class="ent-input" id="bkIsbn" ${isEdit ? 'readonly' : 'required'} value="${esc(existing?.isbn || '')}" placeholder="978-..."></div>
            <div class="ent-field"><label>Author(s) *</label><input class="ent-input" id="bkAuthors" required value="${esc(existing?.authorNames || '')}"></div>
          </div>
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Category</label>
              <select class="ent-select" id="bkCat">
                ${['CS', 'AI', 'DM', 'SE'].map((c) => `<option value="${c}" ${existing?.categoryCode === c ? 'selected' : ''}>${c} — ${mapDisciplineLabel(c)}</option>`).join('')}
              </select>
            </div>
            <div class="ent-field"><label>Publisher</label><input class="ent-input" id="bkPub" value="${esc(existing?.publisher || 'IIST Academic Press')}"></div>
          </div>
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Publication Year</label><input type="number" class="ent-input" id="bkYear" value="${esc(existing?.publicationYear || 2026)}"></div>
            <div class="ent-field"><label>Total Pages (min 200)</label><input type="number" class="ent-input" id="bkPages" min="200" value="${esc(existing?.pageCount || 220)}"></div>
          </div>
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Primary Shelf</label><input class="ent-input" id="bkShelf" value="${esc(existing?.primaryShelf || 'CS-A01')}"></div>
            <div class="ent-field"><label>Copy Quantity</label><input type="number" class="ent-input" id="bkQty" min="1" max="50" value="${esc(existing?.totalCopies || 2)}"></div>
          </div>
          <div class="ent-field">
            <label>Book Cover (Upload Image or Paste URL)</label>
            <input type="file" accept="image/*" class="ent-input" id="bkCoverFile" style="padding:6px;">
            <input type="url" class="ent-input" id="bkCoverUrl" placeholder="https://..." value="${esc(existing?.coverImageUrl || '')}" style="margin-top:6px;">
          </div>
          <div class="ent-field"><label>Description</label><textarea class="ent-textarea" id="bkDesc">${esc(existing?.description || '')}</textarea></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="ent-btn ent-btn-outline" id="bkCancel">Cancel</button>
        <button type="submit" form="admBookForm" class="ent-btn ent-btn-primary" id="bkSubmitBtn">${isEdit ? 'Save Changes' : 'Create Book'}</button>
      `,
      onMount(bd) {
        bd.querySelector('#bkCancel').onclick = closeModal;
        bd.querySelector('#bkCoverFile').onchange = (ev) => {
          const f = ev.target.files?.[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            uploadedCoverData = String(reader.result || '');
            bd.querySelector('#bkCoverUrl').value = uploadedCoverData.slice(0, 120) + '…';
          };
          reader.readAsDataURL(f);
        };
        const submitBtn = bd.querySelector('#bkSubmitBtn');
        bd.querySelector('#admBookForm').onsubmit = async (ev) => {
          ev.preventDefault();
          if (submitBtn.disabled) return;
          const urlField = bd.querySelector('#bkCoverUrl').value.trim();
          const payload = {
            title: bd.querySelector('#bkTitle').value.trim(),
            subtitle: bd.querySelector('#bkSubtitle').value.trim(),
            isbn: bd.querySelector('#bkIsbn').value.trim(),
            authorNames: bd.querySelector('#bkAuthors').value.trim(),
            categoryCode: bd.querySelector('#bkCat').value,
            publisher: bd.querySelector('#bkPub').value.trim(),
            publicationYear: Number(bd.querySelector('#bkYear').value) || 2026,
            pageCount: Math.max(200, Number(bd.querySelector('#bkPages').value) || 220),
            primaryShelf: bd.querySelector('#bkShelf').value.trim(),
            quantity: Number(bd.querySelector('#bkQty').value) || 2,
            coverImageUrl: uploadedCoverData.startsWith('data:') ? uploadedCoverData : urlField,
            description: bd.querySelector('#bkDesc').value.trim(),
          };
          submitBtn.disabled = true;
          try {
            if (isEdit) await api.patch(`/admin/books/${existing.id}`, payload);
            else await api.post('/admin/books', payload);
            toast(isEdit ? 'Book updated in PostgreSQL.' : 'New book added to PostgreSQL.');
            closeModal();
            onDone();
          } catch (err) {
            toast(err.message, 'error');
            submitBtn.disabled = false;
          }
        };
      },
    });
  }

  async function renderBooks(ws, user, options = {}) {
    const res = await api.get(`/books?includeArchived=true&q=${encodeURIComponent(options.query || '')}`);
    const allBooks = res.data || [];
    const books = options.category ? allBooks.filter((b) => b.categoryCode === options.category) : allBooks;
    const [title, kicker, subtitle] = TITLES.books;
    const catNote = options.category ? `Filtered: ${mapDisciplineLabel(options.category)} (${options.category})` : `${books.length} Catalog Titles`;

    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, catNote)}
      <section class="ent-panel">
        ${options.category ? `<div style="margin-bottom:14px;display:flex;align-items:center;gap:10px;"><span class="ent-role-pill">Discipline: ${esc(mapDisciplineLabel(options.category))}</span><button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="admClearCatFilter">Show All Disciplines</button></div>` : ''}
        <div id="admBooksTable"></div>
      </section>
    `;

    const clearBtn = document.getElementById('admClearCatFilter');
    if (clearBtn) {
      clearBtn.onclick = () => render(user, 'books', { ...options, category: '' });
    }

    mountDataTable(document.getElementById('admBooksTable'), {
      rows: books,
      searchPlaceholder: 'Search by title, author, ISBN, shelf…',
      filters: [
        {
          key: 'categoryCode',
          label: 'Discipline',
          options: [
            { value: 'CS', label: 'Computer Science (CS)' },
            { value: 'AI', label: 'Artificial Intelligence (AI)' },
            { value: 'DM', label: 'Data Management (DM)' },
            { value: 'SE', label: 'Software Engineering (SE)' },
          ],
        },
      ],
      toolbarRightHtml: `<button type="button" class="ent-btn ent-btn-primary" id="admAddBookBtn">+ Add Book</button>`,
      columns: [
        { key: 'title', label: 'Title & Author', render: (r) => `<strong>${esc(r.title)}</strong><div style="font-size:.76rem;color:var(--ent-muted);">${esc(r.authorNames)}</div>` },
        { key: 'isbn', label: 'ISBN', render: (r) => `<code>${esc(r.isbn)}</code>` },
        { key: 'categoryCode', label: 'Discipline', render: (r) => statusBadge(r.categoryCode) },
        { key: 'availableCopies', label: 'Availability', render: (r) => `${r.availableCopies} / ${r.totalCopies} avail.` },
        { key: 'primaryShelf', label: 'Shelf' },
        { key: 'archived', label: 'Status', render: (r) => statusBadge(r.archived ? 'INACTIVE' : 'ACTIVE') },
        {
          key: 'id',
          label: 'Actions',
          sortable: false,
          render: (r) => `
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-view-book="${esc(r.id)}">Details</button>
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-edit-book="${esc(r.id)}">Edit</button>
              ${r.archived ? '' : `<button type="button" class="ent-btn ent-btn-danger ent-btn-sm" data-arch-book="${esc(r.id)}">Archive</button>`}
            </div>
          `,
        },
      ],
      onRowAction(el) {
        el.querySelector('#admAddBookBtn').onclick = () => openBookModal(null, () => renderBooks(ws, user, options));
        el.querySelectorAll('[data-view-book]').forEach((b) => {
          b.onclick = () => {
            const bk = books.find((x) => x.id === b.dataset.viewBook);
            if (!bk) return;
            openModal({
              title: bk.title,
              bodyHtml: `
                <p style="margin:0;color:var(--ent-muted);font-weight:600;">By ${esc(bk.authorNames)}</p>
                <p style="margin:0;">${esc(bk.description || 'No description provided.')}</p>
                <dl style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0;padding-top:10px;border-top:1px solid var(--ent-border);font-size:.84rem;">
                  <div><dt style="color:var(--ent-muted);">ISBN</dt><dd style="margin:2px 0;"><code>${esc(bk.isbn)}</code></dd></div>
                  <div><dt style="color:var(--ent-muted);">Discipline</dt><dd style="margin:2px 0;">${esc(mapDisciplineLabel(bk.categoryCode))}</dd></div>
                  <div><dt style="color:var(--ent-muted);">Publisher</dt><dd style="margin:2px 0;">${esc(bk.publisher)} (${esc(bk.publicationYear)})</dd></div>
                  <div><dt style="color:var(--ent-muted);">Shelf &amp; Pages</dt><dd style="margin:2px 0;">${esc(bk.primaryShelf)} · ${esc(bk.pageCount || 220)} pp.</dd></div>
                  <div><dt style="color:var(--ent-muted);">Physical Copies</dt><dd style="margin:2px 0;">${bk.availableCopies} available / ${bk.totalCopies} total</dd></div>
                  <div><dt style="color:var(--ent-muted);">Status</dt><dd style="margin:2px 0;">${bk.archived ? 'Archived' : 'Active'}</dd></div>
                </dl>
              `,
              footerHtml: '<button type="button" class="ent-btn ent-btn-outline" id="vbClose">Close</button>',
              onMount(bd) { bd.querySelector('#vbClose').onclick = closeModal; },
            });
          };
        });
        el.querySelectorAll('[data-edit-book]').forEach((b) => {
          b.onclick = () => openBookModal(books.find((x) => x.id === b.dataset.editBook), () => renderBooks(ws, user, options));
        });
        el.querySelectorAll('[data-arch-book]').forEach((b) => {
          b.onclick = async () => {
            const ok = await confirmDialog({ title: 'Archive Book', message: 'Archive this title from active circulation?', confirmLabel: 'Archive', danger: true });
            if (!ok) return;
            try {
              await api.del(`/admin/books/${b.dataset.archBook}`);
              toast('Book archived.');
              renderBooks(ws, user, options);
            } catch (err) {
              toast(err.message, 'error');
            }
          };
        });
      },
    });
  }

  async function renderCategories(ws, user, options = {}) {
    const res = await api.get('/books?includeArchived=true');
    const books = res.data || [];
    const [title, kicker, subtitle] = TITLES.categories;

    const groups = new Map();
    ['CS', 'AI', 'DM', 'SE'].forEach((code) => {
      groups.set(code, { code, name: mapDisciplineLabel(code), activeTitles: 0, archivedTitles: 0, totalCopies: 0, availableCopies: 0, shelves: new Set() });
    });

    books.forEach((b) => {
      const code = String(b.categoryCode || 'OT').toUpperCase();
      if (!groups.has(code)) {
        groups.set(code, { code, name: mapDisciplineLabel(code), activeTitles: 0, archivedTitles: 0, totalCopies: 0, availableCopies: 0, shelves: new Set() });
      }
      const g = groups.get(code);
      if (b.archived) g.archivedTitles += 1;
      else g.activeTitles += 1;
      g.totalCopies += Number(b.totalCopies || 0);
      g.availableCopies += Number(b.availableCopies || 0);
      if (b.primaryShelf) g.shelves.add(b.primaryShelf);
    });

    const list = Array.from(groups.values());
    const totalActive = list.reduce((s, g) => s + g.activeTitles, 0);
    const totalPhysical = list.reduce((s, g) => s + g.totalCopies, 0);
    const totalAvail = list.reduce((s, g) => s + g.availableCopies, 0);

    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${list.length} Disciplines`)}

      <section class="ent-typographic-row">
        <div class="ent-metric-col">
          <span class="ent-metric-label">Disciplines</span>
          <div class="ent-metric-col-num" data-tone="forest">${list.length}</div>
          <span class="ent-metric-note">Active academic faculties</span>
        </div>
        <div class="ent-metric-col">
          <span class="ent-metric-label">Active Titles</span>
          <div class="ent-metric-col-num">${totalActive}</div>
          <span class="ent-metric-note">Circulating catalog volumes</span>
        </div>
        <div class="ent-metric-col">
          <span class="ent-metric-label">Physical Holdings</span>
          <div class="ent-metric-col-num">${totalPhysical}</div>
          <span class="ent-metric-note">Total accessioned copies</span>
        </div>
        <div class="ent-metric-col">
          <span class="ent-metric-label">On-Shelf Ready</span>
          <div class="ent-metric-col-num" data-tone="forest">${totalAvail}</div>
          <span class="ent-metric-note">Available for immediate issue</span>
        </div>
      </section>

      <section class="ent-asym-2">
        <article class="ent-panel">
          <header class="ent-sec-head">
            <div>
              <h2>Discipline Holdings Registry</h2>
              <p>Click any discipline to inspect its volumes in Book Management</p>
            </div>
            <button type="button" class="ent-btn ent-btn-primary ent-btn-sm" id="catAddBookBtn">+ Add Title</button>
          </header>
          <div class="ent-table-wrap">
            <table class="ent-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Discipline Name</th>
                  <th>Titles (Active / Arch.)</th>
                  <th>Physical Copies</th>
                  <th>Primary Shelves</th>
                  <th>Inspect</th>
                </tr>
              </thead>
              <tbody>
                ${list.map((g) => `
                  <tr>
                    <td>${statusBadge(g.code)}</td>
                    <td><strong>${esc(g.name)}</strong></td>
                    <td>${g.activeTitles} active · ${g.archivedTitles} archived</td>
                    <td>${g.availableCopies} / ${g.totalCopies} avail.</td>
                    <td style="font-family:var(--ent-mono);font-size:.76rem;color:var(--ent-muted);">${esc(Array.from(g.shelves).slice(0, 3).join(', ') || 'Floor 01')}</td>
                    <td><button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-open-cat="${esc(g.code)}">View Books</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </article>

        <article class="ent-panel">
          <header class="ent-sec-head">
            <div>
              <h2>Proportion by Subject</h2>
              <p>Active volumes per faculty</p>
            </div>
          </header>
          ${horizontalDisciplineBars(list.map((g) => ({ label: g.name, count: g.activeTitles })))}
        </article>
      </section>
    `;

    document.getElementById('catAddBookBtn').onclick = () => openBookModal(null, () => renderCategories(ws, user, options));
    ws.querySelectorAll('[data-open-cat]').forEach((btn) => {
      btn.onclick = () => render(user, 'books', { ...options, category: btn.dataset.openCat });
    });
  }

  function openAddStudentModal(user, onDone, existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? `Edit Student (${existing.studentId})` : 'Create Student Account & Generate Student ID',
      bodyHtml: `
        <form class="ent-form" id="admStudentForm">
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Full Name *</label><input class="ent-input" id="stName" required value="${esc(existing?.fullName || '')}"></div>
            <div class="ent-field"><label>Email Address *</label><input type="email" class="ent-input" id="stEmail" required value="${esc(existing?.email || '')}"></div>
          </div>
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Phone Number</label><input class="ent-input" id="stPhone" value="${esc(existing?.phone || '')}" placeholder="+91-..."></div>
            <div class="ent-field"><label>Admission Number *</label><input class="ent-input" id="stAdm" ${isEdit ? 'readonly' : 'required'} value="${esc(existing?.admissionNumber || '')}" placeholder="e.g. ADM-2026-205"></div>
          </div>
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Department *</label>
              <select class="ent-select" id="stDept" ${isEdit ? 'disabled' : ''}>
                <option value="AI" ${existing?.departmentCode === 'AI' ? 'selected' : ''}>AI — Artificial Intelligence</option>
                <option value="CS" ${existing?.departmentCode === 'CS' ? 'selected' : ''}>CS — Computer Science</option>
                <option value="DM" ${existing?.departmentCode === 'DM' ? 'selected' : ''}>DM — Data Science &amp; Math</option>
                <option value="SE" ${existing?.departmentCode === 'SE' ? 'selected' : ''}>SE — Software Engineering</option>
                <option value="ME" ${existing?.departmentCode === 'ME' ? 'selected' : ''}>ME — Mechanical Engineering</option>
              </select>
            </div>
            <div class="ent-field"><label>Course *</label><input class="ent-input" id="stCourse" required value="${esc(existing?.course || 'B.Tech Artificial Intelligence')}"></div>
          </div>
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Academic Year (YY)</label><input class="ent-input" id="stYear" ${isEdit ? 'readonly' : ''} value="${esc(existing?.academicYear || '26')}" maxlength="4"></div>
            <div class="ent-field"><label>Semester</label><input type="number" class="ent-input" id="stSem" min="1" max="12" value="${esc(existing?.semester || 1)}"></div>
          </div>
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Date of Joining</label><input type="date" class="ent-input" id="stDoj" value="${esc(existing?.dateOfJoining || '2026-08-01')}"></div>
            <div class="ent-field"><label>Account Status</label>
              <select class="ent-select" id="stStatus">
                <option value="ACTIVE" ${existing?.accountStatus === 'ACTIVE' ? 'selected' : ''}>ACTIVE</option>
                <option value="INACTIVE" ${existing?.accountStatus === 'INACTIVE' ? 'selected' : ''}>INACTIVE</option>
                ${isEdit ? `<option value="LOCKED" ${existing?.accountStatus === 'LOCKED' ? 'selected' : ''}>LOCKED</option>` : ''}
              </select>
            </div>
          </div>
          <div class="ent-field">
            <label>${isEdit ? 'Student ID (Authorized Admin Correction)' : 'Student ID (Leave blank for automatic server-side IIST26AI000X)'}</label>
            <input class="ent-input" id="stCustomId" value="${esc(existing?.studentId || '')}" placeholder="Auto-generated by PostgreSQL sequence if blank">
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="ent-btn ent-btn-outline" id="stCancel">Cancel</button>
        <button type="submit" form="admStudentForm" class="ent-btn ent-btn-primary" id="stSubmitBtn">${isEdit ? 'Update Student' : 'Create Student & Generate ID'}</button>
      `,
      onMount(bd) {
        bd.querySelector('#stCancel').onclick = closeModal;
        const submitBtn = bd.querySelector('#stSubmitBtn');
        bd.querySelector('#admStudentForm').onsubmit = async (ev) => {
          ev.preventDefault();
          if (submitBtn.disabled) return;
          const deptEl = bd.querySelector('#stDept');
          const deptCode = deptEl.value;
          const deptName = deptEl.options[deptEl.selectedIndex]?.text.split('—')[1]?.trim() || deptCode;
          const payload = {
            fullName: bd.querySelector('#stName').value.trim(),
            email: bd.querySelector('#stEmail').value.trim(),
            phone: bd.querySelector('#stPhone').value.trim(),
            admissionNumber: bd.querySelector('#stAdm').value.trim(),
            departmentCode: deptCode,
            departmentName: deptName,
            course: bd.querySelector('#stCourse').value.trim(),
            academicYear: bd.querySelector('#stYear').value.trim() || '26',
            semester: Number(bd.querySelector('#stSem').value) || 1,
            dateOfJoining: bd.querySelector('#stDoj').value,
            accountStatus: bd.querySelector('#stStatus').value,
            studentId: bd.querySelector('#stCustomId').value.trim(),
          };
          submitBtn.disabled = true;
          try {
            if (isEdit) {
              await api.patch(`/admin/students/${existing.id}`, payload);
              toast('Student record updated.');
              closeModal();
              onDone();
            } else {
              const res = await api.post('/admin/students', payload);
              const d = res.data;
              closeModal();
              openModal({
                title: 'Student Account Provisioned',
                bodyHtml: `
                  <div class="ent-alert ent-alert-success">Unique Student ID generated safely inside PostgreSQL transaction.</div>
                  <dl style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0;">
                    <div><dt style="font-size:.74rem;color:var(--ent-muted);">Student ID</dt><dd style="margin:2px 0;font-family:var(--ent-mono);font-weight:700;">${esc(d.studentId)}</dd></div>
                    <div><dt style="font-size:.74rem;color:var(--ent-muted);">Full Name</dt><dd style="margin:2px 0;font-weight:600;">${esc(d.fullName)}</dd></div>
                    <div><dt style="font-size:.74rem;color:var(--ent-muted);">Email</dt><dd style="margin:2px 0;">${esc(d.email)}</dd></div>
                    <div><dt style="font-size:.74rem;color:var(--ent-muted);">One-Time Temporary Password</dt><dd style="margin:2px 0;font-family:var(--ent-mono);font-weight:700;color:var(--ent-error);">${esc(d.temporaryPassword)}</dd></div>
                  </dl>
                  <p style="margin:0;font-size:.8rem;color:var(--ent-muted);">Share these credentials securely. The permanent ledger never stores or displays plaintext passwords.</p>
                `,
                footerHtml: '<button type="button" class="ent-btn ent-btn-primary" id="stDoneAck">Done</button>',
                onMount(ack) { ack.querySelector('#stDoneAck').onclick = () => { closeModal(); onDone(); }; },
              });
            }
          } catch (err) {
            toast(err.message, 'error');
            submitBtn.disabled = false;
          }
        };
      },
    });
  }

  async function renderStudents(ws, user) {
    const res = await api.get('/admin/students');
    const students = res.data || [];
    const [title, kicker, subtitle] = TITLES.students;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${students.length} Enrolled Scholars`)}
      <section class="ent-panel"><div id="admStudentsTable"></div></section>
    `;
    mountDataTable(document.getElementById('admStudentsTable'), {
      rows: students,
      searchPlaceholder: 'Search Student ID, name, email, admission #…',
      filters: [
        { key: 'departmentCode', label: 'Department', options: ['AI', 'CS', 'DM', 'SE', 'ME'].map((d) => ({ value: d, label: d })) },
        { key: 'accountStatus', label: 'Status', options: [{ value: 'ACTIVE', label: 'ACTIVE' }, { value: 'INACTIVE', label: 'INACTIVE' }, { value: 'LOCKED', label: 'LOCKED' }] },
      ],
      toolbarRightHtml: `
        <button type="button" class="ent-btn ent-btn-outline" id="admExportStudentsBtn">Export CSV</button>
        <button type="button" class="ent-btn ent-btn-primary" id="admAddStudentBtn">+ Add Student</button>
      `,
      columns: [
        { key: 'studentId', label: 'Student ID', render: (r) => `<code style="font-weight:700;">${esc(r.studentId)}</code>` },
        { key: 'fullName', label: 'Student', render: (r) => `<strong>${esc(r.fullName)}</strong><div style="font-size:.76rem;color:var(--ent-muted);">${esc(r.email)}</div>` },
        { key: 'departmentCode', label: 'Dept / Course', render: (r) => `${esc(r.departmentCode)} · ${esc(r.course)} (Sem ${r.semester})` },
        { key: 'activeLoans', label: 'Loans / Fines', render: (r) => `${r.activeLoans} active · ₹${Number(r.outstandingFines).toFixed(0)}` },
        { key: 'accountStatus', label: 'Status', render: (r) => statusBadge(r.accountStatus) },
        {
          key: 'id',
          label: 'Actions',
          sortable: false,
          render: (r) => `
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-edit-st="${esc(r.id)}">Edit</button>
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-hist-st="${esc(r.id)}">History</button>
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-pw-st="${esc(r.id)}">Reset PW</button>
              <button type="button" class="ent-btn ${r.accountStatus === 'ACTIVE' ? 'ent-btn-danger' : 'ent-btn-gold'} ent-btn-sm" data-toggle-st="${esc(r.id)}">${r.accountStatus === 'ACTIVE' ? 'Deactivate' : 'Activate'}</button>
            </div>
          `,
        },
      ],
      onRowAction(el) {
        el.querySelector('#admAddStudentBtn').onclick = () => openAddStudentModal(user, () => renderStudents(ws, user));
        el.querySelector('#admExportStudentsBtn').onclick = () => exportCsv(
          'iist_students_export.csv',
          ['Student ID', 'Full Name', 'Email', 'Department', 'Course', 'Semester', 'Status', 'Active Loans', 'Outstanding Fines'],
          students.map((s) => [s.studentId, s.fullName, s.email, s.departmentCode, s.course, s.semester, s.accountStatus, s.activeLoans, s.outstandingFines])
        );
        el.querySelectorAll('[data-edit-st]').forEach((b) => {
          b.onclick = () => openAddStudentModal(user, () => renderStudents(ws, user), students.find((x) => x.id === b.dataset.editSt));
        });
        el.querySelectorAll('[data-toggle-st]').forEach((b) => {
          b.onclick = async () => {
            const target = students.find((x) => x.id === b.dataset.toggleSt);
            const nextStatus = target.accountStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
            await api.patch(`/admin/students/${target.id}`, { accountStatus: nextStatus });
            toast(`Account ${target.studentId} set to ${nextStatus}.`);
            renderStudents(ws, user);
          };
        });
        el.querySelectorAll('[data-pw-st]').forEach((b) => {
          b.onclick = async () => {
            const r = await api.post(`/admin/students/${b.dataset.pwSt}/reset-password`);
            openModal({
              title: 'Temporary Password Issued',
              bodyHtml: `<p>Student ID: <strong>${esc(r.data.studentId)}</strong></p><p>New One-Time Password: <code style="font-weight:700;color:var(--ent-error);">${esc(r.data.temporaryPassword)}</code></p>`,
              footerHtml: '<button type="button" class="ent-btn ent-btn-primary" id="pwAck">Close</button>',
              onMount(bd) { bd.querySelector('#pwAck').onclick = closeModal; },
            });
          };
        });
        el.querySelectorAll('[data-hist-st]').forEach((b) => {
          b.onclick = async () => {
            const target = students.find((x) => x.id === b.dataset.histSt);
            const h = await api.get(`/admin/students/${target.id}/history`);
            openModal({
              title: `Borrowing History — ${target.studentId}`,
              bodyHtml: (h.data || []).length === 0
                ? '<div class="ent-empty">No borrowing history for this student yet.</div>'
                : `<div class="ent-table-wrap"><table class="ent-table"><thead><tr><th>Loan #</th><th>Book</th><th>Issue</th><th>Due</th><th>Status</th><th>Fine</th></tr></thead><tbody>${h.data.map((l) => `<tr><td><code>${esc(l.loanNumber)}</code></td><td>${esc(l.bookTitle)}</td><td>${esc(l.issueDate)}</td><td>${esc(l.dueDate)}</td><td>${statusBadge(l.status)}</td><td>₹${l.fineAssessed}</td></tr>`).join('')}</tbody></table></div>`,
              footerHtml: '<button type="button" class="ent-btn ent-btn-outline" id="histClose">Close</button>',
              onMount(bd) { bd.querySelector('#histClose').onclick = closeModal; },
            });
          };
        });
      },
    });
  }

  function openAddLibrarianModal(onDone, existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? `Edit Librarian (${existing.librarianId})` : 'Create Librarian Account',
      bodyHtml: `
        <form class="ent-form" id="admLibForm">
          <div class="ent-field"><label>Full Name *</label><input class="ent-input" id="libName" required value="${esc(existing?.fullName || '')}"></div>
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Email *</label><input type="email" class="ent-input" id="libEmail" ${isEdit ? 'readonly' : 'required'} value="${esc(existing?.email || '')}"></div>
            <div class="ent-field"><label>Phone</label><input class="ent-input" id="libPhone" value="${esc(existing?.phone || '')}"></div>
          </div>
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Designation</label><input class="ent-input" id="libDesig" value="${esc(existing?.designation || 'Assistant Librarian')}"></div>
            <div class="ent-field"><label>Assigned Wing</label><input class="ent-input" id="libWing" value="${esc(existing?.assignedWing || 'Floor 01 Circulation Desk')}"></div>
          </div>
          <div class="ent-field"><label>Operational Permissions Scope</label><input class="ent-input" id="libScope" value="${esc(existing?.permissionsScope || 'CIRCULATION,CATALOG_SEARCH,RESERVATIONS,FINES_COLLECT')}"></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="ent-btn ent-btn-outline" id="libCancel">Cancel</button>
        <button type="submit" form="admLibForm" class="ent-btn ent-btn-primary" id="libSubmitBtn">${isEdit ? 'Save Librarian' : 'Create Librarian'}</button>
      `,
      onMount(bd) {
        bd.querySelector('#libCancel').onclick = closeModal;
        const submitBtn = bd.querySelector('#libSubmitBtn');
        bd.querySelector('#admLibForm').onsubmit = async (ev) => {
          ev.preventDefault();
          if (submitBtn.disabled) return;
          const payload = {
            fullName: bd.querySelector('#libName').value.trim(),
            email: bd.querySelector('#libEmail').value.trim(),
            phone: bd.querySelector('#libPhone').value.trim(),
            designation: bd.querySelector('#libDesig').value.trim(),
            assignedWing: bd.querySelector('#libWing').value.trim(),
            permissionsScope: bd.querySelector('#libScope').value.trim(),
          };
          submitBtn.disabled = true;
          try {
            if (isEdit) {
              await api.patch(`/admin/librarians/${existing.id}`, payload);
              toast('Librarian updated.');
              closeModal();
              onDone();
            } else {
              const res = await api.post('/admin/librarians', payload);
              closeModal();
              openModal({
                title: 'Librarian Account Created',
                bodyHtml: `<p>Librarian ID: <strong>${esc(res.data.librarianId)}</strong></p><p>Temporary Password: <code style="color:var(--ent-error);font-weight:700;">${esc(res.data.temporaryPassword)}</code></p>`,
                footerHtml: '<button type="button" class="ent-btn ent-btn-primary" id="libAck">Done</button>',
                onMount(ack) { ack.querySelector('#libAck').onclick = () => { closeModal(); onDone(); }; },
              });
            }
          } catch (err) {
            toast(err.message, 'error');
            submitBtn.disabled = false;
          }
        };
      },
    });
  }

  async function renderLibrarians(ws, user) {
    const res = await api.get('/admin/librarians');
    const libs = res.data || [];
    const [title, kicker, subtitle] = TITLES.librarians;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${libs.length} Staff Members`)}
      <section class="ent-panel"><div id="admLibTable"></div></section>
    `;
    mountDataTable(document.getElementById('admLibTable'), {
      rows: libs,
      searchPlaceholder: 'Search Librarian ID, name, wing…',
      toolbarRightHtml: `<button type="button" class="ent-btn ent-btn-primary" id="admAddLibBtn">+ Add Librarian</button>`,
      columns: [
        { key: 'librarianId', label: 'Librarian ID', render: (r) => `<code>${esc(r.librarianId)}</code>` },
        { key: 'fullName', label: 'Staff Member', render: (r) => `<strong>${esc(r.fullName)}</strong><div style="font-size:.76rem;color:var(--ent-muted);">${esc(r.email)}</div>` },
        { key: 'designation', label: 'Role & Wing', render: (r) => `${esc(r.designation)}<div style="font-size:.75rem;color:var(--ent-muted);">${esc(r.assignedWing)}</div>` },
        { key: 'issuesProcessed', label: 'Activity', render: (r) => `${r.issuesProcessed} issues · ${r.returnsProcessed} returns` },
        { key: 'accountStatus', label: 'Status', render: (r) => statusBadge(r.accountStatus) },
        {
          key: 'id',
          label: 'Actions',
          sortable: false,
          render: (r) => `
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-view-lib="${esc(r.id)}">View</button>
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-edit-lib="${esc(r.id)}">Edit</button>
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-pw-lib="${esc(r.id)}">Reset PW</button>
              <button type="button" class="ent-btn ${r.accountStatus === 'ACTIVE' ? 'ent-btn-danger' : 'ent-btn-gold'} ent-btn-sm" data-tog-lib="${esc(r.id)}">${r.accountStatus === 'ACTIVE' ? 'Deactivate' : 'Activate'}</button>
            </div>
          `,
        },
      ],
      onRowAction(el) {
        el.querySelector('#admAddLibBtn').onclick = () => openAddLibrarianModal(() => renderLibrarians(ws, user));
        el.querySelectorAll('[data-view-lib]').forEach((b) => {
          b.onclick = () => {
            const lb = libs.find((x) => x.id === b.dataset.viewLib);
            if (!lb) return;
            openModal({
              title: `${lb.fullName} (${lb.librarianId})`,
              bodyHtml: `
                <dl style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0;font-size:.86rem;">
                  <div><dt style="color:var(--ent-muted);">Librarian ID</dt><dd style="margin:2px 0;"><code>${esc(lb.librarianId)}</code></dd></div>
                  <div><dt style="color:var(--ent-muted);">Email</dt><dd style="margin:2px 0;">${esc(lb.email)}</dd></div>
                  <div><dt style="color:var(--ent-muted);">Designation</dt><dd style="margin:2px 0;">${esc(lb.designation)}</dd></div>
                  <div><dt style="color:var(--ent-muted);">Assigned Wing</dt><dd style="margin:2px 0;">${esc(lb.assignedWing)}</dd></div>
                  <div><dt style="color:var(--ent-muted);">Circulation Stats</dt><dd style="margin:2px 0;">${lb.issuesProcessed} issues · ${lb.returnsProcessed} returns</dd></div>
                  <div><dt style="color:var(--ent-muted);">Status</dt><dd style="margin:2px 0;">${statusBadge(lb.accountStatus)}</dd></div>
                  <div style="grid-column:1/-1;"><dt style="color:var(--ent-muted);">Permissions Scope</dt><dd style="margin:2px 0;"><code>${esc(lb.permissionsScope)}</code></dd></div>
                </dl>
              `,
              footerHtml: '<button type="button" class="ent-btn ent-btn-outline" id="vlClose">Close</button>',
              onMount(bd) { bd.querySelector('#vlClose').onclick = closeModal; },
            });
          };
        });
        el.querySelectorAll('[data-edit-lib]').forEach((b) => {
          b.onclick = () => openAddLibrarianModal(() => renderLibrarians(ws, user), libs.find((x) => x.id === b.dataset.editLib));
        });
        el.querySelectorAll('[data-tog-lib]').forEach((b) => {
          b.onclick = async () => {
            const t = libs.find((x) => x.id === b.dataset.togLib);
            const next = t.accountStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
            await api.patch(`/admin/librarians/${t.id}`, { accountStatus: next });
            toast(`Librarian ${t.librarianId} set to ${next}.`);
            renderLibrarians(ws, user);
          };
        });
        el.querySelectorAll('[data-pw-lib]').forEach((b) => {
          b.onclick = async () => {
            const r = await api.post(`/admin/librarians/${b.dataset.pwLib}/reset-password`);
            openModal({
              title: 'Librarian Temporary Password',
              bodyHtml: `<p>ID: <strong>${esc(r.data.librarianId)}</strong></p><p>Temporary Password: <code style="color:var(--ent-error);font-weight:700;">${esc(r.data.temporaryPassword)}</code></p>`,
              footerHtml: '<button type="button" class="ent-btn ent-btn-primary" id="lpwAck">Close</button>',
              onMount(bd) { bd.querySelector('#lpwAck').onclick = closeModal; },
            });
          };
        });
      },
    });
  }

  async function renderCirculation(ws, user) {
    return window.entLibrarian.renderCirculationModule(ws, user, () => renderCirculation(ws, user), TITLES.circulation);
  }

  async function renderReservations(ws, user) {
    return window.entLibrarian.renderReservationsModule(ws, user, () => renderReservations(ws, user), TITLES.reservations);
  }

  async function renderFines(ws, user) {
    return window.entLibrarian.renderFinesModule(ws, user, () => renderFines(ws, user), TITLES.fines);
  }

  async function renderReports(ws) {
    const [repRes, loansRes] = await Promise.all([api.get('/admin/reports'), api.get('/librarian/loans')]);
    const r = repRes.data;
    const loans = loansRes.data || [];
    const overdue = loans.filter((l) => l.status === 'OVERDUE' || l.overdueDays > 0);
    const issued = loans.filter((l) => l.status === 'ACTIVE' || l.status === 'OVERDUE');
    const [title, kicker, subtitle] = TITLES.reports;

    const popularItems = (r.popularBooks || []).slice(0, 6).map((b) => ({
      label: b.title,
      count: Number(b.issueCount || 0),
    }));

    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, 'Institutional Reports')}

      <section class="ent-typographic-row">
        <div class="ent-metric-col">
          <span class="ent-metric-label">Fines Assessed</span>
          <div class="ent-metric-col-num">₹${Number(r.fineSummary.assessed || 0).toFixed(2)}</div>
          <span class="ent-metric-note">Total historical assessments</span>
        </div>
        <div class="ent-metric-col">
          <span class="ent-metric-label">Collected</span>
          <div class="ent-metric-col-num" data-tone="forest">₹${Number(r.fineSummary.collected || 0).toFixed(2)}</div>
          <span class="ent-metric-note">Settled at desk</span>
        </div>
        <div class="ent-metric-col">
          <span class="ent-metric-label">Waived</span>
          <div class="ent-metric-col-num">₹${Number(r.fineSummary.waived || 0).toFixed(2)}</div>
          <span class="ent-metric-note">Academic waivers</span>
        </div>
        <div class="ent-metric-col">
          <span class="ent-metric-label">Outstanding</span>
          <div class="ent-metric-col-num" data-tone="${Number(r.fineSummary.outstanding) > 0 ? 'error' : 'forest'}">₹${Number(r.fineSummary.outstanding || 0).toFixed(2)}</div>
          <span class="ent-metric-note">Uncollected ledger balance</span>
        </div>
      </section>

      <section class="ent-asym-2">
        <article class="ent-panel">
          <header class="ent-sec-head">
            <div>
              <h2>Most Circulated Volumes</h2>
              <p>Cumulative issues from the physical catalog</p>
            </div>
          </header>
          ${horizontalDisciplineBars(popularItems)}
        </article>

        <article class="ent-panel">
          <header class="ent-sec-head">
            <div>
              <h2>Export &amp; Print</h2>
              <p>Download institutional ledgers</p>
            </div>
          </header>
          <div class="ent-shortcut-list">
            <button type="button" class="ent-shortcut-btn" id="repPrintPdf">
              <div><strong>Print / Save PDF</strong><small>Editorial print layout without navigation chrome</small></div>
              <span class="ent-arrow">&rarr;</span>
            </button>
            <button type="button" class="ent-shortcut-btn" id="repExportInv">
              <div><strong>Export Inventory (Excel CSV)</strong><small>${r.inventory.length} titles with shelf &amp; availability counts</small></div>
              <span class="ent-arrow">&rarr;</span>
            </button>
            <button type="button" class="ent-shortcut-btn" id="repExportOverdue">
              <div><strong>Export Overdue (Excel CSV)</strong><small>${overdue.length} active overdue records</small></div>
              <span class="ent-arrow">&rarr;</span>
            </button>
            <button type="button" class="ent-shortcut-btn" id="repExportActive">
              <div><strong>Export Active Report Tab (CSV)</strong><small>Download currently selected operational dataset</small></div>
              <span class="ent-arrow">&rarr;</span>
            </button>
          </div>
        </article>
      </section>

      <section class="ent-panel">
        <header class="ent-sec-head">
          <div>
            <h2>Operational Datasets</h2>
            <p>Inspect and filter live institutional tables</p>
          </div>
          <div class="ent-toolbar-group">
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-rep-tab="inventory">Book Inventory (${r.inventory.length})</button>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-rep-tab="students">Student Activity (${r.studentActivity.length})</button>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-rep-tab="issued">Issued Books (${issued.length})</button>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-rep-tab="overdue">Overdue Books (${overdue.length})</button>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-rep-tab="monthly">Monthly Circulation (${r.monthlyCirculation.length})</button>
          </div>
        </header>
        <div id="repTableMount"></div>
      </section>
    `;

    let currentTab = 'inventory';
    document.getElementById('repPrintPdf').onclick = () => window.print();
    document.getElementById('repExportInv').onclick = () => exportCsv(
      'librarypro_inventory_report.csv',
      ['Title', 'ISBN', 'Category', 'Shelf', 'Total Copies', 'Available Copies'],
      r.inventory.map((x) => [x.title, x.isbn, x.category, x.shelf, x.totalCopies, x.availableCopies])
    );
    document.getElementById('repExportOverdue').onclick = () => exportCsv(
      'librarypro_overdue_report.csv',
      ['Loan #', 'Student ID', 'Student', 'Book', 'Due Date', 'Overdue Days'],
      overdue.map((x) => [x.loanNumber, x.studentId, x.studentName, x.bookTitle, x.dueDate, x.overdueDays])
    );
    document.getElementById('repExportActive').onclick = () => {
      if (currentTab === 'students') {
        exportCsv('librarypro_student_activity.csv', ['Student ID', 'Name', 'Department', 'Total Borrows', 'Unpaid Fines'], r.studentActivity.map((x) => [x.studentId, x.fullName, x.department, x.totalBorrows, x.unpaidFines]));
      } else if (currentTab === 'issued') {
        exportCsv('librarypro_issued_books.csv', ['Loan #', 'Student ID', 'Book', 'Issue Date', 'Due Date'], issued.map((x) => [x.loanNumber, x.studentId, x.bookTitle, x.issueDate, x.dueDate]));
      } else if (currentTab === 'overdue') {
        exportCsv('librarypro_overdue_report.csv', ['Loan #', 'Student ID', 'Student', 'Book', 'Due Date', 'Overdue Days'], overdue.map((x) => [x.loanNumber, x.studentId, x.studentName, x.bookTitle, x.dueDate, x.overdueDays]));
      } else if (currentTab === 'monthly') {
        exportCsv('librarypro_monthly_circulation.csv', ['Month', 'Books Issued', 'Books Returned'], r.monthlyCirculation.map((x) => [x.month, x.issues, x.returns]));
      } else {
        exportCsv('librarypro_inventory_report.csv', ['Title', 'ISBN', 'Category', 'Shelf', 'Total Copies', 'Available Copies'], r.inventory.map((x) => [x.title, x.isbn, x.category, x.shelf, x.totalCopies, x.availableCopies]));
      }
    };

    const mount = document.getElementById('repTableMount');
    function showTab(tab) {
      currentTab = tab;
      ws.querySelectorAll('[data-rep-tab]').forEach((b) => {
        b.className = b.dataset.repTab === tab ? 'ent-btn ent-btn-primary ent-btn-sm' : 'ent-btn ent-btn-outline ent-btn-sm';
      });
      if (tab === 'inventory') {
        mountDataTable(mount, {
          rows: r.inventory,
          columns: [
            { key: 'title', label: 'Title' }, { key: 'isbn', label: 'ISBN' }, { key: 'category', label: 'Discipline' },
            { key: 'shelf', label: 'Shelf' }, { key: 'availableCopies', label: 'Available' }, { key: 'totalCopies', label: 'Total' },
          ],
        });
      } else if (tab === 'students') {
        mountDataTable(mount, {
          rows: r.studentActivity,
          columns: [
            { key: 'studentId', label: 'Student ID' }, { key: 'fullName', label: 'Name' },
            { key: 'department', label: 'Dept' }, { key: 'totalBorrows', label: 'Total Borrows' },
            { key: 'unpaidFines', label: 'Unpaid Fines (₹)' },
          ],
        });
      } else if (tab === 'issued') {
        mountDataTable(mount, {
          rows: issued,
          columns: [
            { key: 'loanNumber', label: 'Loan #' }, { key: 'studentId', label: 'Student ID' },
            { key: 'bookTitle', label: 'Book' }, { key: 'issueDate', label: 'Issue Date' }, { key: 'dueDate', label: 'Due Date' },
          ],
        });
      } else if (tab === 'overdue') {
        mountDataTable(mount, {
          rows: overdue,
          columns: [
            { key: 'loanNumber', label: 'Loan #' }, { key: 'studentId', label: 'Student ID' },
            { key: 'studentName', label: 'Student' }, { key: 'bookTitle', label: 'Book' },
            { key: 'dueDate', label: 'Due Date' }, { key: 'overdueDays', label: 'Days Overdue' },
          ],
        });
      } else {
        mountDataTable(mount, {
          rows: r.monthlyCirculation,
          columns: [
            { key: 'month', label: 'Month' }, { key: 'issues', label: 'Books Issued' }, { key: 'returns', label: 'Books Returned' },
          ],
        });
      }
    }
    ws.querySelectorAll('[data-rep-tab]').forEach((b) => { b.onclick = () => showTab(b.dataset.repTab); });
    showTab('inventory');
  }

  async function renderNotifications(ws) {
    const res = await api.get('/notifications');
    const list = res.data || [];
    const [title, kicker, subtitle] = TITLES.notifications;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${list.length} Dispatches`)}
      <div class="ent-asym-2">
        <section class="ent-panel">
          <header class="ent-sec-head"><div><h2>Compose Announcement</h2><p>Send campus-wide or role-targeted notice</p></div></header>
          <form class="ent-form" id="admNotifForm">
            <div class="ent-field"><label>Target Audience</label>
              <select class="ent-select" id="notifTarget">
                <option value="ALL">All Active Users</option>
                <option value="STUDENT">Students Only</option>
                <option value="LIBRARIAN">Librarians Only</option>
              </select>
            </div>
            <div class="ent-field"><label>Headline *</label><input class="ent-input" id="notifTitle" required placeholder="e.g. Extended Exam Reading Hours"></div>
            <div class="ent-field"><label>Message *</label><textarea class="ent-textarea" id="notifMsg" required></textarea></div>
            <div><button type="submit" class="ent-btn ent-btn-primary">Send Notification</button></div>
          </form>
        </section>
        <section class="ent-panel">
          <header class="ent-sec-head"><div><h2>Inbox Archive (${list.length})</h2><p>Recent institutional notices</p></div></header>
          <div style="display:grid;gap:12px;max-height:440px;overflow-y:auto;">
            ${list.map((n) => `
              <div style="padding:12px 14px;border-left:2px solid ${n.isRead ? 'var(--ent-border)' : 'var(--ent-gold)'};background:var(--ent-bg-soft);">
                <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline;">
                  <strong>${esc(n.title)}</strong>
                  <div style="display:flex;gap:8px;align-items:center;">
                    <small style="font-family:var(--ent-mono);font-size:.7rem;color:var(--ent-muted);">${esc(n.createdAt)}</small>
                    ${n.isRead ? '' : `<button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-mark-read="${esc(n.id)}">Mark Read</button>`}
                  </div>
                </div>
                <p style="margin:5px 0 0;font-size:.83rem;color:var(--ent-muted);">${esc(n.message)}</p>
              </div>
            `).join('') || '<div class="ent-empty">No notifications recorded.</div>'}
          </div>
        </section>
      </div>
    `;
    ws.querySelectorAll('[data-mark-read]').forEach((b) => {
      b.onclick = async () => {
        await api.post(`/notifications/${b.dataset.markRead}/read`);
        toast('Notification marked as read.');
        renderNotifications(ws);
      };
    });
    const notifBtn = document.querySelector('#admNotifForm button[type="submit"]');
    document.getElementById('admNotifForm').onsubmit = async (e) => {
      e.preventDefault();
      if (notifBtn?.disabled) return;
      if (notifBtn) notifBtn.disabled = true;
      try {
        const r = await api.post('/admin/notifications', {
          targetRole: document.getElementById('notifTarget').value,
          title: document.getElementById('notifTitle').value.trim(),
          message: document.getElementById('notifMsg').value.trim(),
        });
        toast(`Delivered notification to ${r.data.sentCount} users.`);
        e.target.reset();
        renderNotifications(ws);
      } catch (err) {
        toast(err.message, 'error');
        if (notifBtn) notifBtn.disabled = false;
      }
    };
  }

  async function renderSettings(ws) {
    const res = await api.get('/admin/settings');
    const s = res.data;
    const [title, kicker, subtitle] = TITLES.settings;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, s.collegeCode || 'IIST')}
      <section class="ent-panel" style="max-width:780px;">
        <header class="ent-sec-head"><div><h2>Institutional Borrowing Policy</h2><p>Changes apply immediately across circulation desks and scholar accounts</p></div></header>
        <form class="ent-form" id="admSettingsForm">
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Institution Name</label><input class="ent-input" id="setName" value="${esc(s.collegeName)}"></div>
            <div class="ent-field"><label>Library Code</label><input class="ent-input" id="setCode" value="${esc(s.collegeCode)}"></div>
          </div>
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Standard Loan Period (Days)</label><input type="number" class="ent-input" id="setLoanDays" min="1" value="${esc(s.loanPeriodDays)}"></div>
            <div class="ent-field"><label>Max Active Loans Per Student</label><input type="number" class="ent-input" id="setMaxLoans" min="1" value="${esc(s.maxActiveLoans)}"></div>
          </div>
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Overdue Fine Per Day (₹)</label><input type="number" step="0.5" class="ent-input" id="setFine" min="0" value="${esc(s.finePerDay)}"></div>
            <div class="ent-field"><label>Max Renewals Allowed</label><input type="number" class="ent-input" id="setMaxRen" min="0" value="${esc(s.maxRenewals)}"></div>
          </div>
          <div class="ent-form-grid-2">
            <div class="ent-field"><label>Renewal Extension (Days)</label><input type="number" class="ent-input" id="setRenDays" min="1" value="${esc(s.renewalDays)}"></div>
            <div class="ent-field"><label>Max Reservations Per Student</label><input type="number" class="ent-input" id="setMaxRes" min="1" value="${esc(s.maxReservations)}"></div>
          </div>
          <div><button type="submit" class="ent-btn ent-btn-primary">Save Settings to PostgreSQL</button></div>
        </form>
      </section>
    `;
    document.getElementById('admSettingsForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api.post('/admin/settings', {
          collegeName: document.getElementById('setName').value.trim(),
          collegeCode: document.getElementById('setCode').value.trim(),
          loanPeriodDays: Number(document.getElementById('setLoanDays').value),
          maxActiveLoans: Number(document.getElementById('setMaxLoans').value),
          finePerDay: Number(document.getElementById('setFine').value),
          maxRenewals: Number(document.getElementById('setMaxRen').value),
          renewalDays: Number(document.getElementById('setRenDays').value),
          maxReservations: Number(document.getElementById('setMaxRes').value),
        });
        toast('Library policy persisted to PostgreSQL.');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }

  async function renderAudit(ws) {
    const res = await api.get('/admin/audit-logs');
    const rows = res.data || [];
    const [title, kicker, subtitle] = TITLES.audit;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${rows.length} Audit Entries`)}
      <section class="ent-panel"><div id="admAuditTable"></div></section>
    `;
    mountDataTable(document.getElementById('admAuditTable'), {
      rows,
      pageSize: 12,
      searchPlaceholder: 'Search action, actor, entity, details…',
      columns: [
        { key: 'createdAt', label: 'Timestamp', render: (r) => `<code style="font-size:.76rem;">${esc(r.createdAt)}</code>` },
        { key: 'actorName', label: 'Actor', render: (r) => `${esc(r.actorName)} ${statusBadge(r.actorRole)}` },
        { key: 'action', label: 'Action', render: (r) => `<strong>${esc(r.action)}</strong>` },
        { key: 'entityType', label: 'Entity', render: (r) => `${esc(r.entityType)} (${esc(r.entityId)})` },
        { key: 'details', label: 'Details' },
      ],
    });
  }

  window.entAdmin = { render };
})();
