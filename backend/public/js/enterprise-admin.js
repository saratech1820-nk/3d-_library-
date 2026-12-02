(function () {
  'use strict';

  const { esc, api, toast, openModal, closeModal, confirmDialog, statCard, statusBadge, mountDataTable, svgBarChart, exportCsv, mountDashboardLayout, renderProfileSection } = window.entUI;

  const NAV_ITEMS = [
    { group: 'Governance' },
    { id: 'overview', label: 'Overview' },
    { id: 'books', label: 'Book Management' },
    { id: 'students', label: 'Student Management' },
    { id: 'librarians', label: 'Librarian Management' },
    { group: 'Operations' },
    { id: 'circulation', label: 'Book Circulation' },
    { id: 'reservations', label: 'Reservations' },
    { id: 'fines', label: 'Fine Management' },
    { group: 'Insights & Admin' },
    { id: 'reports', label: 'Reports & Analytics' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'settings', label: 'System Settings' },
    { id: 'audit', label: 'Audit Logs' },
    { id: 'profile', label: 'My Profile' },
    { id: 'logout', label: 'Logout' },
  ];

  const TITLES = {
    overview: ['Administrator Overview', 'Real-time institutional snapshot across catalog, members, circulation, and fines'],
    books: ['Book Management', 'Add, edit, upload covers, manage physical copy quantities, and archive titles'],
    students: ['Student Management', 'Create student accounts with atomic server-side IDs (IIST26AI0001), manage status, and export'],
    librarians: ['Librarian Management', 'Provision librarian credentials, permissions, and review desk activity'],
    circulation: ['Book Circulation', 'Issue, return, renew, and audit physical copy loans'],
    reservations: ['Reservations Queue', 'Allocate holds or cancel pending student reservations'],
    fines: ['Fine Management', 'Review overdue fines, record desk payments, and authorize waivers'],
    reports: ['Reports & Analytics', 'Inventory, student activity, circulation, overdue, and fine reports with CSV & PDF export'],
    notifications: ['Notifications', 'Send campus-wide or role-targeted library announcements'],
    settings: ['System Settings', 'Configure IIST borrowing policies, loan limits, and fine rates'],
    audit: ['Audit Logs', 'Immutable PostgreSQL trail of authentication, student ID creation, and circulation actions'],
    profile: ['My Profile', 'Manage administrator contact information and password'],
  };

  function render(user, section = 'overview', options = {}) {
    const [title, subtitle] = TITLES[section] || TITLES.overview;
    mountDashboardLayout({
      user,
      navItems: NAV_ITEMS,
      activeNav: section,
      pageTitle: title,
      pageSubtitle: subtitle,
      onNavigate: (next) => render(user, next, options),
      onSearch: (q) => render(user, 'books', { ...options, query: q }),
      onLogout: options.onLogout,
      renderContent: (ws) => loadSection(ws, user, section, options),
    });
  }

  async function loadSection(ws, user, section, options = {}) {
    ws.innerHTML = '<div class="ent-empty">Loading data from PostgreSQL…</div>';
    try {
      if (section === 'overview') return await renderOverview(ws, user);
      if (section === 'books') return await renderBooks(ws, user, options);
      if (section === 'students') return await renderStudents(ws, user);
      if (section === 'librarians') return await renderLibrarians(ws, user);
      if (section === 'circulation') return await renderCirculation(ws, user);
      if (section === 'reservations') return await renderReservations(ws, user);
      if (section === 'fines') return await renderFines(ws, user);
      if (section === 'reports') return await renderReports(ws, user);
      if (section === 'notifications') return await renderNotifications(ws, user);
      if (section === 'settings') return await renderSettings(ws, user);
      if (section === 'audit') return await renderAudit(ws);
      if (section === 'profile') return await renderProfileSection(ws, user, options.onRefreshUser);
    } catch (err) {
      ws.innerHTML = `<div class="ent-alert ent-alert-error">${esc(err.message)}</div>`;
    }
  }

  async function renderOverview(ws, user) {
    const { data } = await api.get('/admin/overview');
    const k = data.kpis;
    ws.innerHTML = `
      <section class="ent-kpi-grid">
        ${statCard('Total Books', k.totalBooks, 'Active catalog titles')}
        ${statCard('Total Students', k.totalStudents, 'Registered borrowers')}
        ${statCard('Total Librarians', k.totalLibrarians, 'Staff accounts')}
        ${statCard('Books Issued', k.booksIssued, 'Active + overdue loans')}
        ${statCard('Books Available', k.booksAvailable, 'Ready on Floor 01 shelves', 'var(--ent-success)')}
        ${statCard('Pending Reservations', k.pendingReservations, 'Queued or Hold Ready')}
        ${statCard('Overdue Books', k.overdueBooks, 'Require immediate follow-up', k.overdueBooks > 0 ? 'var(--ent-danger)' : '')}
        ${statCard('Outstanding Fines', '₹' + Number(k.totalOutstandingFines).toFixed(2), 'Uncollected balance', k.totalOutstandingFines > 0 ? 'var(--ent-warning)' : '')}
      </section>

      <div class="ent-grid-2">
        <section class="ent-card">
          <header class="ent-card-head">
            <h3>Catalog Distribution by Subject</h3>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="admGoReports">Full Reports</button>
          </header>
          <div class="ent-card-body">
            ${svgBarChart((data.categoryDistribution || []).map((c) => ({ label: c.category, value: c.count })), { color: '#213a2f' })}
          </div>
        </section>

        <section class="ent-card">
          <header class="ent-card-head">
            <h3>Quick Administrative Actions</h3>
          </header>
          <div class="ent-card-body" style="display:grid;gap:10px;">
            <div style="display:flex;flex-wrap:wrap;gap:10px;">
              <button type="button" class="ent-btn ent-btn-primary" id="admQuickAddStudent">+ Create Student ID</button>
              <button type="button" class="ent-btn ent-btn-gold" id="admQuickAddBook">+ Add New Book</button>
              <button type="button" class="ent-btn ent-btn-outline" id="admQuickAddLib">+ Add Librarian</button>
              <button type="button" class="ent-btn ent-btn-outline" id="admQuickSettings">Policy Settings</button>
            </div>
            <p style="margin:6px 0 0;color:var(--ent-muted);font-size:.83rem;">Every action writes directly to PostgreSQL with role validation and audit logging.</p>
          </div>
        </section>
      </div>

      <section class="ent-card">
        <header class="ent-card-head">
          <h3>Recent System Audit Activity</h3>
          <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="admAllAudit">View All Logs</button>
        </header>
        <div class="ent-card-body">
          <div class="ent-table-wrap">
            <table class="ent-table">
              <thead><tr><th>Timestamp</th><th>Role</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
              <tbody>
                ${(data.recentActivity || []).map((a) => `
                  <tr>
                    <td style="font-family:var(--ent-mono);font-size:.76rem;">${esc(a.createdAt)}</td>
                    <td>${statusBadge(a.actorRole)}</td>
                    <td><strong>${esc(a.action)}</strong></td>
                    <td>${esc(a.entityType)} ${esc(a.entityId)}</td>
                    <td>${esc(a.details)}</td>
                  </tr>
                `).join('') || '<tr><td colspan="5" class="ent-empty">No recent activity.</td></tr>'}
              </tbody>
            </table>
          </div>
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
                ${['CS', 'AI', 'DM', 'SE'].map((c) => `<option value="${c}" ${existing?.categoryCode === c ? 'selected' : ''}>${c}</option>`).join('')}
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
        <button type="submit" form="admBookForm" class="ent-btn ent-btn-primary">${isEdit ? 'Save Changes' : 'Create Book'}</button>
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
        bd.querySelector('#admBookForm').onsubmit = async (ev) => {
          ev.preventDefault();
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
          try {
            if (isEdit) await api.patch(`/admin/books/${existing.id}`, payload);
            else await api.post('/admin/books', payload);
            toast(isEdit ? 'Book updated in PostgreSQL.' : 'New book added to PostgreSQL.');
            closeModal();
            onDone();
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      },
    });
  }

  async function renderBooks(ws, user, options = {}) {
    const res = await api.get(`/books?includeArchived=true&q=${encodeURIComponent(options.query || '')}`);
    const books = res.data || [];
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="admBooksTable"></div></section>`;
    mountDataTable(document.getElementById('admBooksTable'), {
      rows: books,
      searchPlaceholder: 'Search by title, author, ISBN, shelf…',
      filters: [
        { key: 'categoryCode', label: 'Category', options: [{ value: 'CS', label: 'Computer Science (CS)' }, { value: 'AI', label: 'AI & ML (AI)' }, { value: 'DM', label: 'Data & Math (DM)' }, { value: 'SE', label: 'Software Eng (SE)' }] },
      ],
      toolbarRightHtml: `<button type="button" class="ent-btn ent-btn-primary" id="admAddBookBtn">+ Add Book</button>`,
      columns: [
        { key: 'title', label: 'Title & Author', render: (r) => `<strong>${esc(r.title)}</strong><div style="font-size:.76rem;color:var(--ent-muted);">${esc(r.authorNames)}</div>` },
        { key: 'isbn', label: 'ISBN', render: (r) => `<code>${esc(r.isbn)}</code>` },
        { key: 'categoryCode', label: 'Category', render: (r) => statusBadge(r.categoryCode) },
        { key: 'availableCopies', label: 'Availability', render: (r) => `${r.availableCopies} / ${r.totalCopies} avail.` },
        { key: 'primaryShelf', label: 'Shelf' },
        { key: 'archived', label: 'Status', render: (r) => statusBadge(r.archived ? 'INACTIVE' : 'ACTIVE') },
        {
          key: 'id', label: 'Actions', sortable: false, render: (r) => `
            <div style="display:flex;gap:6px;">
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-edit-book="${esc(r.id)}">Edit</button>
              ${r.archived ? '' : `<button type="button" class="ent-btn ent-btn-danger ent-btn-sm" data-arch-book="${esc(r.id)}">Archive</button>`}
            </div>
          `,
        },
      ],
      onRowAction(el) {
        el.querySelector('#admAddBookBtn').onclick = () => openBookModal(null, () => renderBooks(ws, user));
        el.querySelectorAll('[data-edit-book]').forEach((b) => {
          b.onclick = () => openBookModal(books.find((x) => x.id === b.dataset.editBook), () => renderBooks(ws, user));
        });
        el.querySelectorAll('[data-arch-book]').forEach((b) => {
          b.onclick = async () => {
            const ok = await confirmDialog({ title: 'Archive Book', message: 'Archive this title from active circulation?', confirmLabel: 'Archive', danger: true });
            if (!ok) return;
            try {
              await api.del(`/admin/books/${b.dataset.archBook}`);
              toast('Book archived.');
              renderBooks(ws, user);
            } catch (err) {
              toast(err.message, 'error');
            }
          };
        });
      },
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
        <button type="submit" form="admStudentForm" class="ent-btn ent-btn-primary">${isEdit ? 'Update Student' : 'Create Student & Generate ID'}</button>
      `,
      onMount(bd) {
        bd.querySelector('#stCancel').onclick = closeModal;
        bd.querySelector('#admStudentForm').onsubmit = async (ev) => {
          ev.preventDefault();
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
                    <div><dt style="font-size:.74rem;color:var(--ent-muted);">One-Time Temporary Password</dt><dd style="margin:2px 0;font-family:var(--ent-mono);font-weight:700;color:var(--ent-danger);">${esc(d.temporaryPassword)}</dd></div>
                  </dl>
                  <p style="margin:0;font-size:.8rem;color:var(--ent-muted);">Share these credentials securely. The permanent table never stores or displays plaintext passwords.</p>
                `,
                footerHtml: '<button type="button" class="ent-btn ent-btn-primary" id="stDoneAck">Done</button>',
                onMount(ack) { ack.querySelector('#stDoneAck').onclick = () => { closeModal(); onDone(); }; },
              });
            }
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      },
    });
  }

  async function renderStudents(ws, user) {
    const res = await api.get('/admin/students');
    const students = res.data || [];
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="admStudentsTable"></div></section>`;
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
          key: 'id', label: 'Actions', sortable: false, render: (r) => `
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
              bodyHtml: `<p>Student ID: <strong>${esc(r.data.studentId)}</strong></p><p>New One-Time Password: <code style="font-weight:700;color:var(--ent-danger);">${esc(r.data.temporaryPassword)}</code></p>`,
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
        <button type="submit" form="admLibForm" class="ent-btn ent-btn-primary">${isEdit ? 'Save Librarian' : 'Create Librarian'}</button>
      `,
      onMount(bd) {
        bd.querySelector('#libCancel').onclick = closeModal;
        bd.querySelector('#admLibForm').onsubmit = async (ev) => {
          ev.preventDefault();
          const payload = {
            fullName: bd.querySelector('#libName').value.trim(),
            email: bd.querySelector('#libEmail').value.trim(),
            phone: bd.querySelector('#libPhone').value.trim(),
            designation: bd.querySelector('#libDesig').value.trim(),
            assignedWing: bd.querySelector('#libWing').value.trim(),
            permissionsScope: bd.querySelector('#libScope').value.trim(),
          };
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
                bodyHtml: `<p>Librarian ID: <strong>${esc(res.data.librarianId)}</strong></p><p>Temporary Password: <code style="color:var(--ent-danger);font-weight:700;">${esc(res.data.temporaryPassword)}</code></p>`,
                footerHtml: '<button type="button" class="ent-btn ent-btn-primary" id="libAck">Done</button>',
                onMount(ack) { ack.querySelector('#libAck').onclick = () => { closeModal(); onDone(); }; },
              });
            }
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      },
    });
  }

  async function renderLibrarians(ws, user) {
    const res = await api.get('/admin/librarians');
    const libs = res.data || [];
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="admLibTable"></div></section>`;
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
          key: 'id', label: 'Actions', sortable: false, render: (r) => `
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-edit-lib="${esc(r.id)}">Edit</button>
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-pw-lib="${esc(r.id)}">Reset PW</button>
              <button type="button" class="ent-btn ${r.accountStatus === 'ACTIVE' ? 'ent-btn-danger' : 'ent-btn-gold'} ent-btn-sm" data-tog-lib="${esc(r.id)}">${r.accountStatus === 'ACTIVE' ? 'Deactivate' : 'Activate'}</button>
            </div>
          `,
        },
      ],
      onRowAction(el) {
        el.querySelector('#admAddLibBtn').onclick = () => openAddLibrarianModal(() => renderLibrarians(ws, user));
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
              bodyHtml: `<p>ID: <strong>${esc(r.data.librarianId)}</strong></p><p>Temporary Password: <code style="color:var(--ent-danger);font-weight:700;">${esc(r.data.temporaryPassword)}</code></p>`,
              footerHtml: '<button type="button" class="ent-btn ent-btn-primary" id="lpwAck">Close</button>',
              onMount(bd) { bd.querySelector('#lpwAck').onclick = closeModal; },
            });
          };
        });
      },
    });
  }

  async function renderCirculation(ws, user) {
    // Reuse Librarian circulation engine with Admin permissions
    return window.entLibrarian.renderCirculationModule(ws, user, () => renderCirculation(ws, user));
  }

  async function renderReservations(ws, user) {
    return window.entLibrarian.renderReservationsModule(ws, user, () => renderReservations(ws, user));
  }

  async function renderFines(ws, user) {
    return window.entLibrarian.renderFinesModule(ws, user, () => renderFines(ws, user));
  }

  async function renderReports(ws) {
    const [repRes, loansRes] = await Promise.all([api.get('/admin/reports'), api.get('/librarian/loans')]);
    const r = repRes.data;
    const loans = loansRes.data || [];
    const overdue = loans.filter((l) => l.status === 'OVERDUE' || l.overdueDays > 0);
    const issued = loans.filter((l) => l.status === 'ACTIVE' || l.status === 'OVERDUE');

    ws.innerHTML = `
      <div class="ent-grid-2">
        <section class="ent-card">
          <header class="ent-card-head"><h3>Popular Books (Total Issues)</h3></header>
          <div class="ent-card-body">
            ${svgBarChart((r.popularBooks || []).slice(0, 6).map((b) => ({ label: b.title.split(' ')[0], value: b.issueCount })), { color: '#b6914f' })}
          </div>
        </section>
        <section class="ent-card">
          <header class="ent-card-head"><h3>Fine Collection Summary</h3></header>
          <div class="ent-card-body">
            <div class="ent-kpi-grid" style="grid-template-columns:repeat(2,1fr);">
              ${statCard('Assessed', '₹' + r.fineSummary.assessed)}
              ${statCard('Collected', '₹' + r.fineSummary.collected, '', 'var(--ent-success)')}
              ${statCard('Waived', '₹' + r.fineSummary.waived)}
              ${statCard('Outstanding', '₹' + r.fineSummary.outstanding, '', 'var(--ent-danger)')}
            </div>
          </div>
        </section>
      </div>

      <section class="ent-card">
        <header class="ent-card-head">
          <h3>Exportable Operational Reports</h3>
          <div class="ent-toolbar-group">
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="repPrintPdf">Print / Save PDF</button>
            <button type="button" class="ent-btn ent-btn-primary ent-btn-sm" id="repExportInv">Export Inventory CSV</button>
            <button type="button" class="ent-btn ent-btn-gold ent-btn-sm" id="repExportOverdue">Export Overdue CSV</button>
          </div>
        </header>
        <div class="ent-card-body">
          <div class="ent-toolbar-group" style="margin-bottom:12px;">
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-rep-tab="inventory">Book Inventory (${r.inventory.length})</button>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-rep-tab="students">Student Activity (${r.studentActivity.length})</button>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-rep-tab="issued">Issued Books (${issued.length})</button>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-rep-tab="overdue">Overdue Books (${overdue.length})</button>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-rep-tab="monthly">Monthly Circulation (${r.monthlyCirculation.length})</button>
          </div>
          <div id="repTableMount"></div>
        </div>
      </section>
    `;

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

    const mount = document.getElementById('repTableMount');
    function showTab(tab) {
      if (tab === 'inventory') {
        mountDataTable(mount, {
          rows: r.inventory,
          columns: [
            { key: 'title', label: 'Title' }, { key: 'isbn', label: 'ISBN' }, { key: 'category', label: 'Category' },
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
    ws.innerHTML = `
      <div class="ent-grid-2">
        <section class="ent-card">
          <header class="ent-card-head"><h3>Send Campus Notification</h3></header>
          <div class="ent-card-body">
            <form class="ent-form" id="admNotifForm">
              <div class="ent-field"><label>Target Audience</label>
                <select class="ent-select" id="notifTarget">
                  <option value="ALL">All Active Users</option>
                  <option value="STUDENT">Students Only</option>
                  <option value="LIBRARIAN">Librarians Only</option>
                </select>
              </div>
              <div class="ent-field"><label>Title *</label><input class="ent-input" id="notifTitle" required placeholder="e.g. Extended Exam Reading Hours"></div>
              <div class="ent-field"><label>Message *</label><textarea class="ent-textarea" id="notifMsg" required></textarea></div>
              <div><button type="submit" class="ent-btn ent-btn-primary">Send Notification</button></div>
            </form>
          </div>
        </section>
        <section class="ent-card">
          <header class="ent-card-head"><h3>Your Inbox (${list.length})</h3></header>
          <div class="ent-card-body" style="display:grid;gap:10px;max-height:420px;overflow-y:auto;">
            ${list.map((n) => `<div style="padding:10px;border:1px solid var(--ent-border);border-radius:6px;"><strong>${esc(n.title)}</strong> <small style="color:var(--ent-muted);">· ${esc(n.createdAt)}</small><p style="margin:4px 0 0;font-size:.83rem;color:var(--ent-muted);">${esc(n.message)}</p></div>`).join('') || '<div class="ent-empty">No notifications.</div>'}
          </div>
        </section>
      </div>
    `;
    document.getElementById('admNotifForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const r = await api.post('/admin/notifications', {
          targetRole: document.getElementById('notifTarget').value,
          title: document.getElementById('notifTitle').value.trim(),
          message: document.getElementById('notifMsg').value.trim(),
        });
        toast(`Delivered notification to ${r.data.sentCount} users.`);
        e.target.reset();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }

  async function renderSettings(ws) {
    const res = await api.get('/admin/settings');
    const s = res.data;
    ws.innerHTML = `
      <section class="ent-card" style="max-width:720px;">
        <header class="ent-card-head"><h3>Institutional Policy &amp; System Settings</h3></header>
        <div class="ent-card-body">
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
        </div>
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
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="admAuditTable"></div></section>`;
    mountDataTable(document.getElementById('admAuditTable'), {
      rows: res.data || [],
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
