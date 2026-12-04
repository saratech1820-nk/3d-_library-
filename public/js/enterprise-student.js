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
    miniBookCover,
    mountDataTable,
    mountDashboardLayout,
    renderProfileSection,
  } = window.entUI;

  const NAV_ITEMS = [
    { group: 'My Library' },
    { id: 'dashboard', label: 'Overview' },
    { id: 'explore', label: 'Explore Books' },
    { id: 'loans', label: 'My Borrowed Books' },
    { id: 'reservations', label: 'Reservations' },
    { group: 'My Reading' },
    { id: 'continue', label: 'Continue Reading' },
    { id: 'reading', label: 'Reading History' },
    { id: 'bookmarks', label: 'Bookmarks' },
    { id: 'completed', label: 'Completed Books' },
    { group: 'My Account' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'fines', label: 'My Fines' },
    { id: 'profile', label: 'My Profile' },
  ];

  const TITLES = {
    dashboard: ['Scholar Overview', 'My Library', 'Personal circulation standing, digital folio progress, due dates, and reservations.'],
    explore: ['Explore Books', 'My Library', 'Browse all academic volumes, inspect Floor 01 shelf availability, place holds, or read online.'],
    loans: ['My Borrowed Books', 'My Library', 'Active physical book loans, upcoming return dates, and complete borrowing ledger.'],
    reservations: ['My Reservations', 'My Library', 'Track queued reservation requests and hold-ready pickups at Floor 01.'],
    continue: ['Continue Reading', 'My Reading', 'Resume any in-progress 200+ page digital folio from your exact saved page in PostgreSQL.'],
    reading: ['Reading History', 'My Reading', 'Complete cross-device reading progress synchronized with your PostgreSQL scholar record.'],
    bookmarks: ['Saved Bookmarks', 'My Reading', 'Jump directly to annotated and bookmarked pages inside your digital folios.'],
    completed: ['Completed Books', 'My Reading', 'Academic volumes finished to completion in your digital reading archive.'],
    notifications: ['Notifications', 'My Account', 'Circulation alerts, hold pickup confirmations, and institutional announcements.'],
    fines: ['My Fines', 'My Account', 'Inspect overdue assessments, desk settlements, and authorized waivers.'],
    profile: ['Scholar Profile', 'My Account', 'Institutional enrollment details, Student ID, and security credentials.'],
  };

  function resolveBookForReader(apiBook) {
    const localMatch = window.libraryCatalogData?.BOOKS?.find(
      (b) => b.id === apiBook.id || (b.isbn && b.isbn === apiBook.isbn)
    );
    if (localMatch) {
      return { ...localMatch, ...apiBook, totalPages: apiBook.pageCount || localMatch.totalPages, chapters: localMatch.chapters };
    }
    const total = Math.max(200, Number(apiBook.pageCount) || 220);
    const palette = window.libraryCatalogData?.PALETTES?.[0] || { cover: '#19352B', ink: '#F3EBDD', mat: '#DCD4C4', accent: '#B79A5B' };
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
    const normalizedSection = section === 'search' ? 'explore' : section;
    const [title, group] = TITLES[normalizedSection] || TITLES.dashboard;
    mountDashboardLayout({
      user,
      navItems: NAV_ITEMS,
      activeNav: normalizedSection,
      pageTitle: title,
      pageSubtitle: group,
      onNavigate: (next) => render(user, next, options),
      onSearch: (q) => render(user, 'explore', { ...options, query: q }),
      onLogout: options.onLogout,
      renderContent: (ws) => loadSection(ws, user, normalizedSection, options),
    });
  }

  async function loadSection(ws, user, section, options = {}) {
    ws.innerHTML = '<div class="ent-empty">Loading your academic library…</div>';
    try {
      if (section === 'dashboard') return await renderDashboard(ws, user);
      if (section === 'explore' || section === 'search') return await renderExplore(ws, user, options);
      if (section === 'loans') return await renderLoans(ws);
      if (section === 'reservations') return await renderReservations(ws, user);
      if (section === 'continue') return await renderContinueReading(ws, user);
      if (section === 'reading') return await renderReadingHistory(ws);
      if (section === 'bookmarks') return await renderBookmarks(ws);
      if (section === 'completed') return await renderCompletedBooks(ws, user);
      if (section === 'fines') return await renderFines(ws);
      if (section === 'notifications') return await renderNotifications(ws);
      if (section === 'profile') return await renderProfileSection(ws, user, options.onRefreshUser);
    } catch (err) {
      ws.innerHTML = `<div class="ent-alert ent-alert-error">${esc(err.message)}</div>`;
    }
  }

  function daysRemainingLabel(dueStr, status) {
    if (status === 'RETURNED') return 'Returned';
    const dueMs = Date.parse(dueStr);
    if (!dueMs) return '—';
    const diff = Math.ceil((dueMs - Date.now()) / 86400000);
    if (diff < 0) return `<strong style="color:var(--ent-error);">${Math.abs(diff)}d overdue</strong>`;
    if (diff === 0) return `<strong style="color:var(--ent-warning);">Due today</strong>`;
    return `${diff} day${diff === 1 ? '' : 's'} left`;
  }

  async function renderDashboard(ws, user) {
    const [ovRes, readRes, loansRes, booksRes, notifRes] = await Promise.all([
      api.get('/student/overview'),
      api.get('/reader/state'),
      api.get('/student/loans'),
      api.get('/books'),
      api.get('/notifications'),
    ]);

    const k = ovRes.data.kpis || {};
    const upcoming = ovRes.data.upcomingDueDates || [];
    const progressList = readRes.data?.progress || [];
    const continueList = progressList.filter((p) => !p.completed).slice(0, 6);
    const activeContinue = continueList.length ? continueList : progressList.slice(0, 6);
    const loans = loansRes.data || [];
    const activeLoans = loans.filter((l) => l.status === 'ACTIVE' || l.status === 'OVERDUE');
    const allBooks = booksRes.data || [];
    const bookMap = new Map(allBooks.map((b) => [b.id, b]));
    const recommended = allBooks.filter((b) => !b.archived).slice(0, 6);
    const notifs = (notifRes.data || []).slice(0, 4);

    const sid = user.studentProfile?.studentId || user.username;
    const dept = user.studentProfile?.departmentName || 'IIST';
    const course = user.studentProfile?.course || 'Academic Scholar';
    const sem = user.studentProfile?.semester || 1;
    const nextDue = upcoming[0];

    ws.innerHTML = `
      ${editorialHeader(
        `Scholar ID · ${sid}`,
        `Welcome back, ${user.fullName}`,
        `${dept} · ${course} (Semester ${sem})`,
        `${k.booksCompleted ?? 0} Completed · ${k.bookmarkCount ?? 0} Bookmarks`
      )}

      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:-18px;">
        <button type="button" class="ent-btn ent-btn-primary" id="stuGoExplore">Explore Catalogue</button>
        <a href="/#collection" class="ent-btn ent-btn-outline">3D Vintage Library Shelf</a>
      </div>

      <section class="ent-typographic-row">
        <div class="ent-metric-col">
          <span class="ent-metric-label">Currently Borrowed</span>
          <div class="ent-metric-col-num" data-tone="forest">${esc(k.borrowedBooks ?? 0)}</div>
          <span class="ent-metric-note">${Number(k.overdueBooks) > 0 ? `${k.overdueBooks} overdue volume(s)` : `${k.activeReservations ?? 0} active reservations`}</span>
        </div>
        <div class="ent-metric-col">
          <span class="ent-metric-label">Upcoming Due Date</span>
          <div class="ent-metric-col-num" data-tone="${nextDue?.status === 'OVERDUE' ? 'error' : ''}" style="font-size:clamp(1.7rem,2.4vw,2.2rem);padding-top:6px;">
            ${nextDue ? esc(nextDue.dueDate) : 'None Due'}
          </div>
          <span class="ent-metric-note">${nextDue ? esc(nextDue.bookTitle) : 'No active physical due dates'}</span>
        </div>
        <div class="ent-metric-col">
          <span class="ent-metric-label">Books Read</span>
          <div class="ent-metric-col-num">${esc(k.booksCompleted ?? 0)}</div>
          <span class="ent-metric-note">${esc(k.booksStarted ?? 0)} in progress · ${esc(k.avgReadingProgress ?? 0)}% avg</span>
        </div>
        <div class="ent-metric-col">
          <span class="ent-metric-label">Outstanding Fines</span>
          <div class="ent-metric-col-num" data-tone="${Number(k.outstandingFines) > 0 ? 'warning' : 'forest'}">₹${Number(k.outstandingFines || 0).toFixed(2)}</div>
          <span class="ent-metric-note">${Number(k.outstandingFines) > 0 ? 'Settle at Circulation Desk' : 'Account in clear standing'}</span>
        </div>
      </section>

      <section class="ent-panel">
        <header class="ent-sec-head">
          <div>
            <h2>Continue Reading</h2>
            <p>Resume any 200+ page folio from your last PostgreSQL-synced page</p>
          </div>
          <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="stuGoContinue">View Reading Queue</button>
        </header>
        ${activeContinue.length === 0 ? `
          <div class="ent-empty">
            Your reading desk is currently clear. Open any academic title from Explore Books to begin reading its 200+ page digital folio.
          </div>
        ` : `
          <div class="ent-continue-rail">
            ${activeContinue.map((p, idx) => {
              const bk = bookMap.get(p.bookId) || { id: p.bookId, title: p.title, authorNames: p.authorNames, categoryCode: 'CS' };
              const pct = p.completed ? 100 : Math.min(100, Math.round((p.maxPage / Math.max(1, p.totalPages)) * 100));
              return `
                <article class="ent-ed-book-item">
                  <div>
                    ${miniBookCover(bk, idx)}
                    <div class="ent-ed-book-meta" style="margin-top:12px;">
                      <h4>${esc(p.title)}</h4>
                      <p>Page ${p.lastPage} of ${p.totalPages} · ${pct}%</p>
                      <div class="ent-prog-line"><i style="width:${pct}%;"></i></div>
                    </div>
                  </div>
                  <button type="button" class="ent-btn ent-btn-primary ent-btn-sm" data-resume-book="${esc(p.bookId)}" data-resume-page="${p.lastPage}">Continue Reading</button>
                </article>
              `;
            }).join('')}
          </div>
        `}
      </section>

      <section class="ent-panel">
        <header class="ent-sec-head">
          <div>
            <h2>My Borrowed Books</h2>
            <p>Active physical volumes on loan from IIST Central Library</p>
          </div>
          <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="stuGoLoans">Full Loan Ledger</button>
        </header>
        ${activeLoans.length === 0 ? '<div class="ent-empty">You have no active physical loans at the moment.</div>' : `
          <div class="ent-table-wrap">
            <table class="ent-table">
              <thead>
                <tr>
                  <th>Book Title</th>
                  <th>Issue Date</th>
                  <th>Due Date</th>
                  <th>Remaining Days</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${activeLoans.map((l) => `
                  <tr>
                    <td><strong>${esc(l.title)}</strong><div style="font-size:.75rem;color:var(--ent-muted);"><code>${esc(l.loanNumber)}</code> · <code>${esc(l.copyBarcode)}</code></div></td>
                    <td style="font-family:var(--ent-mono);font-size:.77rem;">${esc(l.issueDate)}</td>
                    <td style="font-family:var(--ent-mono);font-size:.77rem;">${esc(l.dueDate)}</td>
                    <td>${daysRemainingLabel(l.dueDate, l.status)}</td>
                    <td>${statusBadge(l.status)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>

      <section class="ent-panel">
        <header class="ent-sec-head">
          <div>
            <h2>Selected for You</h2>
            <p>Curated academic volumes from the IIST reference collection</p>
          </div>
          <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="stuGoAllBooks">View All Books</button>
        </header>
        <div class="ent-continue-rail">
          ${recommended.map((b, idx) => `
            <article class="ent-ed-book-item">
              <div>
                ${miniBookCover(b, idx + 2)}
                <div class="ent-ed-book-meta" style="margin-top:12px;">
                  <h4>${esc(b.title)}</h4>
                  <p>${esc(b.authorNames)} · ${b.availableCopies}/${b.totalCopies} avail.</p>
                </div>
              </div>
              <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-stu-read="${esc(b.id)}">Read (${b.pageCount || 220}p)</button>
            </article>
          `).join('')}
        </div>
      </section>

      <section class="ent-panel">
        <header class="ent-sec-head">
          <div>
            <h2>Notifications</h2>
            <p>Recent circulation alerts and campus announcements</p>
          </div>
          <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="stuGoNotifs">All Notifications</button>
        </header>
        <div style="display:grid;gap:10px;">
          ${notifs.map((n) => `
            <div style="padding:12px 14px;border-left:2px solid ${n.isRead ? 'var(--ent-border)' : 'var(--ent-gold)'};background:var(--ent-bg-soft);">
              <div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline;">
                <strong>${esc(n.title)}</strong>
                <small style="font-family:var(--ent-mono);font-size:.71rem;color:var(--ent-muted);">${esc(n.createdAt)}</small>
              </div>
              <p style="margin:4px 0 0;font-size:.82rem;color:var(--ent-muted);">${esc(n.message)}</p>
            </div>
          `).join('') || '<div class="ent-empty">No recent notifications.</div>'}
        </div>
      </section>
    `;

    document.getElementById('stuGoExplore').onclick = () => render(user, 'explore');
    document.getElementById('stuGoContinue').onclick = () => render(user, 'continue');
    document.getElementById('stuGoLoans').onclick = () => render(user, 'loans');
    document.getElementById('stuGoAllBooks').onclick = () => render(user, 'explore');
    document.getElementById('stuGoNotifs').onclick = () => render(user, 'notifications');

    ws.querySelectorAll('[data-resume-book]').forEach((b) => {
      b.onclick = async () => {
        const res = await api.get(`/books/${b.dataset.resumeBook}`);
        openStudentBookReader(res.data, Number(b.dataset.resumePage));
      };
    });
    ws.querySelectorAll('[data-stu-read]').forEach((btn) => {
      btn.onclick = () => openStudentBookReader(allBooks.find((x) => x.id === btn.dataset.stuRead));
    });
  }

  async function renderExplore(ws, user, options = {}) {
    const res = await api.get('/books');
    const books = res.data || [];
    let query = options.query || '';
    let category = '';
    const [title, kicker, subtitle] = TITLES.explore;

    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${books.length} Available Titles`)}
      <section class="ent-panel">
        <div class="ent-toolbar">
          <div class="ent-toolbar-group" style="flex:1 1 280px;">
            <input type="search" class="ent-input" id="stuBookSearch" placeholder="Search by title, author, or ISBN…" value="${esc(query)}" style="max-width:340px;">
            <select class="ent-select" id="stuCatFilter" style="width:auto;min-width:210px;">
              <option value="">All Academic Disciplines</option>
              <option value="CS">Computer Science (CS)</option>
              <option value="AI">Artificial Intelligence (AI)</option>
              <option value="DM">Data Management (DM)</option>
              <option value="SE">Software Engineering (SE)</option>
            </select>
          </div>
          <span id="stuBookCount" style="font-size:.82rem;color:var(--ent-muted);"></span>
        </div>
        <div class="ent-book-grid" id="stuBookGrid"></div>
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
        grid.innerHTML = '<div class="ent-empty" style="grid-column:1/-1;">No matching volumes found.</div>';
        return;
      }
      grid.innerHTML = filtered.map((b, idx) => `
        <article class="ent-ed-book-item" data-book-card="${esc(b.id)}">
          <div>
            ${miniBookCover(b, idx)}
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin:12px 0 6px;">
              ${statusBadge(b.categoryCode)}
              <span style="font-size:.73rem;color:${b.availableCopies > 0 ? 'var(--ent-forest)' : 'var(--ent-error)'};font-weight:600;">${b.availableCopies}/${b.totalCopies} avail.</span>
            </div>
            <div class="ent-ed-book-meta">
              <h4>${esc(b.title)}</h4>
              <p>${esc(b.authorNames)} · ${esc(b.publicationYear)}</p>
              <p style="margin-top:6px;font-size:.78rem;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;">${esc(b.description)}</p>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--ent-border);">
            <button type="button" class="ent-btn ent-btn-primary ent-btn-sm" data-stu-read="${esc(b.id)}">Read (${b.pageCount || 220}p)</button>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-stu-reserve="${esc(b.id)}">Reserve</button>
            <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-stu-info="${esc(b.id)}">Details</button>
          </div>
        </article>
      `).join('');

      grid.querySelectorAll('[data-stu-read]').forEach((btn) => {
        btn.onclick = () => openStudentBookReader(books.find((x) => x.id === btn.dataset.stuRead));
      });
      grid.querySelectorAll('[data-stu-reserve]').forEach((btn) => {
        btn.onclick = async () => {
          if (btn.disabled) return;
          btn.disabled = true;
          try {
            const resv = await api.post('/student/reservations', { bookId: btn.dataset.stuReserve });
            toast(`Reservation placed for "${resv.data.bookTitle}"`);
          } catch (err) {
            toast(err.message, 'error');
          } finally {
            btn.disabled = false;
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

  async function renderContinueReading(ws, user) {
    const [readRes, booksRes] = await Promise.all([api.get('/reader/state'), api.get('/books')]);
    const inProgress = (readRes.data?.progress || []).filter((p) => !p.completed);
    const bookMap = new Map((booksRes.data || []).map((b) => [b.id, b]));
    const [title, kicker, subtitle] = TITLES.continue;

    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${inProgress.length} In Progress`)}
      <section class="ent-panel">
        ${inProgress.length === 0 ? `
          <div class="ent-empty">
            No volumes currently in progress. <button type="button" class="ent-btn ent-btn-primary ent-btn-sm" id="contGoExplore" style="margin-left:8px;">Browse Catalogue</button>
          </div>
        ` : `
          <div class="ent-book-grid">
            ${inProgress.map((p, idx) => {
              const bk = bookMap.get(p.bookId) || { id: p.bookId, title: p.title, authorNames: p.authorNames, categoryCode: 'CS' };
              const pct = Math.min(100, Math.round((p.maxPage / Math.max(1, p.totalPages)) * 100));
              return `
                <article class="ent-ed-book-item">
                  <div>
                    ${miniBookCover(bk, idx)}
                    <div class="ent-ed-book-meta" style="margin-top:12px;">
                      <h4>${esc(p.title)}</h4>
                      <p>${esc(p.authorNames)}</p>
                      <div class="ent-prog-line"><i style="width:${pct}%;"></i></div>
                      <p>Page ${p.lastPage} of ${p.totalPages} (${pct}%)</p>
                    </div>
                  </div>
                  <button type="button" class="ent-btn ent-btn-primary ent-btn-sm" data-resume-book="${esc(p.bookId)}" data-resume-page="${p.lastPage}">Resume Page ${p.lastPage}</button>
                </article>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;

    const exploreBtn = document.getElementById('contGoExplore');
    if (exploreBtn) exploreBtn.onclick = () => render(user, 'explore');
    ws.querySelectorAll('[data-resume-book]').forEach((b) => {
      b.onclick = async () => {
        const res = await api.get(`/books/${b.dataset.resumeBook}`);
        openStudentBookReader(res.data, Number(b.dataset.resumePage));
      };
    });
  }

  async function renderCompletedBooks(ws, user) {
    const [readRes, booksRes] = await Promise.all([api.get('/reader/state'), api.get('/books')]);
    const completed = (readRes.data?.progress || []).filter((p) => p.completed);
    const bookMap = new Map((booksRes.data || []).map((b) => [b.id, b]));
    const [title, kicker, subtitle] = TITLES.completed;

    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${completed.length} Completed`)}
      <section class="ent-panel">
        ${completed.length === 0 ? `
          <div class="ent-empty">
            No books marked complete yet. Complete a digital folio or open <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" id="compGoHist" style="margin-left:6px;">Reading History</button> to track progress.
          </div>
        ` : `
          <div class="ent-book-grid">
            ${completed.map((p, idx) => {
              const bk = bookMap.get(p.bookId) || { id: p.bookId, title: p.title, authorNames: p.authorNames, categoryCode: 'CS' };
              return `
                <article class="ent-ed-book-item">
                  <div>
                    ${miniBookCover(bk, idx)}
                    <div class="ent-ed-book-meta" style="margin-top:12px;">
                      <h4>${esc(p.title)}</h4>
                      <p>${esc(p.authorNames)}</p>
                      <div class="ent-prog-line"><i style="width:100%;"></i></div>
                      <p>Completed · ${p.totalPages} pages</p>
                    </div>
                  </div>
                  <button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-resume-book="${esc(p.bookId)}" data-resume-page="1">Re-open Folio</button>
                </article>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;

    const histBtn = document.getElementById('compGoHist');
    if (histBtn) histBtn.onclick = () => render(user, 'reading');
    ws.querySelectorAll('[data-resume-book]').forEach((b) => {
      b.onclick = async () => {
        const res = await api.get(`/books/${b.dataset.resumeBook}`);
        openStudentBookReader(res.data, Number(b.dataset.resumePage));
      };
    });
  }

  async function renderLoans(ws) {
    const res = await api.get('/student/loans');
    const rows = res.data || [];
    const [title, kicker, subtitle] = TITLES.loans;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${rows.length} Total Loans`)}
      <section class="ent-panel"><div id="stuLoansMount"></div></section>
    `;
    mountDataTable(document.getElementById('stuLoansMount'), {
      rows,
      emptyMessage: 'You have not borrowed any physical books yet.',
      columns: [
        { key: 'loanNumber', label: 'Loan #', render: (r) => `<code>${esc(r.loanNumber)}</code>` },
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
    const rows = res.data || [];
    const [title, kicker, subtitle] = TITLES.reservations;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${rows.length} Reservations`)}
      <section class="ent-panel"><div id="stuResvMount"></div></section>
    `;
    mountDataTable(document.getElementById('stuResvMount'), {
      rows,
      emptyMessage: 'No reservations found. Reserve any title from Explore Books.',
      columns: [
        { key: 'bookTitle', label: 'Book Title' },
        { key: 'queueDate', label: 'Requested Date' },
        { key: 'holdExpiresAt', label: 'Hold Expires', render: (r) => esc(r.holdExpiresAt || '—') },
        { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
        {
          key: 'id',
          label: 'Action',
          sortable: false,
          render: (r) => (r.status === 'QUEUED' || r.status === 'HOLD_READY')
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
    const [title, kicker, subtitle] = TITLES.reading;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${list.length} Folio Logs`)}
      <section class="ent-panel"><div id="stuReadHistMount"></div></section>
    `;
    mountDataTable(document.getElementById('stuReadHistMount'), {
      rows: list,
      emptyMessage: 'No digital reading history yet. Open a book in Explore Books to begin.',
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
    const [title, kicker, subtitle] = TITLES.bookmarks;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${bms.length} Saved Marks`)}
      <section class="ent-panel"><div id="stuBmMount"></div></section>
    `;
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
    const rows = res.data || [];
    const [title, kicker, subtitle] = TITLES.fines;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${rows.length} Assessments`)}
      <section class="ent-panel"><div id="stuFinesMount"></div></section>
    `;
    mountDataTable(document.getElementById('stuFinesMount'), {
      rows,
      emptyMessage: 'Your scholar account has zero overdue fines.',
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
    const [title, kicker, subtitle] = TITLES.notifications;
    ws.innerHTML = `
      ${editorialHeader(kicker, title, subtitle, `${list.length} Notices`)}
      <section class="ent-panel">
        <div style="display:grid;gap:12px;">
          ${list.map((n) => `
            <div style="padding:14px 16px;border-left:3px solid ${n.isRead ? 'var(--ent-border)' : 'var(--ent-gold)'};background:var(--ent-bg-soft);">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline;">
                <strong>${esc(n.title)}</strong>
                <div style="display:flex;gap:8px;align-items:center;">
                  <small style="font-family:var(--ent-mono);font-size:.72rem;color:var(--ent-muted);">${esc(n.createdAt)}</small>
                  ${n.isRead ? '' : `<button type="button" class="ent-btn ent-btn-outline ent-btn-sm" data-mark-read="${esc(n.id)}">Mark Read</button>`}
                </div>
              </div>
              <p style="margin:6px 0 0;font-size:.84rem;color:var(--ent-muted);">${esc(n.message)}</p>
            </div>
          `).join('') || '<div class="ent-empty">No notifications yet.</div>'}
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

  window.entStudent = { render };
})();
