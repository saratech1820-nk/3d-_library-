(function () {
  'use strict';

  const {
    esc,
    api,
    toast,
    openModal,
    closeModal,
    statusBadge,
    editorialHeader,
    mountDataTable,
    mountDashboardLayout,
    renderProfileSection,
  } = window.entUI;

  const NAV_ITEMS = [
    { group: 'Overview' },
    { id: 'overview', label: 'Dashboard' },
    { group: 'Collection' },
    { id: 'catalog', label: 'Book Catalogue' },
    { group: 'Circulation' },
    { id: 'issue', label: 'Issue Books' },
    { id: 'return', label: 'Return Books' },
    { id: 'history', label: 'Circulation History' },
    { group: 'Members' },
    { id: 'students', label: 'Student Directory' },
    { group: 'Operations' },
    { id: 'reservations', label: 'Reservations' },
    { id: 'overdue', label: 'Overdue Books' },
    { id: 'fines', label: 'Fine Collection' },
    { group: 'Account' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'profile', label: 'My Profile' },
  ];

  const TITLES = {
    overview: ['Library Operations', 'Circulation Desk', 'Daily circulation desk activity, active loans, return triage, and hold allocations.'],
    catalog: ['Book Catalogue', 'Collection', 'Inspect physical copy barcodes, availability ratios, and Floor 01 shelf positions.'],
    issue: ['Issue Books', 'Circulation', 'Verify scholar eligibility, assign an available copy barcode, and establish policy due date.'],
    return: ['Return Books', 'Circulation', 'Process returned copies, calculate overdue assessments, and restore shelf availability.'],
    history: ['Circulation History', 'Circulation', 'Searchable institutional ledger of issued, renewed, overdue, and returned loans.'],
    students: ['Student Directory', 'Members', 'Verify enrolled scholar IDs, department standing, active loans, and unpaid balances.'],
    reservations: ['Reservations Queue', 'Operations', 'Allocate available volumes to student holds or release expired queue requests.'],
    overdue: ['Overdue Books', 'Operations', 'Monitor overdue loans requiring scholar follow-up or desk return processing.'],
    fines: ['Fine Collection', 'Operations', 'Record overdue fine settlements or authorize academic desk waivers.'],
    notifications: ['Desk Notifications', 'Account', 'Operational dispatches, reservation alerts, and institutional announcements.'],
    profile: ['Librarian Profile', 'Account', 'Assigned circulation wing details and credential management.'],
  };

  function render(user, section = 'overview', options = {}) {
    const [title, group] = TITLES[section] || TITLES.overview;
    mountDashboardLayout({
      user,
      navItems: NAV_ITEMS,
      activeNav: section,
      pageTitle: title,
      pageSubtitle: group,
      onNavigate: (next) => render(user, next, options),
      onSearch: (q) => render(user, 'catalog', { ...options, query: q }),
      onLogout: options.onLogout,
      renderContent: (ws) => loadSection(ws, user, section, options),
    });
  }

  async function loadSection(ws, user, section, options = {}) {
    ws.innerHTML = '<div class="ent-empty">Loading circulation desk ledger…</div>';
    try {
      if (section === 'overview') return await renderOverview(ws, user);
      if (section === 'catalog') return await renderCatalogue(ws, options);
      if (section === 'issue') return await renderIssueDesk(ws, user);
      if (section === 'return') return await renderReturnDesk(ws, user);
      if (section === 'students') return await renderStudentDirectory(ws);
      if (section === 'reservations') return await renderReservationsModule(ws, user, () => renderReservationsModule(ws, user, null, TITLES.reservations), TITLES.reservations);
      if (section === 'overdue') return await renderOverdue(ws, user);
      if (section === 'fines') return await renderFinesModule(ws, user, () => renderFinesModule(ws, user, null, TITLES.fines), TITLES.fines);
      if (section === 'history') return await renderCirculationModule(ws, user, () => renderCirculationModule(ws, user, null, TITLES.history), TITLES.history);
      if (section === 'notifications') return await renderNotifications(ws);
      if (section === 'profile') return await renderProfileSection(ws, user, options.onRefreshUser);
    } catch (err) {
      ws.innerHTML = `<div class="ent-alert ent-alert-error">${esc(err.message)}</div>`;
    }
  }

  async function renderOverview(ws, user) {
    const [ov, loansRes, resvRes] = await Promise.all([
      api.get('/librarian/overview'),
      api.get('/librarian/loans'),
      api.get('/librarian/reservations'),
    ]);
    const k = ov.data.kpis || {};
    const loans = loansRes.data || [];
    const recent = loans.slice(0, 8);
    const overdueList = loans.filter((l) => l.status === 'OVERDUE' || Number(l.overdueDays) > 0).slice(0, 5);
    const pendingHolds = (resvRes.data || []).filter((r) => r.status === 'QUEUED' || r.status === 'HOLD_READY').slice(0, 5);
    const [, kicker, subtitle] = TITLES.overview;

    ws.innerHTML = `
      ${editorialHeader(kicker, 'Library Operations', subtitle, `${k.availableBooks ?? 0} Copies Available`)}

      <section class="ent-typographic-row">
        <div class="ent-metric-col">
          <span class="ent-metric-label">Issued Today</span>
          <div class="ent-metric-col-num" data-tone="forest">${esc(k.todaysIssues ?? 0)}</div>
          <span class="ent-metric-note">Volumes checked out today</span>
        </div>
        <div class="ent-metric-col">
          <span class="ent-metric-label">Returned Today</span>
          <div class="ent-metric-col-num">${esc(k.todaysReturns ?? 0)}</div>
          <span class="ent-metric-note">Processed back to shelves</span>
        </div>
        <div class="ent-metric-col">
          <span class="ent-metric-label">Currently Borrowed</span>
          <div class="ent-metric-col-num">${esc(k.issuedBooks ?? 0)}</div>
          <span class="ent-metric-note">Out of ${esc(k.totalBooks ?? 0)} catalog titles</span>
        </div>
        <div class="ent-metric-col">
          <span class="ent-metric-label">Overdue Books</span>
          <div class="ent-metric-col-num" data-tone="${Number(k.overdueBooks) > 0 ? 'error' : 'forest'}">${esc(k.overdueBooks ?? 0)}</div>
          <span class="ent-metric-note">${esc(k.pendingReservations ?? 0)} pending holds in queue</span>
        </div>
      </section>

      <section class="ent-split-workspace">
        <article class="ent-panel">
          <header class="ent-sec-head">
            <div>
              <h2>Circulation Activity</h2>
              <p>Latest physical loan issues and desk returns</p>
            </div>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="libGoHistory">Full Ledger</button>
          </header>
          <div class="ent-table-wrap">
            <table class="ent-table">
              <thead>
                <tr>
                  <th>Loan #</th>
                  <th>Borrower</th>
                  <th>Book &amp; Barcode</th>
                  <th>Due Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${recent.map((l) => `
                  <tr>
                    <td><code>${esc(l.loanNumber)}</code></td>
                    <td><strong>${esc(l.studentName)}</strong><div style="font-size:.75rem;color:var(--ent-muted);"><code>${esc(l.studentId)}</code></div></td>
                    <td>${esc(l.bookTitle)}<div style="font-size:.75rem;color:var(--ent-muted);"><code>${esc(l.copyBarcode)}</code></div></td>
                    <td style="font-family:var(--ent-mono);font-size:.77rem;">${esc(l.dueDate)}</td>
                    <td>${statusBadge(l.status)}</td>
                  </tr>
                `).join('') || '<tr><td colspan="5" class="ent-empty">No recent circulation transactions recorded.</td></tr>'}
              </tbody>
            </table>
          </div>
        </article>

        <aside class="ent-panel">
          <header class="ent-sec-head">
            <div>
              <h2>Quick Operations</h2>
              <p>Floor 01 desk workflows</p>
            </div>
          </header>
          <div class="ent-shortcut-list">
            <button type="button" class="ent-shortcut-btn" id="libQuickIssue">
              <div>
                <strong>Issue a Book</strong>
                <small>Verify scholar ID &amp; scan copy barcode</small>
              </div>
              <span class="ent-arrow">&rarr;</span>
            </button>
            <button type="button" class="ent-shortcut-btn" id="libQuickReturn">
              <div>
                <strong>Return a Book</strong>
                <small>Inspect condition &amp; assess overdue tariff</small>
              </div>
              <span class="ent-arrow">&rarr;</span>
            </button>
            <button type="button" class="ent-shortcut-btn" id="libQuickCatalog">
              <div>
                <strong>Search Catalogue</strong>
                <small>Inspect copies, shelves, and live holdings</small>
              </div>
              <span class="ent-arrow">&rarr;</span>
            </button>
            <button type="button" class="ent-shortcut-btn" id="libQuickFines">
              <div>
                <strong>Fine Collection</strong>
                <small>Settle desk payments or record waivers</small>
              </div>
              <span class="ent-arrow">&rarr;</span>
            </button>
          </div>
        </aside>
      </section>

      <section class="ent-grid-2">
        <article class="ent-panel">
          <header class="ent-sec-head">
            <div>
              <h2>Attention Required · Overdue</h2>
              <p>${overdueList.length ? 'Loans past institutional return date' : 'All loans are within borrowing term'}</p>
            </div>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="libGoOverdue">Open Overdue</button>
          </header>
          ${overdueList.length === 0 ? '<div class="ent-empty">No overdue volumes awaiting follow-up.</div>' : `
            <div class="ent-table-wrap">
              <table class="ent-table">
                <thead><tr><th>Loan #</th><th>Scholar</th><th>Volume</th><th>Overdue</th></tr></thead>
                <tbody>
                  ${overdueList.map((o) => `
                    <tr>
                      <td><code>${esc(o.loanNumber)}</code></td>
                      <td>${esc(o.studentName)} <small>(<code>${esc(o.studentId)}</code>)</small></td>
                      <td>${esc(o.bookTitle)}</td>
                      <td><strong style="color:var(--ent-error);">${esc(o.overdueDays)}d</strong></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </article>

        <article class="ent-panel">
          <header class="ent-sec-head">
            <div>
              <h2>Pending Reservations</h2>
              <p>${pendingHolds.length} active holds awaiting shelf allocation or pickup</p>
            </div>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="libGoResv">Manage Queue</button>
          </header>
          ${pendingHolds.length === 0 ? '<div class="ent-empty">Reservation queue is clear.</div>' : `
            <div class="ent-table-wrap">
              <table class="ent-table">
                <thead><tr><th>Volume</th><th>Scholar</th><th>Queued</th><th>Status</th></tr></thead>
                <tbody>
                  ${pendingHolds.map((r) => `
                    <tr>
                      <td><strong>${esc(r.bookTitle)}</strong></td>
                      <td>${esc(r.studentName)} <small>(<code>${esc(r.studentId)}</code>)</small></td>
                      <td style="font-family:var(--ent-mono);font-size:.76rem;">${esc(r.queueDate)}</td>
                      <td>${statusBadge(r.status)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </article>
      </section>

      <section class="ent-panel">
        <header class="ent-sec-head">
          <div>
            <h2>Recently Handled Books</h2>
            <p>Issued and returned volumes across active circulation</p>
          </div>
          <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="libGoReturnAll">Process Returns</button>
        </header>
        <div class="ent-table-wrap">
          <table class="ent-table">
            <thead>
              <tr>
                <th>Loan #</th>
                <th>Volume &amp; Copy Barcode</th>
                <th>Scholar</th>
                <th>Issued</th>
                <th>Returned</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${recent.slice(0, 6).map((l) => `
                <tr>
                  <td><code>${esc(l.loanNumber)}</code></td>
                  <td><strong>${esc(l.bookTitle)}</strong> · <code>${esc(l.copyBarcode)}</code></td>
                  <td>${esc(l.studentName)} (<code>${esc(l.studentId)}</code>)</td>
                  <td style="font-family:var(--ent-mono);font-size:.76rem;">${esc(l.issueDate)}</td>
                  <td style="font-family:var(--ent-mono);font-size:.76rem;">${esc(l.returnDate || 'In circulation')}</td>
                  <td>${statusBadge(l.status)}</td>
                </tr>
              `).join('') || '<tr><td colspan="6" class="ent-empty">No handled books yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;

    document.getElementById('libQuickIssue').onclick = () => render(user, 'issue');
    document.getElementById('libQuickReturn').onclick = () => render(user, 'return');
    document.getElementById('libQuickCatalog').onclick = () => render(user, 'catalog');
    document.getElementById('libQuickFines').onclick = () => render(user, 'fines');
    document.getElementById('libGoHistory').onclick = () => render(user, 'history');
    document.getElementById('libGoOverdue').onclick = () => render(user, 'overdue');
    document.getElementById('libGoResv').onclick = () => render(user, 'reservations');
    document.getElementById('libGoReturnAll').onclick = () => render(user, 'return');
  }

  async function renderCatalogue(ws, options = {}) {
    const res = await api.get(`/books?q=${encodeURIComponent(options.query || '')}`);
    const books = res.data || [];
    const [title, kicker, subtitle] = TITLES.catalog;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${books.length} Active Titles`)}
      <section class="ent-panel"><div id="libCatTable"></div></section>
    `;
    mountDataTable(document.getElementById('libCatTable'), {
      rows: books,
      searchPlaceholder: 'Search title, author, ISBN, barcode…',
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
      columns: [
        { key: 'title', label: 'Title & Author', render: (r) => `<strong>${esc(r.title)}</strong><div style="font-size:.76rem;color:var(--ent-muted);">${esc(r.authorNames)}</div>` },
        { key: 'isbn', label: 'ISBN', render: (r) => `<code>${esc(r.isbn)}</code>` },
        { key: 'categoryCode', label: 'Discipline', render: (r) => statusBadge(r.categoryCode) },
        { key: 'primaryShelfPosition', label: 'Shelf Location' },
        { key: 'availableCopies', label: 'Copies', render: (r) => `<span class="ent-badge ${r.availableCopies > 0 ? 'ent-badge-success' : 'ent-badge-danger'}">${r.availableCopies} / ${r.totalCopies} Available</span>` },
        {
          key: 'id',
          label: 'Copy Barcodes',
          sortable: false,
          render: (r) => (r.copies || []).map((c) => `<code style="margin-right:4px;">${esc(c.barcode)} (${esc(c.status)})</code>`).join(''),
        },
      ],
    });
  }

  async function renderIssueDesk(ws, user) {
    const [stRes, bkRes, setRes] = await Promise.all([
      api.get('/librarian/students'),
      api.get('/books'),
      api.get('/admin/settings'),
    ]);
    const students = stRes.data || [];
    const books = bkRes.data || [];
    const policy = setRes.data || { loanPeriodDays: 14, maxActiveLoans: 3 };
    const [title, kicker, subtitle] = TITLES.issue;

    let matchedStudent = null;
    let selectedBook = null;

    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `Term: ${policy.loanPeriodDays} Days`)}
      <div class="ent-grid-2">
        <section class="ent-panel">
          <header class="ent-sec-head">
            <div>
              <h2>Step 1 · Verify Scholar Identity</h2>
              <p>Lookup enrolled IIST Student ID or name</p>
            </div>
          </header>
          <div class="ent-form">
            <div class="ent-field">
              <label for="issStudentInput">Search Student ID or Name</label>
              <div style="display:flex;gap:8px;">
                <input class="ent-input" id="issStudentInput" placeholder="e.g. IIST26CS0001">
                <button type="button" class="ent-btn ent-btn-primary" id="issFindStudentBtn">Verify</button>
              </div>
            </div>
            <div id="issStudentCard" class="ent-alert ent-alert-info">Enter a Student ID (e.g. <code>IIST26CS0001</code>) to verify eligibility.</div>
          </div>
        </section>

        <section class="ent-panel">
          <header class="ent-sec-head">
            <div>
              <h2>Step 2 · Select Volume &amp; Confirm Issue</h2>
              <p>Assign physical copy barcode</p>
            </div>
          </header>
          <form class="ent-form" id="issConfirmForm">
            <div class="ent-field">
              <label for="issBookSelect">Select Book Title (Live Availability)</label>
              <select class="ent-select" id="issBookSelect">
                <option value="">— Choose a book —</option>
                ${books.map((b) => `<option value="${esc(b.id)}">${esc(b.title)} (${b.availableCopies}/${b.totalCopies} avail.)</option>`).join('')}
              </select>
            </div>
            <div class="ent-field">
              <label for="issCopySelect">Available Copy Barcode</label>
              <select class="ent-select" id="issCopySelect"><option value="">Select book first</option></select>
            </div>
            <div class="ent-alert ent-alert-info" id="issPolicyNote">
              Policy: ${policy.loanPeriodDays}-day loan period · Max ${policy.maxActiveLoans} active loans per student.
            </div>
            <div><button type="submit" class="ent-btn ent-btn-gold" id="issSubmitBtn">Confirm Book Issue</button></div>
          </form>
          <div id="issReceipt" hidden style="margin-top:14px;"></div>
        </section>
      </div>
    `;

    const stCard = document.getElementById('issStudentCard');
    const stInput = document.getElementById('issStudentInput');
    function verifyStudent() {
      const q = stInput.value.trim().toLowerCase();
      matchedStudent = students.find((s) => s.studentId.toLowerCase() === q || s.fullName.toLowerCase().includes(q));
      if (!matchedStudent) {
        stCard.className = 'ent-alert ent-alert-error';
        stCard.textContent = 'No student found matching that Student ID or name.';
        return;
      }
      const eligible = matchedStudent.accountStatus === 'ACTIVE' && matchedStudent.activeLoans < policy.maxActiveLoans;
      stCard.className = eligible ? 'ent-alert ent-alert-success' : 'ent-alert ent-alert-error';
      stCard.innerHTML = `
        <strong>${esc(matchedStudent.fullName)}</strong> · <code>${esc(matchedStudent.studentId)}</code><br>
        ${esc(matchedStudent.departmentName)} (${esc(matchedStudent.course)})<br>
        Status: ${statusBadge(matchedStudent.accountStatus)} · Active Loans: ${matchedStudent.activeLoans} / ${policy.maxActiveLoans} · Fines: ₹${matchedStudent.outstandingFines}
      `;
    }
    document.getElementById('issFindStudentBtn').onclick = verifyStudent;

    const bkSel = document.getElementById('issBookSelect');
    const cpSel = document.getElementById('issCopySelect');
    bkSel.onchange = () => {
      selectedBook = books.find((b) => b.id === bkSel.value) || null;
      const avail = (selectedBook?.copies || []).filter((c) => c.status === 'AVAILABLE');
      cpSel.innerHTML = avail.length
        ? avail.map((c) => `<option value="${esc(c.barcode)}">${esc(c.barcode)} (${esc(c.condition)})</option>`).join('')
        : '<option value="">No available copies — cannot issue</option>';
    };

    document.getElementById('issConfirmForm').onsubmit = async (e) => {
      e.preventDefault();
      if (!matchedStudent) verifyStudent();
      const studentId = matchedStudent ? matchedStudent.studentId : stInput.value.trim();
      const copyBarcode = cpSel.value;
      if (!studentId || !copyBarcode) {
        toast('Select a valid student and an available book copy.', 'error');
        return;
      }
      const issBtn = document.getElementById('issSubmitBtn');
      if (issBtn?.disabled) return;
      if (issBtn) { issBtn.disabled = true; issBtn.textContent = 'Issuing…'; }
      try {
        const res = await api.post('/librarian/issue', {
          studentId,
          bookId: selectedBook?.id || '',
          copyBarcode,
        });
        const d = res.data;
        toast(`Issued ${d.bookTitle} (${d.copyBarcode}) to ${d.studentId}`);
        const rec = document.getElementById('issReceipt');
        rec.hidden = false;
        rec.className = 'ent-alert ent-alert-success';
        rec.innerHTML = `
          <strong>Issue Confirmed · ${esc(d.loanNumber)}</strong><br>
          Student: ${esc(d.studentName)} (<code>${esc(d.studentId)}</code>)<br>
          Book: ${esc(d.bookTitle)} (<code>${esc(d.copyBarcode)}</code>)<br>
          Issued: ${esc(d.issueDate)} · <strong>Due Date: ${esc(d.dueDate)}</strong>
        `;
        const fresh = await api.get('/books');
        books.splice(0, books.length, ...(fresh.data || []));
        bkSel.dispatchEvent(new Event('change'));
        if (matchedStudent) matchedStudent.activeLoans += 1;
        verifyStudent();
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        if (issBtn) { issBtn.disabled = false; issBtn.textContent = 'Confirm Book Issue'; }
      }
    };
  }

  async function renderReturnDesk(ws, user) {
    const [loansRes, setRes] = await Promise.all([api.get('/librarian/loans'), api.get('/admin/settings')]);
    const activeLoans = (loansRes.data || []).filter((l) => l.status === 'ACTIVE' || l.status === 'OVERDUE');
    const fineRate = setRes.data?.finePerDay ?? 5;
    const [title, kicker, subtitle] = TITLES.return;

    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `Fine Policy: ₹${fineRate}/day`)}
      <section class="ent-panel">
        <header class="ent-sec-head">
          <div>
            <h2>Active &amp; Overdue Loans Pending Return (${activeLoans.length})</h2>
            <p>Configured Fine Policy: ₹${fineRate} / overdue day</p>
          </div>
        </header>
        <div id="retLoansMount"></div>
      </section>
    `;

    mountDataTable(document.getElementById('retLoansMount'), {
      rows: activeLoans,
      searchPlaceholder: 'Search Student ID, Loan #, or Copy Barcode…',
      emptyMessage: 'All issued books have been returned.',
      columns: [
        { key: 'loanNumber', label: 'Loan #', render: (r) => `<code>${esc(r.loanNumber)}</code>` },
        { key: 'studentId', label: 'Student', render: (r) => `<strong>${esc(r.studentName)}</strong><div><code>${esc(r.studentId)}</code></div>` },
        { key: 'bookTitle', label: 'Book & Copy', render: (r) => `${esc(r.bookTitle)}<div><code>${esc(r.copyBarcode)}</code></div>` },
        { key: 'dueDate', label: 'Due Date' },
        { key: 'overdueDays', label: 'Overdue & Est. Fine', render: (r) => r.overdueDays > 0 ? `<strong style="color:var(--ent-error);">${r.overdueDays}d · ₹${(r.overdueDays * fineRate).toFixed(2)}</strong>` : 'On time' },
        { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
        {
          key: 'id',
          label: 'Process Return',
          sortable: false,
          render: (r) => `<button type="button" class="ent-btn ent-btn-primary ent-btn-sm" data-proc-ret="${esc(r.id)}">Return Book</button>`,
        },
      ],
      onRowAction(el) {
        el.querySelectorAll('[data-proc-ret]').forEach((b) => {
          b.onclick = () => {
            const loan = activeLoans.find((x) => x.id === b.dataset.procRet);
            openModal({
              title: `Confirm Return — ${loan.loanNumber}`,
              bodyHtml: `
                <p style="margin:0;"><strong>${esc(loan.bookTitle)}</strong> (<code>${esc(loan.copyBarcode)}</code>)</p>
                <p style="margin:0;font-size:.84rem;color:var(--ent-muted);">Borrowed by ${esc(loan.studentName)} (${esc(loan.studentId)}) · Due ${esc(loan.dueDate)}</p>
                <form class="ent-form" id="retConfirmForm">
                  <div class="ent-form-grid-2">
                    <div class="ent-field"><label>Physical Condition</label>
                      <select class="ent-select" id="retCond">
                        <option value="GOOD">GOOD (Return to shelf)</option>
                        <option value="NEW">NEW (Return to shelf)</option>
                        <option value="FAIR">FAIR (Return to shelf)</option>
                        <option value="DAMAGED">DAMAGED (Send to Inspection)</option>
                      </select>
                    </div>
                    <div class="ent-field"><label>Overdue Days (Auto: ${loan.overdueDays})</label>
                      <input type="number" class="ent-input" id="retDays" min="0" value="${loan.overdueDays}">
                    </div>
                  </div>
                  <div class="ent-alert ent-alert-info" id="retFinePreview">Calculated Fine: ₹${(loan.overdueDays * fineRate).toFixed(2)}</div>
                  <div class="ent-field"><label>Desk Notes</label><input class="ent-input" id="retNotes" placeholder="Optional inspection or return notes"></div>
                </form>
              `,
              footerHtml: `
                <button type="button" class="ent-btn ent-btn-outline" id="retCancel">Cancel</button>
                <button type="submit" form="retConfirmForm" class="ent-btn ent-btn-primary" id="retSubmitBtn">Confirm Return</button>
              `,
              onMount(bd) {
                bd.querySelector('#retCancel').onclick = closeModal;
                bd.querySelector('#retDays').oninput = (ev) => {
                  const d = Math.max(0, Number(ev.target.value) || 0);
                  bd.querySelector('#retFinePreview').textContent = `Calculated Fine: ₹${(d * fineRate).toFixed(2)}`;
                };
                const retBtn = bd.querySelector('#retSubmitBtn');
                bd.querySelector('#retConfirmForm').onsubmit = async (ev) => {
                  ev.preventDefault();
                  if (retBtn?.disabled) return;
                  if (retBtn) retBtn.disabled = true;
                  try {
                    const out = await api.post('/librarian/return', {
                      issueId: loan.id,
                      condition: bd.querySelector('#retCond').value,
                      overdueDays: Number(bd.querySelector('#retDays').value) || 0,
                      notes: bd.querySelector('#retNotes').value.trim(),
                    });
                    toast(`Returned ${out.data.loanNumber}. Copy status: ${out.data.copyStatus}`);
                    closeModal();
                    renderReturnDesk(ws, user);
                  } catch (err) {
                    toast(err.message, 'error');
                    if (retBtn) retBtn.disabled = false;
                  }
                };
              },
            });
          };
        });
      },
    });
  }

  async function renderStudentDirectory(ws) {
    const res = await api.get('/librarian/students');
    const rows = res.data || [];
    const [title, kicker, subtitle] = TITLES.students;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${rows.length} Active & Registered`)}
      <section class="ent-panel"><div id="libStudentsMount"></div></section>
    `;
    mountDataTable(document.getElementById('libStudentsMount'), {
      rows,
      searchPlaceholder: 'Search Student ID, name, department…',
      columns: [
        { key: 'studentId', label: 'Student ID', render: (r) => `<code>${esc(r.studentId)}</code>` },
        { key: 'fullName', label: 'Name', render: (r) => `<strong>${esc(r.fullName)}</strong><div style="font-size:.75rem;color:var(--ent-muted);">${esc(r.email)}</div>` },
        { key: 'departmentCode', label: 'Department & Course', render: (r) => `${esc(r.departmentCode)} · ${esc(r.course)}` },
        { key: 'activeLoans', label: 'Active Loans' },
        { key: 'outstandingFines', label: 'Unpaid Fines (₹)' },
        { key: 'accountStatus', label: 'Status', render: (r) => statusBadge(r.accountStatus) },
      ],
    });
  }

  async function renderReservationsModule(ws, user, reloadFn, titleTuple = TITLES.reservations) {
    const res = await api.get('/librarian/reservations');
    const list = res.data || [];
    const [title, kicker, subtitle] = titleTuple;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${list.length} Queue Entries`)}
      <section class="ent-panel"><div id="libResvMount"></div></section>
    `;
    mountDataTable(document.getElementById('libResvMount'), {
      rows: list,
      searchPlaceholder: 'Search student or book title…',
      columns: [
        { key: 'bookTitle', label: 'Book Title' },
        { key: 'studentId', label: 'Student', render: (r) => `${esc(r.studentName)} (<code>${esc(r.studentId)}</code>)` },
        { key: 'queueDate', label: 'Queued' },
        { key: 'holdExpiresAt', label: 'Hold Expires', render: (r) => esc(r.holdExpiresAt || '—') },
        { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
        {
          key: 'id',
          label: 'Actions',
          sortable: false,
          render: (r) => (r.status === 'QUEUED' || r.status === 'HOLD_READY') ? `
            <div style="display:flex;gap:5px;">
              ${r.status === 'QUEUED' ? `<button type="button" class="ent-btn ent-btn-primary ent-btn-sm" data-alloc-res="${esc(r.id)}">Mark Hold Ready</button>` : ''}
              <button type="button" class="ent-btn ent-btn-danger ent-btn-sm" data-canc-res="${esc(r.id)}">Cancel</button>
            </div>
          ` : '—',
        },
      ],
      onRowAction(el) {
        el.querySelectorAll('[data-alloc-res]').forEach((b) => {
          b.onclick = async () => { await api.post(`/librarian/reservations/${b.dataset.allocRes}/allocate`); toast('Hold marked ready.'); reloadFn(); };
        });
        el.querySelectorAll('[data-canc-res]').forEach((b) => {
          b.onclick = async () => { await api.post(`/librarian/reservations/${b.dataset.cancRes}/cancel`); toast('Reservation cancelled.'); reloadFn(); };
        });
      },
    });
  }

  async function renderOverdue(ws, user) {
    const res = await api.get('/librarian/loans?status=OVERDUE');
    const rows = res.data || [];
    const [title, kicker, subtitle] = TITLES.overdue;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${rows.length} Overdue`)}
      <section class="ent-panel"><div id="libOverdueMount"></div></section>
    `;
    mountDataTable(document.getElementById('libOverdueMount'), {
      rows,
      emptyMessage: 'No overdue books at this time.',
      columns: [
        { key: 'loanNumber', label: 'Loan #' },
        { key: 'studentId', label: 'Student', render: (r) => `${esc(r.studentName)} (<code>${esc(r.studentId)}</code>)` },
        { key: 'bookTitle', label: 'Book' },
        { key: 'dueDate', label: 'Due Date' },
        { key: 'overdueDays', label: 'Overdue Days', render: (r) => `<strong style="color:var(--ent-error);">${r.overdueDays} days</strong>` },
        { key: 'id', label: 'Action', sortable: false, render: () => `<button type="button" class="ent-btn ent-btn-primary ent-btn-sm" data-go-ret>Process Return</button>` },
      ],
      onRowAction(el) {
        el.querySelectorAll('[data-go-ret]').forEach((b) => { b.onclick = () => render(user, 'return'); });
      },
    });
  }

  async function renderFinesModule(ws, user, reloadFn, titleTuple = TITLES.fines) {
    const res = await api.get('/librarian/fines');
    const fines = res.data || [];
    const [title, kicker, subtitle] = titleTuple;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${fines.length} Ledger Records`)}
      <section class="ent-panel"><div id="libFinesMount"></div></section>
    `;
    mountDataTable(document.getElementById('libFinesMount'), {
      rows: fines,
      searchPlaceholder: 'Search student ID, loan #, book…',
      columns: [
        { key: 'loanNumber', label: 'Loan #' },
        { key: 'studentId', label: 'Student', render: (r) => `${esc(r.studentName)} (<code>${esc(r.studentId)}</code>)` },
        { key: 'bookTitle', label: 'Book' },
        { key: 'overdueDays', label: 'Days' },
        { key: 'amount', label: 'Amount / Paid', render: (r) => `₹${r.amount.toFixed(2)} (Paid: ₹${r.paidAmount.toFixed(2)})` },
        { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
        {
          key: 'id',
          label: 'Actions',
          sortable: false,
          render: (r) => (r.status === 'OUTSTANDING' || r.status === 'PARTIAL') ? `
            <div style="display:flex;gap:5px;">
              <button type="button" class="ent-btn ent-btn-primary ent-btn-sm" data-pay-fine="${esc(r.id)}">Collect Payment</button>
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-waive-fine="${esc(r.id)}">Waive</button>
            </div>
          ` : 'Settled',
        },
      ],
      onRowAction(el) {
        el.querySelectorAll('[data-pay-fine]').forEach((b) => {
          b.onclick = async () => {
            const resPay = await api.post(`/librarian/fines/${b.dataset.payFine}/pay`, { paymentMethod: 'DESK_CASH' });
            toast(`Payment recorded (${resPay.data.referenceCode}).`);
            reloadFn();
          };
        });
        el.querySelectorAll('[data-waive-fine]').forEach((b) => {
          b.onclick = async () => {
            await api.post(`/librarian/fines/${b.dataset.waiveFine}/waive`, { reason: 'Librarian desk academic waiver' });
            toast('Fine waived.');
            reloadFn();
          };
        });
      },
    });
  }

  async function renderCirculationModule(ws, user, reloadFn, titleTuple = TITLES.history) {
    const res = await api.get('/librarian/loans');
    const loans = res.data || [];
    const [title, kicker, subtitle] = titleTuple;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${loans.length} Circulation Entries`)}
      <section class="ent-panel"><div id="libHistMount"></div></section>
    `;
    mountDataTable(document.getElementById('libHistMount'), {
      rows: loans,
      searchPlaceholder: 'Search loan #, student ID, book, barcode…',
      filters: [
        { key: 'status', label: 'Status', options: [{ value: 'ACTIVE', label: 'ACTIVE' }, { value: 'OVERDUE', label: 'OVERDUE' }, { value: 'RETURNED', label: 'RETURNED' }] },
      ],
      columns: [
        { key: 'loanNumber', label: 'Loan #', render: (r) => `<code>${esc(r.loanNumber)}</code>` },
        { key: 'studentId', label: 'Student', render: (r) => `${esc(r.studentName)}<div><code>${esc(r.studentId)}</code></div>` },
        { key: 'bookTitle', label: 'Book & Copy', render: (r) => `${esc(r.bookTitle)}<div><code>${esc(r.copyBarcode)}</code></div>` },
        { key: 'issueDate', label: 'Issued' },
        { key: 'dueDate', label: 'Due' },
        { key: 'returnDate', label: 'Returned', render: (r) => esc(r.returnDate || '—') },
        { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
        {
          key: 'id',
          label: 'Actions',
          sortable: false,
          render: (r) => r.status === 'ACTIVE'
            ? `<button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-renew-loan="${esc(r.loanNumber)}">Renew</button>`
            : '—',
        },
      ],
      onRowAction(el) {
        el.querySelectorAll('[data-renew-loan]').forEach((b) => {
          b.onclick = async () => {
            try {
              const out = await api.post('/librarian/renew', { loanNumber: b.dataset.renewLoan });
              toast(`Renewed ${out.data.loanNumber}. New due date: ${out.data.dueDate}`);
              reloadFn();
            } catch (err) {
              toast(err.message, 'error');
            }
          };
        });
      },
    });
  }

  async function renderNotifications(ws) {
    const res = await api.get('/notifications');
    const list = res.data || [];
    const [title, kicker, subtitle] = TITLES.notifications;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${list.length} Notices`)}
      <section class="ent-panel">
        <div style="display:grid;gap:12px;">
          ${list.map((n) => `
            <div style="padding:14px 16px;border-left:3px solid ${n.isRead ? 'var(--ent-border)' : 'var(--ent-gold)'};background:var(--ent-bg-soft);">
              <div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline;">
                <strong>${esc(n.title)}</strong>
                <div style="display:flex;gap:8px;align-items:center;">
                  <small style="font-family:var(--ent-mono);font-size:.72rem;color:var(--ent-muted);">${esc(n.createdAt)}</small>
                  ${n.isRead ? '' : `<button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-mark-read="${esc(n.id)}">Mark Read</button>`}
                </div>
              </div>
              <p style="margin:6px 0 0;font-size:.85rem;color:var(--ent-muted);">${esc(n.message)}</p>
            </div>
          `).join('') || '<div class="ent-empty">No operational notifications yet.</div>'}
        </div>
      </section>
    `;
    ws.querySelectorAll('[data-mark-read]').forEach((b) => {
      b.onclick = async () => {
        await api.post(`/notifications/${b.dataset.markRead}/read`);
        toast('Notification marked as read.');
        renderNotifications(ws);
      };
    });
  }

  window.entLibrarian = {
    render,
    renderCirculationModule,
    renderReservationsModule,
    renderFinesModule,
  };
})();
