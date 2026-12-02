(function () {
  'use strict';

  const { esc, api, toast, openModal, closeModal, statCard, statusBadge, mountDataTable, mountDashboardLayout, renderProfileSection } = window.entUI;

  const NAV_ITEMS = [
    { group: 'Circulation Desk' },
    { id: 'overview', label: 'Overview' },
    { id: 'catalog', label: 'Search Catalogue' },
    { id: 'issue', label: 'Issue Books' },
    { id: 'return', label: 'Return Books' },
    { group: 'Member & Hold Desk' },
    { id: 'students', label: 'Student Directory' },
    { id: 'reservations', label: 'Reservations' },
    { id: 'overdue', label: 'Overdue Books' },
    { id: 'fines', label: 'Fine Collection' },
    { id: 'history', label: 'Circulation History' },
    { group: 'Account' },
    { id: 'profile', label: 'My Profile' },
    { id: 'logout', label: 'Logout' },
  ];

  const TITLES = {
    overview: ['Librarian Desk Overview', 'Daily operational circulation status, active holds, and overdue alerts'],
    catalog: ['Search Catalogue', 'Inspect physical copy barcodes, availability, and Floor 01 shelf locations'],
    issue: ['Issue Books', 'Verify student eligibility, confirm available copy, and issue with policy due date'],
    return: ['Return Books', 'Process returned copies, calculate overdue fines, and update shelf availability'],
    students: ['Student Directory', 'Verify student IDs, department status, active loans, and unpaid balances'],
    reservations: ['Reservations Queue', 'Allocate available copies to student hold requests or cancel queues'],
    overdue: ['Overdue Books', 'Monitor overdue loans and initiate immediate return or student follow-up'],
    fines: ['Fine Collection', 'Collect overdue fine payments or apply authorized desk waivers'],
    history: ['Circulation History', 'Complete searchable log of issued, returned, and renewed loans'],
    profile: ['My Profile', 'Librarian desk details and password settings'],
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
      onSearch: (q) => render(user, 'catalog', { ...options, query: q }),
      onLogout: options.onLogout,
      renderContent: (ws) => loadSection(ws, user, section, options),
    });
  }

  async function loadSection(ws, user, section, options = {}) {
    ws.innerHTML = '<div class="ent-empty">Loading desk data…</div>';
    try {
      if (section === 'overview') return await renderOverview(ws, user);
      if (section === 'catalog') return await renderCatalogue(ws, options);
      if (section === 'issue') return await renderIssueDesk(ws, user);
      if (section === 'return') return await renderReturnDesk(ws, user);
      if (section === 'students') return await renderStudentDirectory(ws);
      if (section === 'reservations') return await renderReservationsModule(ws, user, () => renderReservationsModule(ws, user));
      if (section === 'overdue') return await renderOverdue(ws, user);
      if (section === 'fines') return await renderFinesModule(ws, user, () => renderFinesModule(ws, user));
      if (section === 'history') return await renderCirculationModule(ws, user, () => renderCirculationModule(ws, user));
      if (section === 'profile') return await renderProfileSection(ws, user, options.onRefreshUser);
    } catch (err) {
      ws.innerHTML = `<div class="ent-alert ent-alert-error">${esc(err.message)}</div>`;
    }
  }

  async function renderOverview(ws, user) {
    const [ov, loansRes] = await Promise.all([api.get('/librarian/overview'), api.get('/librarian/loans')]);
    const k = ov.data.kpis;
    const recent = (loansRes.data || []).slice(0, 8);
    ws.innerHTML = `
      <section class="ent-kpi-grid">
        ${statCard('Total Books', k.totalBooks, 'Catalog titles')}
        ${statCard('Available Books', k.availableBooks, 'Physical copies ready', 'var(--ent-success)')}
        ${statCard('Currently Issued', k.issuedBooks, 'Checked-out copies')}
        ${statCard("Today's Issues", k.todaysIssues, 'Processed today')}
        ${statCard("Today's Returns", k.todaysReturns, 'Checked in today')}
        ${statCard('Overdue Books', k.overdueBooks, 'Past due date', k.overdueBooks > 0 ? 'var(--ent-danger)' : '')}
        ${statCard('Pending Reservations', k.pendingReservations, 'Awaiting desk hold')}
      </section>

      <section class="ent-card">
        <header class="ent-card-head">
          <h3>Circulation Desk Shortcuts</h3>
          <div class="ent-toolbar-group">
            <button type="button" class="ent-btn ent-btn-primary" id="libQuickIssue">Issue a Book</button>
            <button type="button" class="ent-btn ent-btn-gold" id="libQuickReturn">Return a Book</button>
            <button type="button" class="ent-btn ent-btn-outline" id="libQuickFines">Fine Collection</button>
          </div>
        </header>
        <div class="ent-card-body">
          <div class="ent-table-wrap">
            <table class="ent-table">
              <thead><tr><th>Loan #</th><th>Student</th><th>Book &amp; Barcode</th><th>Due Date</th><th>Status</th></tr></thead>
              <tbody>
                ${recent.map((l) => `
                  <tr>
                    <td><code>${esc(l.loanNumber)}</code></td>
                    <td><strong>${esc(l.studentName)}</strong> <small>(${esc(l.studentId)})</small></td>
                    <td>${esc(l.bookTitle)} <small><code>${esc(l.copyBarcode)}</code></small></td>
                    <td>${esc(l.dueDate)}</td>
                    <td>${statusBadge(l.status)}</td>
                  </tr>
                `).join('') || '<tr><td colspan="5" class="ent-empty">No recent transactions.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    `;

    document.getElementById('libQuickIssue').onclick = () => render(user, 'issue');
    document.getElementById('libQuickReturn').onclick = () => render(user, 'return');
    document.getElementById('libQuickFines').onclick = () => render(user, 'fines');
  }

  async function renderCatalogue(ws, options = {}) {
    const res = await api.get(`/books?q=${encodeURIComponent(options.query || '')}`);
    const books = res.data || [];
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="libCatTable"></div></section>`;
    mountDataTable(document.getElementById('libCatTable'), {
      rows: books,
      searchPlaceholder: 'Search title, author, ISBN, barcode…',
      filters: [
        { key: 'categoryCode', label: 'Category', options: ['CS', 'AI', 'DM', 'SE'].map((c) => ({ value: c, label: c })) },
      ],
      columns: [
        { key: 'title', label: 'Title & Author', render: (r) => `<strong>${esc(r.title)}</strong><div style="font-size:.76rem;color:var(--ent-muted);">${esc(r.authorNames)}</div>` },
        { key: 'isbn', label: 'ISBN', render: (r) => `<code>${esc(r.isbn)}</code>` },
        { key: 'categoryCode', label: 'Subject', render: (r) => statusBadge(r.categoryCode) },
        { key: 'primaryShelfPosition', label: 'Shelf Location' },
        { key: 'availableCopies', label: 'Copies', render: (r) => `<span class="ent-badge ${r.availableCopies > 0 ? 'ent-badge-success' : 'ent-badge-danger'}">${r.availableCopies} / ${r.totalCopies} Available</span>` },
        {
          key: 'id', label: 'Copy Barcodes', sortable: false, render: (r) => (r.copies || []).map((c) => `<code style="margin-right:4px;">${esc(c.barcode)} (${esc(c.status)})</code>`).join(''),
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

    let matchedStudent = null;
    let selectedBook = null;

    ws.innerHTML = `
      <div class="ent-grid-2">
        <section class="ent-card">
          <header class="ent-card-head"><h3>Step 1 — Verify Student Identity</h3></header>
          <div class="ent-card-body">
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
          </div>
        </section>

        <section class="ent-card">
          <header class="ent-card-head"><h3>Step 2 — Select Book &amp; Confirm Issue</h3></header>
          <div class="ent-card-body">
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
            <div id="issReceipt" hidden style="margin-top:12px;"></div>
          </div>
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
        // Refresh available copies after short delay or immediate state update
        const fresh = await api.get('/books');
        books.splice(0, books.length, ...(fresh.data || []));
        bkSel.dispatchEvent(new Event('change'));
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }

  async function renderReturnDesk(ws, user) {
    const [loansRes, setRes] = await Promise.all([api.get('/librarian/loans'), api.get('/admin/settings')]);
    const activeLoans = (loansRes.data || []).filter((l) => l.status === 'ACTIVE' || l.status === 'OVERDUE');
    const fineRate = setRes.data?.finePerDay ?? 5;

    ws.innerHTML = `
      <section class="ent-card">
        <header class="ent-card-head">
          <h3>Active &amp; Overdue Loans Pending Return (${activeLoans.length})</h3>
          <span style="font-size:.8rem;color:var(--ent-muted);">Configured Fine Policy: ₹${fineRate} / overdue day</span>
        </header>
        <div class="ent-card-body" id="retLoansMount"></div>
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
        { key: 'overdueDays', label: 'Overdue & Est. Fine', render: (r) => r.overdueDays > 0 ? `<strong style="color:var(--ent-danger);">${r.overdueDays}d · ₹${(r.overdueDays * fineRate).toFixed(2)}</strong>` : 'On time' },
        { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
        {
          key: 'id', label: 'Process Return', sortable: false, render: (r) => `<button type="button" class="ent-btn ent-btn-primary ent-btn-sm" data-proc-ret="${esc(r.id)}">Return Book</button>`,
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
                <button type="submit" form="retConfirmForm" class="ent-btn ent-btn-primary">Confirm Return</button>
              `,
              onMount(bd) {
                bd.querySelector('#retCancel').onclick = closeModal;
                bd.querySelector('#retDays').oninput = (ev) => {
                  const d = Math.max(0, Number(ev.target.value) || 0);
                  bd.querySelector('#retFinePreview').textContent = `Calculated Fine: ₹${(d * fineRate).toFixed(2)}`;
                };
                bd.querySelector('#retConfirmForm').onsubmit = async (ev) => {
                  ev.preventDefault();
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
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="libStudentsMount"></div></section>`;
    mountDataTable(document.getElementById('libStudentsMount'), {
      rows: res.data || [],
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

  async function renderReservationsModule(ws, user, reloadFn) {
    const res = await api.get('/librarian/reservations');
    const list = res.data || [];
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="libResvMount"></div></section>`;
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
          key: 'id', label: 'Actions', sortable: false, render: (r) => (r.status === 'QUEUED' || r.status === 'HOLD_READY') ? `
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
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="libOverdueMount"></div></section>`;
    mountDataTable(document.getElementById('libOverdueMount'), {
      rows,
      emptyMessage: 'No overdue books at this time.',
      columns: [
        { key: 'loanNumber', label: 'Loan #' },
        { key: 'studentId', label: 'Student', render: (r) => `${esc(r.studentName)} (<code>${esc(r.studentId)}</code>)` },
        { key: 'bookTitle', label: 'Book' },
        { key: 'dueDate', label: 'Due Date' },
        { key: 'overdueDays', label: 'Overdue Days', render: (r) => `<strong style="color:var(--ent-danger);">${r.overdueDays} days</strong>` },
        { key: 'id', label: 'Action', sortable: false, render: () => `<button type="button" class="ent-btn ent-btn-primary ent-btn-sm" data-go-ret>Process Return</button>` },
      ],
      onRowAction(el) {
        el.querySelectorAll('[data-go-ret]').forEach((b) => { b.onclick = () => render(user, 'return'); });
      },
    });
  }

  async function renderFinesModule(ws, user, reloadFn) {
    const res = await api.get('/librarian/fines');
    const fines = res.data || [];
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="libFinesMount"></div></section>`;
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
          key: 'id', label: 'Actions', sortable: false, render: (r) => (r.status === 'OUTSTANDING' || r.status === 'PARTIAL') ? `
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

  async function renderCirculationModule(ws, user, reloadFn) {
    const res = await api.get('/librarian/loans');
    const loans = res.data || [];
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="libHistMount"></div></section>`;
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
          key: 'id', label: 'Actions', sortable: false, render: (r) => r.status === 'ACTIVE'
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

  window.entLibrarian = {
    render,
    renderCirculationModule,
    renderReservationsModule,
    renderFinesModule,
  };
})();
