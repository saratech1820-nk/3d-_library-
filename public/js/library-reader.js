(function () {
  'use strict';

  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => entities[ch]);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  let theater = null;
  let activeBook = null;
  let activeOptions = {};
  let currentPage = 1;
  let totalPages = 240;
  let layoutMode = 'spread'; // 'spread' | 'single'
  let drawerMode = ''; // '' | 'toc' | 'bookmarks'
  let isFlipping = false;
  let isClosing = false;
  let triggerElement = null;
  let savedOriginRect = null;
  let onProgressChange = null;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function effectiveLayout() {
    return window.innerWidth < 900 ? 'single' : layoutMode;
  }

  function ensureTheater() {
    if (theater) return theater;
    theater = document.createElement('div');
    theater.id = 'libraryBookReaderTheater';
    theater.className = 'lp-reader-theater';
    theater.setAttribute('role', 'dialog');
    theater.setAttribute('aria-modal', 'true');
    theater.setAttribute('aria-label', 'Interactive Book Reader');
    theater.hidden = true;
    document.body.appendChild(theater);
    theater.addEventListener('click', handleTheaterClick);
    theater.addEventListener('change', handleTheaterChange);
    document.addEventListener('keydown', handleKeydown);
    window.addEventListener('resize', () => {
      if (activeBook && !theater.hidden && !isClosing) renderBookSpread();
    });
    return theater;
  }

  function paletteStyle(book) {
    const p = book.palette || {};
    return [
      '--lp-cover:' + (p.cover || '#233b2e'),
      '--lp-cover-ink:' + (p.ink || '#e7d79d'),
      '--lp-cover-mat:' + (p.mat || '#e2e5d7'),
    ].join(';');
  }

  function coverArtMarkup(book) {
    if (window.libraryHome && typeof window.libraryHome.buildBookJacket === 'function') {
      return window.libraryHome.buildBookJacket(book);
    }
    return `<span class="lp-cover"><span class="lp-cover-copy"><span class="lp-cover-imprint">LibraryPro Collection</span><span class="lp-cover-title">${esc(book.title)}</span></span><span class="lp-cover-author">${esc(book.authorNames)}</span></span>`;
  }

  function spreadPagesFor(page, layout) {
    if (layout === 'single') {
      return { left: null, right: page };
    }
    if (page <= 1) {
      return { left: 0, right: 1 };
    }
    const leftNum = page % 2 === 0 ? page : page - 1;
    const rightNum = leftNum + 1 <= totalPages ? leftNum + 1 : null;
    return { left: leftNum, right: rightNum };
  }

  function canTurnBackward() {
    if (!activeBook) return false;
    const layout = effectiveLayout();
    if (layout === 'single') return currentPage > 1;
    const spread = spreadPagesFor(currentPage, 'spread');
    return spread.left !== null && spread.left >= 2;
  }

  function canTurnForward() {
    if (!activeBook) return false;
    const layout = effectiveLayout();
    if (layout === 'single') return currentPage < totalPages;
    const spread = spreadPagesFor(currentPage, 'spread');
    return spread.right !== null && spread.right < totalPages;
  }

  function buildVersoHtml(book) {
    return `<div class="lp-verso-plate">
      <div>
        <p class="lp-pg-eyebrow">IIST Central Library · Ex Libris</p>
        <h3>${esc(book.title)}</h3>
        <p>${esc(book.authorNames || '')}</p>
        <p style="margin-top:12px;">${esc(book.publisher || 'Academic Press')} · ${esc(book.publicationYear || '')} · ISBN ${esc(book.isbn || 'N/A')}</p>
        <p style="margin-top:12px;font-size:.78rem;">Original Educational Edition · ${totalPages} Sequential Pages</p>
        <p style="margin-top:14px;font-size:.74rem;color:#876537;">Click the right page to turn forward →</p>
      </div>
    </div>`;
  }

  function buildPageInner(book, pageNum) {
    if (pageNum === 0) {
      return {
        headLeft: 'IIST Central Library',
        headRight: 'Ex Libris',
        html: buildVersoHtml(book),
        footLeft: book.category || 'Academic Collection',
        footRight: 'Frontispiece',
      };
    }
    if (pageNum === null) {
      return {
        headLeft: book.title,
        headRight: 'End of Volume',
        html: `<div class="lp-verso-plate"><div><p class="lp-pg-eyebrow">Colophon</p><h3>End of ${esc(book.title)}</h3><p>All ${totalPages} sequential pages complete. Click the left page to revisit prior chapters, or press Escape to return to the shelf.</p></div></div>`,
        footLeft: 'IIST Central Library',
        footRight: 'Endpaper',
      };
    }
    const pageData = window.libraryContentEngine.getPage(book, pageNum);
    return {
      headLeft: pageData.chapterTitle,
      headRight: pageData.sourceNotice.includes('Imported') ? 'Imported Edition' : book.categoryCode || 'Academic Edition',
      html: window.libraryContentEngine.renderPageHtml(pageData),
      footLeft: pageData.footnote,
      footRight: 'Page ' + pageData.pageNumber,
    };
  }

  function buildFlipFaceMarkup(book, pageNum) {
    const data = buildPageInner(book, pageNum);
    return `
      <header class="lp-page-head"><span>${esc(data.headLeft)}</span><span>${esc(data.headRight)}</span></header>
      <div class="lp-page-scroll">${data.html}</div>
      <footer class="lp-page-foot"><span>${esc(data.footLeft)}</span><span class="lp-page-num-pill">${esc(data.footRight)}</span></footer>
    `;
  }

  function renderPageSlot(el, book, pageNum, isActive) {
    if (!el) return;
    if (pageNum === null && el.classList.contains('lp-page-left')) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.dataset.pageNumber = pageNum === null ? '' : String(pageNum);
    el.dataset.activePage = String(Boolean(isActive && pageNum > 0));
    const data = buildPageInner(book, pageNum);
    el.querySelector('[data-head-left]').textContent = data.headLeft;
    el.querySelector('[data-head-right]').textContent = data.headRight;
    const scroll = el.querySelector('[data-page-scroll]');
    scroll.innerHTML = data.html;
    scroll.scrollTop = 0;
    el.querySelector('[data-foot-left]').textContent = data.footLeft;
    el.querySelector('[data-foot-right]').textContent = data.footRight;
  }

  function updatePageAffordances() {
    if (!theater || !activeBook) return;
    const openBookEl = theater.querySelector('.lp-open-book');
    if (!openBookEl) return;
    const leftEl = openBookEl.querySelector('.lp-page-left');
    const rightEl = openBookEl.querySelector('.lp-page-right');
    const backOk = canTurnBackward();
    const fwdOk = canTurnForward();
    if (leftEl) {
      leftEl.dataset.canPrev = String(backOk);
      leftEl.title = backOk ? 'Click left page to turn backward' : 'First spread of book';
      leftEl.setAttribute('aria-disabled', String(!backOk));
    }
    if (rightEl) {
      rightEl.dataset.canNext = String(fwdOk);
      rightEl.title = fwdOk ? 'Click right page to turn forward' : 'Final page reached';
      rightEl.setAttribute('aria-disabled', String(!fwdOk));
    }
  }

  function updateReaderChrome() {
    if (!theater || !activeBook) return;
    const progress = window.libraryStorage.getBookProgress(activeBook.id, totalPages);
    const pageData = window.libraryContentEngine.getPage(activeBook, currentPage);
    const isBookmarked = progress.bookmarks.some((b) => b.pageNumber === currentPage);

    const subtitleEl = theater.querySelector('[data-reader-chapter]');
    if (subtitleEl) {
      subtitleEl.textContent = `${activeBook.authorNames} · ${pageData.chapterTitle}`;
    }

    const indicator = theater.querySelector('[data-page-indicator]');
    if (indicator) indicator.textContent = `PAGE ${currentPage} / ${totalPages}`;

    const jumpInput = theater.querySelector('[data-jump-input]');
    if (jumpInput) {
      jumpInput.max = String(totalPages);
      jumpInput.value = String(currentPage);
    }

    const progFill = theater.querySelector('[data-progress-fill]');
    if (progFill) progFill.style.width = progress.percent + '%';

    const progText = theater.querySelector('[data-progress-text]');
    if (progText) progText.textContent = `${progress.percent}% read`;

    const bmBtn = theater.querySelector('[data-toggle-bookmark]');
    if (bmBtn) {
      bmBtn.setAttribute('aria-pressed', String(isBookmarked));
      bmBtn.textContent = isBookmarked ? '★' : '☆';
      bmBtn.title = isBookmarked ? 'Remove bookmark on this page' : 'Bookmark this page';
    }

    const bmListBtn = theater.querySelector('[data-toggle-drawer="bookmarks"]');
    if (bmListBtn) {
      bmListBtn.textContent = `Bookmarks (${progress.bookmarks.length})`;
      bmListBtn.setAttribute('aria-pressed', String(drawerMode === 'bookmarks'));
    }

    const tocBtn = theater.querySelector('[data-toggle-drawer="toc"]');
    if (tocBtn) tocBtn.setAttribute('aria-pressed', String(drawerMode === 'toc'));

    updatePageAffordances();
    renderDrawer();
    if (typeof onProgressChange === 'function') onProgressChange(activeBook.id);
  }

  function renderBookSpread() {
    if (!theater || !activeBook) return;
    const openBookEl = theater.querySelector('.lp-open-book');
    if (!openBookEl) return;
    const layout = effectiveLayout();
    openBookEl.dataset.layout = layout;
    const { left, right } = spreadPagesFor(currentPage, layout);
    const leftEl = openBookEl.querySelector('.lp-page-left');
    const rightEl = openBookEl.querySelector('.lp-page-right');

    renderPageSlot(leftEl, activeBook, left, currentPage === left);
    renderPageSlot(rightEl, activeBook, right, currentPage === right);
    updateReaderChrome();
  }

  function renderDrawer() {
    const drawer = theater?.querySelector('[data-reader-drawer]');
    if (!drawer || !activeBook) return;
    if (!drawerMode) {
      drawer.hidden = true;
      return;
    }
    drawer.hidden = false;
    const titleEl = drawer.querySelector('[data-drawer-title]');
    const bodyEl = drawer.querySelector('[data-drawer-body]');

    if (drawerMode === 'toc') {
      titleEl.textContent = 'Table of Contents';
      const chapters = activeBook.chapters || [];
      bodyEl.innerHTML = chapters.map((ch) => {
        const isCurrent = currentPage >= ch.startPage && currentPage <= ch.endPage;
        return `<button type="button" class="lp-toc-item" data-goto-page="${ch.startPage}" aria-current="${isCurrent}">
          <span><span class="lp-toc-num">Chapter ${ch.number}</span><span class="lp-toc-title">${esc(ch.title)}</span></span>
          <span class="lp-toc-pages">pp. ${ch.startPage}–${ch.endPage}</span>
        </button>`;
      }).join('');
    } else if (drawerMode === 'bookmarks') {
      titleEl.textContent = 'Saved Bookmarks';
      const progress = window.libraryStorage.getBookProgress(activeBook.id, totalPages);
      if (!progress.bookmarks.length) {
        bodyEl.innerHTML = `<p style="font-size:.9rem;color:#536057;">No bookmarks saved for this book yet. Click the star icon while reading any page to save it here.</p>`;
      } else {
        bodyEl.innerHTML = progress.bookmarks.map((bm) => `
          <div class="lp-bm-row">
            <button type="button" class="lp-bm-item" data-goto-page="${bm.pageNumber}">
              <span><span class="lp-toc-num">Page ${bm.pageNumber}</span><span class="lp-toc-title">${esc(bm.label)}</span></span>
              <span class="lp-toc-pages">Jump →</span>
            </button>
            <button type="button" class="lp-bm-remove" data-remove-bookmark="${bm.pageNumber}" aria-label="Remove bookmark on page ${bm.pageNumber}">×</button>
          </div>
        `).join('');
      }
    }
  }

  async function goToPage(targetPage, { animate = true, direction = 0 } = {}) {
    if (!activeBook || isFlipping || isClosing) return;
    const next = Math.min(totalPages, Math.max(1, Math.round(Number(targetPage) || 1)));
    if (next === currentPage && theater.querySelector('.lp-reader-shell')?.dataset.ready === 'true') {
      updateReaderChrome();
      return;
    }

    const layout = effectiveLayout();
    const prevSpread = spreadPagesFor(currentPage, layout);
    const nextSpread = spreadPagesFor(next, layout);
    const spreadChanged = layout === 'single'
      ? next !== currentPage
      : (prevSpread.left !== nextSpread.left || prevSpread.right !== nextSpread.right);

    const dir = direction || (next > currentPage ? 1 : -1);
    const flipLeaf = theater.querySelector('.lp-flip-leaf');
    const openBookEl = theater.querySelector('.lp-open-book');

    if (animate && spreadChanged && flipLeaf && openBookEl && !reducedMotion.matches) {
      isFlipping = true;
      const frontSlot = flipLeaf.querySelector('.lp-flip-front');
      const backSlot = flipLeaf.querySelector('.lp-flip-back');
      const leftEl = openBookEl.querySelector('.lp-page-left');
      const rightEl = openBookEl.querySelector('.lp-page-right');

      if (layout === 'single') {
        frontSlot.innerHTML = buildFlipFaceMarkup(activeBook, currentPage);
        backSlot.innerHTML = buildFlipFaceMarkup(activeBook, next);
        currentPage = next;
        window.libraryStorage.setLastPage(activeBook.id, currentPage, totalPages);
        renderBookSpread();
      } else if (dir > 0) {
        // Forward turn: leaf starts flat on the right carrying old right page (front),
        // flips leftward revealing new right page underneath, and lands showing new left page (back).
        frontSlot.innerHTML = buildFlipFaceMarkup(activeBook, prevSpread.right ?? currentPage);
        backSlot.innerHTML = buildFlipFaceMarkup(activeBook, nextSpread.left ?? next);
        currentPage = next;
        window.libraryStorage.setLastPage(activeBook.id, currentPage, totalPages);
        renderPageSlot(rightEl, activeBook, nextSpread.right, currentPage === nextSpread.right);
        updateReaderChrome();
      } else {
        // Backward turn: leaf starts flat on the left carrying old left page (back),
        // flips rightward revealing new left page underneath, and lands showing new right page (front).
        frontSlot.innerHTML = buildFlipFaceMarkup(activeBook, nextSpread.right ?? next);
        backSlot.innerHTML = buildFlipFaceMarkup(activeBook, prevSpread.left ?? currentPage);
        currentPage = next;
        window.libraryStorage.setLastPage(activeBook.id, currentPage, totalPages);
        renderPageSlot(leftEl, activeBook, nextSpread.left, currentPage === nextSpread.left);
        updateReaderChrome();
      }

      flipLeaf.dataset.flipping = dir > 0 ? 'forward' : 'backward';
      await wait(layout === 'single' ? 390 : 490);
      if (!activeBook) return;
      delete flipLeaf.dataset.flipping;
      renderBookSpread();
      isFlipping = false;
    } else {
      currentPage = next;
      window.libraryStorage.setLastPage(activeBook.id, currentPage, totalPages);
      renderBookSpread();
    }
  }

  function stepPage(delta) {
    if (!activeBook) return;
    if (delta > 0 && !canTurnForward()) return;
    if (delta < 0 && !canTurnBackward()) return;
    const layout = effectiveLayout();
    if (layout === 'single') {
      goToPage(currentPage + delta, { animate: true, direction: delta > 0 ? 1 : -1 });
      return;
    }
    const spread = spreadPagesFor(currentPage, 'spread');
    if (delta > 0) {
      const nextSpreadStart = spread.left === 0 ? 2 : spread.left + 2;
      if (nextSpreadStart <= totalPages) goToPage(nextSpreadStart, { animate: true, direction: 1 });
      else if (currentPage < totalPages) goToPage(totalPages, { animate: true, direction: 1 });
    } else if (spread.left >= 2) {
      const prevTarget = spread.left === 2 ? 1 : spread.left - 2;
      goToPage(prevTarget, { animate: true, direction: -1 });
    }
  }

  function buildReaderShellHtml(book) {
    return `
      <div class="lp-reader-shell" data-ready="false" style="${paletteStyle(book)}">
        <header class="lp-reader-topbar">
          <div class="lp-reader-titlewrap">
            <div class="lp-reader-titlemeta">
              <strong>${esc(book.title)}</strong>
              <span data-reader-chapter>${esc(book.authorNames)}</span>
            </div>
          </div>
          <div class="lp-reader-meta-pill">
            <span class="lp-page-indicator" data-page-indicator>PAGE 1 / ${totalPages}</span>
            <span class="lp-reader-progress-text" data-progress-text>0% read</span>
          </div>
          <div class="lp-reader-actions">
            <button type="button" class="lp-reader-btn" data-toggle-drawer="toc" aria-pressed="false">Contents</button>
            <button type="button" class="lp-reader-btn" data-toggle-bookmark aria-pressed="false" aria-label="Bookmark page">☆</button>
            <button type="button" class="lp-reader-btn" data-toggle-drawer="bookmarks" aria-pressed="false">Bookmarks (0)</button>
            <form class="lp-reader-jumpgroup" data-jump-form aria-label="Jump to page">
              <label for="lpReaderJumpInput" class="lp-jump-label">p.</label>
              <input id="lpReaderJumpInput" class="lp-reader-jumpinput" data-jump-input type="number" min="1" max="${totalPages}" value="1" aria-label="Page number">
            </form>
            <button type="button" class="lp-reader-close-icon" data-close-reader aria-label="Close book and return to shelf" title="Close book (Esc)">×</button>
          </div>
        </header>

        <div class="lp-reader-desk">
          <div class="lp-open-book" data-layout="${effectiveLayout()}">
            <article class="lp-page lp-page-left" role="region" aria-label="Left page — click to turn backward">
              <header class="lp-page-head"><span data-head-left></span><span data-head-right></span></header>
              <div class="lp-page-scroll" data-page-scroll></div>
              <footer class="lp-page-foot"><span data-foot-left></span><span class="lp-page-num-pill" data-foot-right></span></footer>
            </article>
            <div class="lp-book-gutter" aria-hidden="true"></div>
            <article class="lp-page lp-page-right" role="region" aria-label="Right page — click to turn forward">
              <header class="lp-page-head"><span data-head-left></span><span data-head-right></span></header>
              <div class="lp-page-scroll" data-page-scroll></div>
              <footer class="lp-page-foot"><span data-foot-left></span><span class="lp-page-num-pill" data-foot-right></span></footer>
            </article>
            <div class="lp-flip-leaf" aria-hidden="true">
              <div class="lp-flip-face lp-flip-front"></div>
              <div class="lp-flip-face lp-flip-back"></div>
            </div>
          </div>

          <aside class="lp-reader-drawer" data-reader-drawer hidden aria-label="Reader navigation drawer">
            <div class="lp-reader-drawer-head">
              <h3 data-drawer-title>Table of Contents</h3>
              <button type="button" class="lp-icon-button lp-close" data-close-drawer aria-label="Close drawer">×</button>
            </div>
            <div class="lp-reader-drawer-body" data-drawer-body></div>
          </aside>
        </div>

        <div class="lp-reader-progress-track lp-reader-progress-edge" aria-hidden="true">
          <div class="lp-reader-progress-fill" data-progress-fill></div>
        </div>
      </div>
    `;
  }

  function originMetrics(originRect) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let tx = 0;
    let ty = 0;
    let scale = 0.8;
    if (originRect && originRect.width > 0) {
      tx = Math.round(originRect.left + originRect.width / 2 - vw / 2);
      ty = Math.round(originRect.top + originRect.height / 2 - vh / 2);
      scale = Math.max(0.36, Math.min(1.05, originRect.width / 250));
    }
    return { tx, ty, scale };
  }

  function buildLaunchStageHtml(book, originRect, initialPhase = '') {
    const { tx, ty, scale } = originMetrics(originRect);
    return `
      <div class="lp-launch-stage" data-launch-stage style="${paletteStyle(book)}">
        <div class="lp-launch-book" data-launch-book ${initialPhase ? `data-phase="${initialPhase}"` : ''} style="--lb-tx:${tx}px;--lb-ty:${ty}px;--lb-scale:${scale};">
          <div class="lp-launch-shadow"></div>
          <div class="lp-launch-back"></div>
          <div class="lp-launch-spine"><span>${esc(book.title)}</span></div>
          <div class="lp-launch-fore"></div>
          <div class="lp-launch-top"></div>
          <div class="lp-launch-bottom"></div>
          <div class="lp-launch-pageblock">
            <span>IIST Central Library</span>
            <strong>${esc(book.title)}</strong>
            <em>${esc(book.authorNames || '')}</em>
          </div>
          <div class="lp-launch-cover-hinge">
            <div class="lp-launch-front">${coverArtMarkup(book)}</div>
            <div class="lp-launch-inside"><div class="lp-launch-inside-plate">Ex Libris<br>LibraryPro</div></div>
          </div>
        </div>
      </div>
    `;
  }

  async function open(book, options = {}) {
    if (!book || isClosing) return;
    ensureTheater();

    activeBook = book;
    activeOptions = options;
    totalPages = Math.max(200, Number(book.totalPages) || 240);
    const saved = window.libraryStorage.getBookProgress(book.id, totalPages);
    currentPage = options.startPage ? Math.min(totalPages, Math.max(1, Number(options.startPage))) : saved.lastPage;
    drawerMode = '';
    isFlipping = false;
    isClosing = false;

    triggerElement = options.sourceEl || null;
    if (triggerElement) triggerElement.dataset.opening = 'true';
    savedOriginRect = options.sourceRect || (triggerElement ? triggerElement.getBoundingClientRect() : null);

    const skipAnim = Boolean(options.skipAnimation || reducedMotion.matches);
    theater.innerHTML = (skipAnim ? '' : buildLaunchStageHtml(book, savedOriginRect)) + buildReaderShellHtml(book);
    theater.hidden = false;
    document.body.style.overflow = 'hidden';

    requestAnimationFrame(() => {
      theater.dataset.visible = 'true';
    });

    const shell = theater.querySelector('.lp-reader-shell');
    window.libraryStorage.setLastPage(book.id, currentPage, totalPages);
    renderBookSpread();

    if (!skipAnim) {
      const launchBook = theater.querySelector('[data-launch-book]');
      const launchStage = theater.querySelector('[data-launch-stage]');
      await wait(30);
      if (!activeBook || isClosing) return;
      if (launchBook) launchBook.dataset.phase = 'centered';
      await wait(340);
      if (!activeBook || isClosing) return;
      if (launchBook) launchBook.dataset.phase = 'opening';
      await wait(520);
      if (!activeBook || isClosing) return;
      if (launchStage) launchStage.dataset.fading = 'true';
      if (shell) shell.dataset.ready = 'true';
      await wait(300);
      if (launchStage && launchStage.parentElement) launchStage.remove();
    } else if (shell) {
      shell.dataset.ready = 'true';
    }

    if (typeof activeOptions.onOpenComplete === 'function') {
      activeOptions.onOpenComplete();
    }
    theater.querySelector('[data-close-reader]')?.focus({ preventScroll: true });
  }

  async function close() {
    if (!theater || theater.hidden || isClosing) return;
    isClosing = true;
    isFlipping = false;
    drawerMode = '';

    const closingBook = activeBook;
    const closingEl = triggerElement;
    const closeCb = activeOptions.onCloseComplete;
    const freshRect = closingEl && document.body.contains(closingEl) && closingEl.id !== 'libraryIntroStage'
      ? closingEl.getBoundingClientRect()
      : savedOriginRect;

    const skipAnim = Boolean(activeOptions.skipAnimation || reducedMotion.matches);
    const shell = theater.querySelector('.lp-reader-shell');

    if (!skipAnim && closingBook) {
      if (shell) shell.dataset.ready = 'false';
      theater.insertAdjacentHTML('beforeend', buildLaunchStageHtml(closingBook, freshRect, 'opening'));
      const launchBook = theater.querySelector('[data-launch-book]');
      const launchStage = theater.querySelector('[data-launch-stage]');
      await wait(24);
      if (launchBook) launchBook.dataset.phase = 'centered';
      await wait(360);
      if (launchBook) delete launchBook.dataset.phase;
      await wait(340);
      if (launchStage) launchStage.dataset.fading = 'true';
      theater.dataset.visible = 'false';
      await wait(220);
    }

    theater.dataset.visible = 'false';
    theater.hidden = true;
    theater.innerHTML = '';
    document.body.style.overflow = '';
    if (closingEl) {
      delete closingEl.dataset.opening;
      if (typeof closingEl.focus === 'function') closingEl.focus({ preventScroll: true });
    }
    triggerElement = null;
    savedOriginRect = null;
    activeBook = null;
    activeOptions = {};
    isFlipping = false;
    isClosing = false;
    if (typeof closeCb === 'function') closeCb();
  }

  function handleTheaterClick(event) {
    if (!activeBook || isClosing) return;

    const closeBtn = event.target.closest('[data-close-reader]');
    if (closeBtn || event.target === theater) {
      close();
      return;
    }

    // Center binding must never trigger accidental page turns
    if (event.target.closest('.lp-book-gutter')) return;

    const drawerToggle = event.target.closest('[data-toggle-drawer]');
    if (drawerToggle) {
      const next = drawerToggle.dataset.toggleDrawer;
      drawerMode = drawerMode === next ? '' : next;
      updateReaderChrome();
      return;
    }

    if (event.target.closest('[data-close-drawer]')) {
      drawerMode = '';
      updateReaderChrome();
      return;
    }

    const gotoBtn = event.target.closest('[data-goto-page]');
    if (gotoBtn) {
      drawerMode = '';
      goToPage(Number(gotoBtn.dataset.gotoPage));
      return;
    }

    const removeBm = event.target.closest('[data-remove-bookmark]');
    if (removeBm) {
      const pageNum = Number(removeBm.dataset.removeBookmark);
      window.libraryStorage.toggleBookmark(activeBook.id, pageNum, '', totalPages);
      updateReaderChrome();
      return;
    }

    if (event.target.closest('[data-toggle-bookmark]')) {
      const pageData = window.libraryContentEngine.getPage(activeBook, currentPage);
      window.libraryStorage.toggleBookmark(activeBook.id, currentPage, pageData.chapterTitle, totalPages);
      updateReaderChrome();
      return;
    }

    if (event.target.closest('[data-jump-form]')) return;

    // Click right page -> turn forward; click left page -> turn backward (ignore active text highlight drags)
    if (window.getSelection && String(window.getSelection()).trim().length > 0) return;

    const rightPage = event.target.closest('.lp-page-right');
    if (rightPage) {
      stepPage(1);
      return;
    }

    const leftPage = event.target.closest('.lp-page-left');
    if (leftPage) {
      stepPage(-1);
    }
  }

  async function handleTheaterChange(event) {
    const fileInput = event.target.closest('[data-import-edition]');
    if (!fileInput || !activeBook || !fileInput.files?.[0]) return;
    const file = fileInput.files[0];
    try {
      const text = await file.text();
      const parsed = window.libraryContentEngine.parseAuthorizedTextToPages(activeBook, text, file.name);
      window.libraryStorage.saveImportedBookContent(activeBook.id, parsed);
      window.libraryContentEngine.clearCacheForBook(activeBook.id);
      totalPages = Math.max(200, parsed.pages.length);
      await goToPage(1, { animate: false });
    } catch {} finally {
      fileInput.value = '';
    }
  }

  document.addEventListener('submit', (event) => {
    const form = event.target.closest('[data-jump-form]');
    if (!form || !activeBook) return;
    event.preventDefault();
    const input = form.querySelector('[data-jump-input]');
    if (input) goToPage(Number(input.value));
  });

  function handleKeydown(event) {
    if (!activeBook || !theater || theater.hidden || isClosing) return;
    if (event.target && /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) {
      if (event.key === 'Escape') event.target.blur();
      return;
    }
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        if (drawerMode) {
          drawerMode = '';
          updateReaderChrome();
        } else {
          close();
        }
        break;
      case 'ArrowRight':
      case 'PageDown':
        event.preventDefault();
        stepPage(1);
        break;
      case 'ArrowLeft':
      case 'PageUp':
        event.preventDefault();
        stepPage(-1);
        break;
      case 'Home':
        event.preventDefault();
        goToPage(1, { direction: -1 });
        break;
      case 'End':
        event.preventDefault();
        goToPage(totalPages, { direction: 1 });
        break;
      case 'b':
      case 'B': {
        event.preventDefault();
        const pageData = window.libraryContentEngine.getPage(activeBook, currentPage);
        window.libraryStorage.toggleBookmark(activeBook.id, currentPage, pageData.chapterTitle, totalPages);
        updateReaderChrome();
        break;
      }
      case 't':
      case 'T':
        event.preventDefault();
        drawerMode = drawerMode === 'toc' ? '' : 'toc';
        updateReaderChrome();
        break;
    }
  }

  window.libraryReader = {
    open,
    close,
    goToPage,
    setProgressListener(fn) { onProgressChange = fn; },
    isOpen() { return Boolean(activeBook && theater && !theater.hidden); },
    getState() { return activeBook ? { bookId: activeBook.id, currentPage, totalPages } : null; },
  };
})();
