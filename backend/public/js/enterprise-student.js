(function () {
  'use strict';

  const { esc, api, toast, openModal, closeModal, statCard, statusBadge, mountDataTable, mountDashboardLayout, renderProfileSection } = window.entUI;

  const NAV_ITEMS = [
    { group: 'My Library' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'explore', label: 'Explore Library' },
    { id: 'search', label: 'Search Books' },
    { group: 'Borrowing & Reading' },
    { id: 'loans', label: 'My Borrowed Books' },
    { id: 'reservations', label: 'My Reservations' },
    { id: 'reading', label: 'Reading History' },
    { id: 'bookmarks', label: 'Bookmarks' },
    { id: 'fines', label: 'My Fines' },
    { group: 'Account' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'profile', label: 'My Profile' },
    { id: 'logout', label: 'Logout' },
  ];

  const TITLES = {
    dashboard: ['Student Dashboard', 'Your borrowed books, due dates, digital reading progress, and reservations'],
    explore: ['Explore Library', 'Browse all academic titles, check shelf availability, reserve copies, or open the digital reader'],
    search: ['Search Books', 'Search across titles, authors, ISBNs, and categories'],
    loans: ['My Borrowed Books', 'Current loans, upcoming due dates, and past return history'],
    reservations: ['My Reservations', 'Track queued titles and hold-ready pickups at Floor 01'],
    reading: ['Reading History', 'Resume any book directly from your last saved page in PostgreSQL'],
    bookmarks: ['Saved Bookmarks', 'Jump back to bookmarked pages across your academic reading'],
    fines: ['My Fines', 'View overdue assessments, payments, and waivers'],
    notifications: ['Notifications', 'Circulation alerts, reservation holds, and campus announcements'],
    profile: ['My Profile', 'Academic details, contact phone, and password settings'],
  };

  function resolveBookForReader(apiBook) {
    const localMatch = window.libraryCatalogData?.BOOKS?.find(
      (b) => b.id === apiBook.id || (b.isbn && b.isbn === apiBook.isbn)
    );
    if (localMatch) {
      return { ...localMatch, ...apiBook, totalPages: apiBook.pageCount || localMatch.totalPages, chapters: localMatch.chapters };
    }
    const total = Math.max(200, Number(apiBook.pageCount) || 220);
    const palette = window.libraryCatalogData?.PALETTES?.[0] || { cover: '#233b2e', ink: '#e7d79d', mat: '#e2e5d7', accent: '#b78b4a' };
    return {
      ...apiBook,
      totalPages: total,
      palette,
      chapters: window.libraryCatalogData?.BOOKS?.[0]?.chapters || [],
    };
  }

  async function syncReaderToPostgres(bookId, totalPages) {
    if (!window.libraryStorage) return;
    const prog = window.libraryStorage.getBookProgress(bookId, totalPages);
    try {
      await api.post('/reader/progress', {
        bookId,
        lastPage: prog.lastPage,
        totalPages,
        completed: prog.completed,
      });
    } catch {}
  }

  async function openStudentBookReader(apiBook, startPage) {
    if (apiBook.digitalAccess === false) {
      toast('Digital reading is restricted for this licensed print-only title.', 'error');
      return;
    }
    const book = resolveBookForReader(apiBook);
    const total = Math.max(200, Number(book.totalPages) || 220);

    // Pull latest state from PostgreSQL first so resuming works across devices/browsers
    try {
      const stateRes = await api.get('/reader/state');
      const remoteProg = (stateRes.data?.progress || []).find((p) => p.bookId === book.id);
      if (remoteProg && !startPage && remoteProg.lastPage > 1) {
        startPage = remoteProg.lastPage;
      }
      if (remoteProg && window.libraryStorage) {
        window.libraryStorage.setLastPage(book.id, remoteProg.lastPage, total);
      }
    } catch {}

    if (window.libraryReader) {
      let lastSyncedPage = 0;
      window.libraryReader.setProgressListener((bid) => {
        const st = window.libraryReader.getState();
        if (st && st.bookId === bid && st.currentPage !== lastSyncedPage) {
          lastSyncedPage = st.currentPage;
          syncReaderToPostgres(bid, st.totalPages);
        }
      });

      // Hook bookmark toggle in reader to also persist to PostgreSQL
      const theater = document.getElementById('libraryBookReaderTheater') || document.body;
      if (!theater.dataset.pgBmBound) {
        theater.dataset.pgBmBound = 'true';
        document.addEventListener('click', (ev) => {
          const bmBtn = ev.target.closest('[data-toggle-bookmark]');
          if (!bmBtn || !window.libraryReader.isOpen()) return;
          const st = window.libraryReader.getState();
          if (!st) return;
          const chTitle = document.querySelector('[data-reader-chapter]')?.textContent || ('Page ' + st.currentPage);
          api.post('/reader/bookmarks', { bookId: st.bookId, pageNumber: st.currentPage, label: chTitle }).catch(() => {});
        });
      }

      window.libraryReader.open(book, { startPage });
    }
  }

  function render(user, section = 'dashboard', options = {}) {
    const [title, subtitle] = TITLES[section] || TITLES.dashboard;
    mountDashboardLayout({
      user,
      navItems: NAV_ITEMS,
      activeNav: section,
      pageTitle: title,
      pageSubtitle: subtitle,
      onNavigate: (next) => render(user, next, options),
      onSearch: (q) => render(user, 'search', { ...options, query: q }),
      onLogout: options.onLogout,
      renderContent: (ws) => loadSection(ws, user, section, options),
    });
  }

  async function loadSection(ws, user, section, options = {}) {
    ws.innerHTML = '<div class="ent-empty">Loading your academic library…</div>';
    try {
      if (section === 'dashboard') return await renderDashboard(ws, user);
      if (section === 'explore' || section === 'search') return await renderExplore(ws, user, options);
      if (section === 'loans') return await renderLoans(ws);
      if (section === 'reservations') return await renderReservations(ws, user);
      if (section === 'reading') return await renderReadingHistory(ws, user);
      if (section === 'bookmarks') return await renderBookmarks(ws);
      if (section === 'fines') return await renderFines(ws);
      if (section === 'notifications') return await renderNotifications(ws);
      if (section === 'profile') return await renderProfileSection(ws, user, options.onRefreshUser);
    } catch (err) {
      ws.innerHTML = `<div class="ent-alert ent-alert-error">${esc(err.message)}</div>`;
    }
  }

  async function renderDashboard(ws, user) {
    const [ovRes, readRes] = await Promise.all([api.get('/student/overview'), api.get('/reader/state')]);
    const k = ovRes.data.kpis;
    const due = ovRes.data.upcomingDueDates || [];
    const progressList = (readRes.data?.progress || []).slice(0, 4);
    const sid = user.studentProfile?.studentId || user.username;

    ws.innerHTML = `
      <section class="ent-card" style="background:linear-gradient(135deg,#18241e 0%,#23382d 100%);color:#f7f3e8;border:0;">
        <div class="ent-card-body" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;">
          <div>
            <span style="font:600 .72rem/1 var(--ent-mono);letter-spacing:.08em;color:var(--ent-gold);text-transform:uppercase;">Student ID · ${esc(sid)}</span>
            <h2 style="margin:6px 0 4px;font:400 clamp(1.6rem,3vw,2.2rem)/1.05 var(--ent-display);">Welcome back, ${esc(user.fullName)}</h2>
            <p style="margin:0;color:#cad6cf;font-size:.86rem;">${esc(user.studentProfile?.departmentName || 'IIST')} · ${esc(user.studentProfile?.course || '')} (Semester ${esc(user.studentProfile?.semester || 1)})</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="ent-btn ent-btn-gold" id="stuGoExplore">Explore Library</button>
            <a href="/#collection" class="ent-btn ent-btn-outline" style="background:transparent;color:#f7f3e8;border-color:#d5c19466;">3D Vintage Shelf</a>
          </div>
        </div>
      </section>

      <section class="ent-kpi-grid">
        ${statCard('Borrowed Books', k.borrowedBooks, 'Active loans')}
        ${statCard('Overdue Books', k.overdueBooks, 'Return promptly', k.overdueBooks > 0 ? 'var(--ent-danger)' : '')}
        ${statCard('Outstanding Fines', '₹' + Number(k.outstandingFines).toFixed(2), 'Current balance', k.outstandingFines > 0 ? 'var(--ent-warning)' : '')}
        ${statCard('Active Reservations', k.activeReservations, 'Queued or Hold Ready')}
        ${statCard('Books Completed', k.booksCompleted, `${k.booksStarted} books started`, 'var(--ent-success)')}
        ${statCard('Avg Reading Progress', k.avgReadingProgress + '%', `${k.bookmarkCount} saved bookmarks`)}
      </section>

      <div class="ent-grid-2">
        <section class="ent-card">
          <header class="ent-card-head">
            <h3>Upcoming Due Dates</h3>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="stuGoLoans">All Loans</button>
          </header>
          <div class="ent-card-body">
            ${due.length === 0 ? '<div class="ent-empty">No active borrowed books right now.</div>' : `
              <div class="ent-table-wrap"><table class="ent-table"><thead><tr><th>Book</th><th>Due Date</th><th>Status</th></tr></thead><tbody>
                ${due.map((d) => `<tr><td><strong>${esc(d.bookTitle)}</strong><div style="font-size:.75rem;color:var(--ent-muted);"><code>${esc(d.loanNumber)}</code></div></td><td>${esc(d.dueDate)}</td><td>${statusBadge(d.status)}</td></tr>`).join('')}
              </tbody></table></div>
            `}
          </div>
        </section>

        <section class="ent-card">
          <header class="ent-card-head">
            <h3>Continue Digital Reading</h3>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="stuGoHistory">Reading History</button>
          </header>
          <div class="ent-card-body" style="display:grid;gap:10px;">
            ${progressList.length === 0 ? '<div class="ent-empty">Open any title in Explore Library to begin reading its 200+ page digital folio.</div>' : progressList.map((p) => {
              const pct = p.completed ? 100 : Math.min(100, Math.round((p.maxPage / Math.max(1, p.totalPages)) * 100));
              return `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px;border:1px solid var(--ent-border);border-radius:6px;">
                <div><strong>${esc(p.title)}</strong><div style="font-size:.78rem;color:var(--ent-muted);">Page ${p.lastPage} / ${p.totalPages} (${pct}%)</div></div>
                <button type="button" class="ent-btn ent-btn-primary ent-btn-sm" data-resume-book="${esc(p.bookId)}" data-resume-page="${p.lastPage}">Resume</button>
              </div>`;
            }).join('')}
          </div>
        </section>
      </div>
    `;

    document.getElementById('stuGoExplore').onclick = () => render(user, 'explore');
    document.getElementById('stuGoLoans').onclick = () => render(user, 'loans');
    document.getElementById('stuGoHistory').onclick = () => render(user, 'reading');
    ws.querySelectorAll('[data-resume-book]').forEach((b) => {
      b.onclick = async () => {
        const res = await api.get(`/books/${b.dataset.resumeBook}`);
        openStudentBookReader(res.data, Number(b.dataset.resumePage));
      };
    });
  }

  async function renderExplore(ws, user, options = {}) {
    const res = await api.get('/books');
    const books = res.data || [];
    let query = options.query || '';
    let category = '';

    ws.innerHTML = `
      <section class="ent-card">
        <div class="ent-card-body">
          <div class="ent-toolbar">
            <div class="ent-toolbar-group" style="flex:1 1 280px;">
              <input type="search" class="ent-input" id="stuBookSearch" placeholder="Search by title, author, or ISBN…" value="${esc(query)}" style="max-width:340px;">
              <select class="ent-select" id="stuCatFilter" style="width:auto;min-width:190px;">
                <option value="">All Categories</option>
                <option value="CS">Computer Science &amp; Programming</option>
                <option value="AI">Artificial Intelligence &amp; ML</option>
                <option value="DM">Data Science &amp; Mathematics</option>
                <option value="SE">Software Engineering &amp; Tech</option>
              </select>
            </div>
            <span id="stuBookCount" style="font-size:.82rem;color:var(--ent-muted);"></span>
          </div>
          <div class="ent-book-grid" id="stuBookGrid"></div>
        </div>
      </section>
    `;

    const grid = document.getElementById('stuBookGrid');
    const countEl = document.getElementById('stuBookCount');

    function paintBooks() {
      const q = query.trim().toLowerCase();
      const filtered = books.filter((b) => {
        if (category && b.categoryCode !== category) return false;
        if (!q) return true;
        return [b.title, b.authorNames, b.isbn, b.categoryCode].some((f) => String(f || '').toLowerCase().includes(q));
      });
      countEl.textContent = `${filtered.length} of ${books.length} books`;
      if (!filtered.length) {
        grid.innerHTML = '<div class="ent-empty" style="grid-column:1/-1;">No matching books found.</div>';
        return;
      }
      grid.innerHTML = filtered.map((b, idx) => {
        const pal = window.libraryCatalogData?.PALETTES?.[idx % (window.libraryCatalogData?.PALETTES?.length || 1)] || { cover: '#233b2e' };
        return `<article class="ent-book-card">
          <div>
            <div class="ent-book-swatch" style="background:${esc(pal.cover)};"></div>
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:6px;">
              ${statusBadge(b.categoryCode)}
              <span style="font-size:.74rem;color:${b.availableCopies > 0 ? 'var(--ent-success)' : 'var(--ent-danger)'};font-weight:600;">${b.availableCopies}/${b.totalCopies} avail.</span>
            </div>
            <h4>${esc(b.title)}</h4>
            <p>${esc(b.authorNames)} · ${esc(b.publicationYear)}</p>
            <p style="margin-top:6px;font-size:.78rem;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;">${esc(b.description)}</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--ent-border);">
            <button type="button" class="ent-btn ent-btn-primary ent-btn-sm" data-stu-read="${esc(b.id)}">Read (${b.pageCount || 220}p)</button>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-stu-reserve="${esc(b.id)}">Reserve</button>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-stu-info="${esc(b.id)}">Details</button>
          </div>
        </article>`;
      }).join('');

      grid.querySelectorAll('[data-stu-read]').forEach((btn) => {
        btn.onclick = () => openStudentBookReader(books.find((x) => x.id === btn.dataset.stuRead));
      });
      grid.querySelectorAll('[data-stu-reserve]').forEach((btn) => {
        btn.onclick = async () => {
          try {
            const resv = await api.post('/student/reservations', { bookId: btn.dataset.stuReserve });
            toast(`Reservation placed for "${resv.data.bookTitle}"`);
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      });
      grid.querySelectorAll('[data-stu-info]').forEach((btn) => {
        btn.onclick = () => {
          const bk = books.find((x) => x.id === btn.dataset.stuInfo);
          openModal({
            title: bk.title,
            bodyHtml: `
              <p style="margin:0;color:var(--ent-muted);font-weight:600;">By ${esc(bk.authorNames)}</p>
              <p style="margin:0;">${esc(bk.description)}</p>
              <dl style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0;padding-top:8px;border-top:1px solid var(--ent-border);font-size:.84rem;">
                <div><dt style="color:var(--ent-muted);">ISBN</dt><dd style="margin:2px 0;"><code>${esc(bk.isbn)}</code></dd></div>
                <div><dt style="color:var(--ent-muted);">Publisher</dt><dd style="margin:2px 0;">${esc(bk.publisher)} (${bk.publicationYear})</dd></div>
                <div><dt style="color:var(--ent-muted);">Shelf Location</dt><dd style="margin:2px 0;">${esc(bk.primaryShelfPosition || bk.primaryShelf)}</dd></div>
                <div><dt style="color:var(--ent-muted);">Availability</dt><dd style="margin:2px 0;">${bk.availableCopies} of ${bk.totalCopies} physical copies</dd></div>
              </dl>
            `,
            footerHtml: `
              <button type="button" class="ent-btn ent-btn-outline" id="stuDetClose">Close</button>
              <button type="button" class="ent-btn ent-btn-primary" id="stuDetRead">Open Book Reader</button>
            `,
            onMount(bd) {
              bd.querySelector('#stuDetClose').onclick = closeModal;
              bd.querySelector('#stuDetRead').onclick = () => { closeModal(); openStudentBookReader(bk); };
            },
          });
        };
      });
    }

    document.getElementById('stuBookSearch').oninput = (e) => { query = e.target.value; paintBooks(); };
    document.getElementById('stuCatFilter').onchange = (e) => { category = e.target.value; paintBooks(); };
    paintBooks();
  }

  async function renderLoans(ws) {
    const res = await api.get('/student/loans');
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="stuLoansMount"></div></section>`;
    mountDataTable(document.getElementById('stuLoansMount'), {
      rows: res.data || [],
      emptyMessage: 'You have not borrowed any physical books yet.',
      columns: [
        { key: 'loanNumber', label: 'Loan #' },
        { key: 'title', label: 'Book Title' },
        { key: 'copyBarcode', label: 'Copy Barcode', render: (r) => `<code>${esc(r.copyBarcode)}</code>` },
        { key: 'issueDate', label: 'Issue Date' },
        { key: 'dueDate', label: 'Due Date' },
        { key: 'returnDate', label: 'Returned', render: (r) => esc(r.returnDate || '—') },
        { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
        { key: 'fineAssessed', label: 'Fine', render: (r) => r.fineAssessed > 0 ? `₹${r.fineAssessed}` : '₹0' },
      ],
    });
  }

  async function renderReservations(ws, user) {
    const res = await api.get('/student/reservations');
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="stuResvMount"></div></section>`;
    mountDataTable(document.getElementById('stuResvMount'), {
      rows: res.data || [],
      emptyMessage: 'No reservations found. Reserve any title from Explore Library.',
      columns: [
        { key: 'bookTitle', label: 'Book Title' },
        { key: 'queueDate', label: 'Requested Date' },
        { key: 'holdExpiresAt', label: 'Hold Expires', render: (r) => esc(r.holdExpiresAt || '—') },
        { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
        {
          key: 'id', label: 'Action', sortable: false, render: (r) => (r.status === 'QUEUED' || r.status === 'HOLD_READY')
            ? `<button type="button" class="ent-btn ent-btn-danger ent-btn-sm" data-stu-cancel-res="${esc(r.id)}">Cancel</button>` : '—',
        },
      ],
      onRowAction(el) {
        el.querySelectorAll('[data-stu-cancel-res]').forEach((b) => {
          b.onclick = async () => {
            await api.post(`/student/reservations/${b.dataset.stuCancelRes}/cancel`);
            toast('Reservation cancelled.');
            renderReservations(ws, user);
          };
        });
      },
    });
  }

  async function renderReadingHistory(ws) {
    const res = await api.get('/reader/state');
    const list = res.data?.progress || [];
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="stuReadHistMount"></div></section>`;
    mountDataTable(document.getElementById('stuReadHistMount'), {
      rows: list,
      emptyMessage: 'No digital reading history yet. Open a book in Explore Library to begin.',
      columns: [
        { key: 'title', label: 'Book Title', render: (r) => `<strong>${esc(r.title)}</strong><div style="font-size:.75rem;color:var(--ent-muted);">${esc(r.authorNames)}</div>` },
        { key: 'lastPage', label: 'Progress', render: (r) => `Page ${r.lastPage} / ${r.totalPages} (${r.completed ? 100 : Math.round((r.maxPage / Math.max(1, r.totalPages)) * 100)}%)` },
        { key: 'completed', label: 'Status', render: (r) => statusBadge(r.completed ? 'COMPLETED' : 'ACTIVE') },
        { key: 'updatedAt', label: 'Last Read' },
        { key: 'bookId', label: 'Resume', sortable: false, render: (r) => `<button type="button" class="ent-btn ent-btn-primary ent-btn-sm" data-stu-resume="${esc(r.bookId)}" data-page="${r.lastPage}">Resume Reading</button>` },
      ],
      onRowAction(el) {
        el.querySelectorAll('[data-stu-resume]').forEach((b) => {
          b.onclick = async () => {
            const bk = await api.get(`/books/${b.dataset.stuResume}`);
            openStudentBookReader(bk.data, Number(b.dataset.page));
          };
        });
      },
    });
  }

  async function renderBookmarks(ws) {
    const res = await api.get('/reader/state');
    const bms = res.data?.bookmarks || [];
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="stuBmMount"></div></section>`;
    mountDataTable(document.getElementById('stuBmMount'), {
      rows: bms,
      emptyMessage: 'No saved bookmarks yet. Click Bookmark inside the book reader to save pages.',
      columns: [
        { key: 'title', label: 'Book Title' },
        { key: 'pageNumber', label: 'Page', render: (r) => `Page ${r.pageNumber}` },
        { key: 'label', label: 'Chapter / Note' },
        { key: 'createdAt', label: 'Saved On' },
        { key: 'bookId', label: 'Open', sortable: false, render: (r) => `<button type="button" class="ent-btn ent-btn-primary ent-btn-sm" data-bm-open="${esc(r.bookId)}" data-page="${r.pageNumber}">Open at Page</button>` },
      ],
      onRowAction(el) {
        el.querySelectorAll('[data-bm-open]').forEach((b) => {
          b.onclick = async () => {
            const bk = await api.get(`/books/${b.dataset.bmOpen}`);
            openStudentBookReader(bk.data, Number(b.dataset.page));
          };
        });
      },
    });
  }

  async function renderFines(ws) {
    const res = await api.get('/student/fines');
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" id="stuFinesMount"></div></section>`;
    mountDataTable(document.getElementById('stuFinesMount'), {
      rows: res.data || [],
      emptyMessage: 'Great news — you have zero overdue fines.',
      columns: [
        { key: 'loanNumber', label: 'Loan #' },
        { key: 'bookTitle', label: 'Book' },
        { key: 'overdueDays', label: 'Overdue Days' },
        { key: 'amount', label: 'Assessed', render: (r) => `₹${r.amount.toFixed(2)}` },
        { key: 'paidAmount', label: 'Paid', render: (r) => `₹${r.paidAmount.toFixed(2)}` },
        { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
      ],
    });
  }

  async function renderNotifications(ws) {
    const res = await api.get('/notifications');
    const list = res.data || [];
    ws.innerHTML = `<section class="ent-card"><div class="ent-card-body" style="display:grid;gap:10px;">
      ${list.map((n) => `<div style="padding:12px;border:1px solid var(--ent-border);border-radius:6px;border-left:3px solid ${n.isRead ? '#d6d2c6' : 'var(--ent-gold)'};">
        <div style="display:flex;justify-content:space-between;gap:8px;"><strong>${esc(n.title)}</strong><small style="color:var(--ent-muted);">${esc(n.createdAt)}</small></div>
        <p style="margin:6px 0 0;font-size:.84rem;color:var(--ent-muted);">${esc(n.message)}</p>
      </div>`).join('') || '<div class="ent-empty">No notifications yet.</div>'}
    </div></section>`;
  }

  window.entStudent = { render };
})();
