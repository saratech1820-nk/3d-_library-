(function () {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const home = byId('libraryHome');
  const featuredStage = byId('libraryFeaturedBook');
  const featuredDetails = byId('libraryFeaturedDetails');
  const featureTabs = byId('libraryFeatureTabs');
  const heroBar = byId('libraryHeroBar');
  const featuredCaption = byId('libraryFeaturedCaption');
  const previousBook = byId('libraryPreviousBook');
  const nextBook = byId('libraryNextBook');
  const shelf = byId('libraryShelf');
  const shelfViewControl = byId('libraryShelfView');
  const categoryPills = byId('libraryCategoryPills');
  const shelfNavControls = byId('libraryShelfNavControls');
  const shelfPrevBtn = byId('libraryShelfPrev');
  const shelfNextBtn = byId('libraryShelfNext');
  const status = byId('libraryCatalogStatus');
  const search = byId('libraryCatalogSearch');
  const subject = byId('libraryCatalogSubject');
  const availableOnly = byId('libraryAvailableOnly');
  const bookDialog = byId('libraryBookDialog');
  const tourDialog = byId('libraryTourDialog');
  const tourPlayer = byId('libraryTourPlayer');

  const catalogData = window.libraryCatalogData;
  const chapterSource = {
    grand: '/videos/grand_library_intro.mp4',
    book: '/videos/book_opening_intro.mp4',
  };
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const html = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => entities[character]);
  const available = (book) => Number(book.availableCopies) || 0;
  const categoriesFor = (book) => {
    if (book.categoryCode) return [book.categoryCode];
    return String(book.categoryCodes ?? '').split(/[\s,;|]+/).filter(Boolean);
  };
  const subjectName = (code) => (catalogData ? catalogData.categoryName(code) : code);
  const inventoryLink = (book) => '#inventory?shelf=' + encodeURIComponent(book.primaryShelf || '');
  const textValue = (value) => String(value ?? '');

  let books = catalogData ? catalogData.BOOKS.slice() : [];
  let featured = books.slice(0, 5);
  let featureIndex = 0;
  let selectedBookId = books[0]?.id || '';
  let view = 'shelf'; // 'shelf' | 'covers' | 'spines' | 'list'
  let request = null;
  let catalogState = books.length ? 'ready' : 'loading';
  let backendSynced = false;
  let isOpeningBook = false;

  function getPalette(book) {
    if (book && book.palette) return book.palette;
    const list = catalogData?.PALETTES || [{ cover: '#233b2e', ink: '#e7d79d', mat: '#e2e5d7', accent: '#b78b4a', spineBand: '#355846', motif: 'concentric' }];
    const idx = Array.from(book?.isbn || book?.id || '0').reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % list.length;
    return list[idx];
  }

  function bookColors(book) {
    const p = getPalette(book);
    return [
      '--lp-cover:' + p.cover,
      '--lp-cover-ink:' + p.ink,
      '--lp-cover-mat:' + p.mat,
      '--lp-cover-accent:' + (p.accent || p.ink),
      '--lp-spine-band:' + (p.spineBand || p.cover),
    ].join(';');
  }

  function motifSvg(book) {
    const p = getPalette(book);
    const motif = p.motif || 'concentric';
    const seed = (Number(book.coverVariant) || 0) % 12;
    const rot = seed * 15;
    if (motif === 'lattice' || motif === 'grid' || motif === 'matrix') {
      return `<svg viewBox="0 0 120 84" class="lp-cover-svg" aria-hidden="true">
        <g transform="translate(60,42) rotate(${rot})">
          <rect x="-32" y="-32" width="64" height="64" fill="none" stroke="currentColor" stroke-width="1"/>
          <rect x="-22" y="-22" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1" transform="rotate(22)"/>
          <rect x="-12" y="-12" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1" transform="rotate(45)"/>
          <circle cx="0" cy="0" r="3" fill="currentColor"/>
        </g>
      </svg>`;
    }
    if (motif === 'astrolabe' || motif === 'orbit' || motif === 'compass' || motif === 'star') {
      return `<svg viewBox="0 0 120 84" class="lp-cover-svg" aria-hidden="true">
        <g transform="translate(60,42)">
          <circle cx="0" cy="0" r="34" fill="none" stroke="currentColor" stroke-width="1"/>
          <circle cx="0" cy="0" r="22" fill="none" stroke="currentColor" stroke-width=".9" stroke-dasharray="3 2"/>
          <ellipse cx="0" cy="0" rx="44" ry="15" fill="none" stroke="currentColor" stroke-width=".9" transform="rotate(${rot})"/>
          <ellipse cx="0" cy="0" rx="44" ry="15" fill="none" stroke="currentColor" stroke-width=".9" transform="rotate(${rot + 60})"/>
          <circle cx="0" cy="0" r="3.5" fill="currentColor"/>
        </g>
      </svg>`;
    }
    if (motif === 'wave' || motif === 'waveform' || motif === 'thermal' || motif === 'bell') {
      return `<svg viewBox="0 0 120 84" class="lp-cover-svg" aria-hidden="true">
        <path d="M10 56 Q 35 ${18 + seed}, 60 42 T 110 28" fill="none" stroke="currentColor" stroke-width="1.2"/>
        <path d="M10 64 Q 35 ${28 + seed}, 60 50 T 110 38" fill="none" stroke="currentColor" stroke-width=".9" opacity=".75"/>
        <path d="M10 44 Q 35 ${12 + seed}, 60 32 T 110 20" fill="none" stroke="currentColor" stroke-width=".8" opacity=".55"/>
        <circle cx="60" cy="42" r="3" fill="currentColor"/>
      </svg>`;
    }
    if (motif === 'neural' || motif === 'graph' || motif === 'nodes' || motif === 'cluster') {
      return `<svg viewBox="0 0 120 84" class="lp-cover-svg" aria-hidden="true">
        <line x1="24" y1="22" x2="60" y2="18" stroke="currentColor" stroke-width=".9"/>
        <line x1="24" y1="22" x2="60" y2="44" stroke="currentColor" stroke-width=".9"/>
        <line x1="24" y1="62" x2="60" y2="44" stroke="currentColor" stroke-width=".9"/>
        <line x1="24" y1="62" x2="60" y2="66" stroke="currentColor" stroke-width=".9"/>
        <line x1="60" y1="18" x2="96" y2="42" stroke="currentColor" stroke-width="1"/>
        <line x1="60" y1="44" x2="96" y2="42" stroke="currentColor" stroke-width="1"/>
        <line x1="60" y1="66" x2="96" y2="42" stroke="currentColor" stroke-width="1"/>
        <circle cx="24" cy="22" r="4" fill="currentColor"/>
        <circle cx="24" cy="62" r="4" fill="currentColor"/>
        <circle cx="60" cy="18" r="4" fill="none" stroke="currentColor" stroke-width="1.2"/>
        <circle cx="60" cy="44" r="4.5" fill="currentColor"/>
        <circle cx="60" cy="66" r="4" fill="none" stroke="currentColor" stroke-width="1.2"/>
        <circle cx="96" cy="42" r="5" fill="currentColor"/>
      </svg>`;
    }
    // Concentric / prism / manifold / default bespoke geometric medallion
    const rings = [0, 1, 2, 3, 4].map((i) =>
      `<ellipse cx="60" cy="42" rx="${42 - i * 4}" ry="${15 + (seed % 5) * 2}" fill="none" stroke="currentColor" stroke-width=".9" transform="rotate(${rot + i * 24} 60 42)"/>`
    ).join('');
    return `<svg viewBox="0 0 120 84" class="lp-cover-svg" aria-hidden="true">${rings}<circle cx="60" cy="42" r="3" fill="currentColor"/></svg>`;
  }

  function jacket(book, className = '') {
    const variant = (Number(book.coverVariant) || 0) % 4;
    const imprint = [book.categoryCode || 'LP', book.publicationYear || ''].filter(Boolean).join(' · ');
    return '<span class="lp-cover ' + className + '" data-pattern="' + variant + '" aria-hidden="true">' +
      '<span class="lp-cover-copy"><span class="lp-cover-imprint">' + html(imprint || 'LibraryPro') + '</span><span class="lp-cover-title">' + html(book.title) + '</span></span>' +
      '<span class="lp-cover-art">' + motifSvg(book) + '</span>' +
      '<span class="lp-cover-author">' + html(book.authorNames) + '</span></span>';
  }

  function bookPreview(book) {
    return '<div class="lp-book-stage" tabindex="0" role="group" aria-label="3D book. Drag or use the arrow keys to rotate." style="' + bookColors(book) + '">' +
      '<div class="lp-book-shadow"></div><div class="lp-physical-book">' +
      '<div class="lp-turning-cover">' + jacket(book, 'lp-front-cover') + '<div class="lp-inside-cover" aria-hidden="true"></div></div>' +
      '<div class="lp-title-page" hidden><span>' + html(book.publisher || 'LibraryPro Collection') + '</span>' +
      '<strong>' + html(book.title) + '</strong><em>' + html(book.authorNames) + '</em></div>' +
      '<div class="lp-back-cover" aria-hidden="true"><span>LibraryPro Collection</span><p>' + html(book.description) + '</p><small>' +
      html(book.isbn && ('ISBN ' + book.isbn)) + '</small></div>' +
      '<div class="lp-book-binding" aria-hidden="true"><span>' + html(book.title) + '</span></div>' +
      '<div class="lp-book-fore-edge" aria-hidden="true"></div><div class="lp-book-top" aria-hidden="true"></div><div class="lp-book-bottom" aria-hidden="true"></div></div></div>';
  }

  function addRotation(stage, onActivate) {
    const book = stage.querySelector('.lp-physical-book');
    let spin = -24;
    let tilt = 8;
    let drag = null;
    const clampTilt = (value) => Math.max(-34, Math.min(34, value));
    const paint = () => {
      book.style.setProperty('--lp-spin', spin + 'deg');
      book.style.setProperty('--lp-tilt', tilt + 'deg');
    };

    if (onActivate) {
      stage.setAttribute('aria-label', 'Featured 3D book. Click or press Enter to open and read, or drag and use arrow keys to rotate.');
    }

    stage.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0 || stage.dataset.open === 'true') return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, spin, tilt, moved: false };
      stage.setPointerCapture(event.pointerId);
    });
    stage.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) >= 6) {
        drag.moved = true;
        stage.dataset.dragging = 'true';
      }
      if (!drag.moved) return;
      spin = drag.spin + dx * .72;
      tilt = clampTilt(drag.tilt - dy * .28);
      paint();
    });
    stage.addEventListener('pointerup', (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const wasClick = !drag.moved && stage.dataset.open !== 'true';
      drag = null;
      stage.dataset.dragging = 'false';
      if (wasClick && typeof onActivate === 'function') {
        onActivate(stage.querySelector('.lp-front-cover') || stage);
      }
    });
    stage.addEventListener('lostpointercapture', () => {
      drag = null;
      stage.dataset.dragging = 'false';
    });
    stage.addEventListener('keydown', (event) => {
      if (stage.dataset.open === 'true') return;
      if ((event.key === 'Enter' || event.key === ' ') && typeof onActivate === 'function') {
        event.preventDefault();
        onActivate(stage.querySelector('.lp-front-cover') || stage);
        return;
      }
      switch (event.key) {
        case 'ArrowLeft': spin -= 28; break;
        case 'ArrowRight': spin += 28; break;
        case 'ArrowUp': tilt = clampTilt(tilt + 8); break;
        case 'ArrowDown': tilt = clampTilt(tilt - 8); break;
        case 'Home': spin = -24; tilt = 8; break;
        default: return;
      }
      event.preventDefault();
      paint();
    });
  }

  function showFeatured(index) {
    const hasFeatures = featured.length > 0;
    heroBar.hidden = !hasFeatures;
    featuredDetails.hidden = !hasFeatures;
    byId('libraryRotateHint').hidden = !hasFeatures;
    if (!hasFeatures) {
      featuredStage.replaceChildren();
      return;
    }
    featureIndex = (index + featured.length) % featured.length;
    const book = featured[featureIndex];
    featuredStage.innerHTML = bookPreview(book);
    addRotation(featuredStage.firstElementChild, (coverEl) => openBookReader(featured[featureIndex], coverEl));
    featuredCaption.textContent = [book.title, book.authorNames].filter(Boolean).join(' · ');
    byId('libraryFeatureIndex').textContent = String(featureIndex + 1).padStart(2, '0') + ' / ' + String(featured.length).padStart(2, '0');
    Array.from(featureTabs.children).forEach((item, position) => item.setAttribute('aria-pressed', String(position === featureIndex)));
    previousBook.disabled = featured.length === 1;
    nextBook.disabled = featured.length === 1;
  }

  function availabilityBadge(book) {
    const count = available(book);
    return '<span class="lp-availability" data-available="' + (count > 0) + '">' + (count > 0 ? count + ' available' : 'Unavailable') + '</span>';
  }

  function progressPill(book) {
    if (!window.libraryStorage) return '';
    const total = Number(book.totalPages || book.pageCount) || 240;
    const prog = window.libraryStorage.getBookProgress(book.id, total);
    if (prog.completed) return '<span class="lp-progress-badge" data-completed="true">Completed</span>';
    if (prog.hasStarted && prog.lastPage > 1) return `<span class="lp-progress-badge">p. ${prog.lastPage} · ${prog.percent}%</span>`;
    return `<span class="lp-progress-badge lp-progress-idle">${total} pp.</span>`;
  }

  function shelfCardMarkup(book) {
    const isSelected = book.id === selectedBookId;
    return `<li style="${bookColors(book)}" data-book-card="${html(book.id)}" data-selected="${isSelected}">
      <button class="lp-shelf-item" type="button" data-open-reader="${html(book.id)}" aria-label="Open and read ${html(book.title)} by ${html(book.authorNames || '')}">
        <span class="lp-shelf-art">${jacket(book)}</span>
        <span class="lp-shelf-meta">
          <span>
            <span class="lp-shelf-title">${html(book.title)}</span>
            <span class="lp-shelf-author">${html(book.authorNames)}</span>
          </span>
          <span class="lp-shelf-signal">${availabilityBadge(book)}${progressPill(book)}</span>
        </span>
      </button>
      <div class="lp-shelf-card-actions">
        <button class="lp-card-action lp-card-details" type="button" data-view-details="${html(book.id)}" aria-label="View details for ${html(book.title)}">View details</button>
      </div>
    </li>`;
  }

  function shelfMarkup(results) {
    if (!results.length) return '';
    if (view === 'list') {
      return '<div class="lp-ledger-scroll" role="region" tabindex="0" aria-label="Catalog results table"><table class="lp-ledger">' +
        '<thead><tr><th scope="col">Title (click to read)</th><th scope="col">Category</th><th scope="col">Shelf position</th><th scope="col">Progress</th><th scope="col">Info</th></tr></thead><tbody>' +
        results.map((book) => `<tr data-book-card="${html(book.id)}">
          <td>
            <button class="lp-text-button" type="button" data-open-reader="${html(book.id)}"><strong>${html(book.title)}</strong></button>
            <span class="lp-ledger-note">${html([book.authorNames, book.edition, book.isbn && ('ISBN ' + book.isbn)].filter(Boolean).join(' · '))}</span>
          </td>
          <td>${html(book.category || subjectName(categoriesFor(book)[0]))}</td>
          <td>${html(book.primaryShelfPosition || book.primaryShelf || 'Unassigned')}</td>
          <td>${progressPill(book)}<br>${availabilityBadge(book)}</td>
          <td class="lp-ledger-actions">
            <button class="lp-card-action lp-card-details" type="button" data-view-details="${html(book.id)}">Details</button>
          </td>
        </tr>`).join('') +
        '</tbody></table></div>';
    }
    if (view === 'spines') {
      return '<ul class="lp-books" data-view="spines">' + results.map((book) =>
        `<li style="${bookColors(book)}" data-book-card="${html(book.id)}" data-selected="${book.id === selectedBookId}">
          <div class="lp-spine-row">
            <button class="lp-shelf-item" type="button" data-open-reader="${html(book.id)}" aria-label="Open and read ${html(book.title)}">
              <span class="lp-shelf-meta">
                <span><span class="lp-shelf-title">${html(book.title)}</span><span class="lp-shelf-author">${html(book.authorNames)} · ${html(book.category || '')}</span></span>
                <span class="lp-shelf-signal"><span class="lp-shelf-code">${html(book.primaryShelf || '')}</span>${progressPill(book)}</span>
              </span>
            </button>
            <button class="lp-spine-details-btn" type="button" data-view-details="${html(book.id)}">Details</button>
          </div>
        </li>`).join('') + '</ul>';
    }
    if (view === 'shelf') {
      return `<div class="lp-shelf-rail-wrap">
        <ul class="lp-books lp-books-rail" id="libraryShelfRail" data-view="shelf" tabindex="0" aria-label="Horizontal book shelf">${results.map(shelfCardMarkup).join('')}</ul>
        <div class="lp-shelf-ledge" aria-hidden="true"></div>
      </div>`;
    }
    return '<ul class="lp-books" data-view="covers">' + results.map(shelfCardMarkup).join('') + '</ul>';
  }

  function matchesSearch(book, query) {
    if (!query) return true;
    const barcodeFields = (book.copies || []).map((copy) => copy.barcode);
    const cat = book.category || subjectName(categoriesFor(book)[0]);
    const fields = [book.title, book.authorNames, cat, book.categoryCode, book.publisher, book.isbn, book.primaryShelf, book.primaryShelfPosition, ...barcodeFields];
    if (fields.some((field) => textValue(field).toLowerCase().includes(query))) return true;
    const normalizedIsbn = query.replace(/[^0-9x]/g, '');
    return Boolean(normalizedIsbn && /^[0-9x\s-]+$/.test(query) && textValue(book.isbn).toLowerCase().replace(/[^0-9x]/g, '').includes(normalizedIsbn));
  }

  function renderCategoryPills() {
    if (!categoryPills) return;
    const cats = catalogData?.CATEGORIES || [];
    const activeCode = subject.value;
    const totalCount = books.length;
    const buttons = [
      `<button type="button" class="lp-cat-pill" data-cat-filter="" aria-pressed="${activeCode === ''}">All (${totalCount})</button>`,
      ...cats.map((cat) => {
        const count = books.filter((b) => categoriesFor(b).includes(cat.code)).length;
        return `<button type="button" class="lp-cat-pill" data-cat-filter="${html(cat.code)}" aria-pressed="${activeCode === cat.code}">${html(cat.name)} (${count})</button>`;
      }),
    ];
    categoryPills.innerHTML = buttons.join('');
  }

  function renderShelf() {
    const query = search.value.trim().toLowerCase();
    const results = books.filter((book) => matchesSearch(book, query)
      && (!subject.value || categoriesFor(book).includes(subject.value))
      && (!availableOnly.checked || available(book) > 0));

    renderCategoryPills();
    if (shelfNavControls) shelfNavControls.hidden = !(view === 'shelf' && results.length > 0);

    if (catalogState === 'loading' && !books.length) {
      status.textContent = 'Loading the library catalog…';
      return;
    }
    status.textContent = results.length + ' of ' + books.length + (books.length === 1 ? ' title' : ' titles') +
      (view === 'shelf' && results.length ? ' · Click any book to open & read, or scroll horizontally' : '');
    shelf.innerHTML = results.length ? shelfMarkup(results) : (
      '<div class="lp-empty"><p>' + (books.length ? 'No titles match your search.' : 'There are no titles in the catalog yet.') +
      '</p>' + (books.length ? '<button class="lp-text-button" type="button" data-clear-filters>Clear filters</button>' : '') + '</div>'
    );
  }

  function populateSubjects() {
    const categoryCodes = Array.from(new Set(books.flatMap(categoriesFor)));
    const selection = subject.value;
    subject.replaceChildren(
      new Option('All categories (' + books.length + ')', ''),
      ...categoryCodes.map((code) => new Option(subjectName(code), code))
    );
    if (categoryCodes.includes(selection)) subject.value = selection;
  }

  function applyCatalog(nextBooks) {
    books = nextBooks;
    if (!books.some((b) => b.id === selectedBookId)) {
      selectedBookId = books[0]?.id || '';
    }
    const currentId = featured[featureIndex]?.id;
    featured = books.slice(0, Math.min(5, books.length));
    featureTabs.innerHTML = featured.map((book, index) =>
      '<button type="button" data-feature-index="' + index + '" aria-label="Feature ' + html(book.title) + '"></button>'
    ).join('');
    showFeatured(Math.max(0, featured.findIndex((book) => book.id === currentId)));
    populateSubjects();
    catalogState = 'ready';
    renderShelf();
  }

  async function fetchCatalog() {
    if (request) return request;
    if (!books.length) {
      catalogState = 'loading';
      renderShelf();
    } else if (!backendSynced) {
      applyCatalog(books);
    }
    request = (async () => {
      try {
        const response = await fetch('/api/v1/books?limit=100');
        if (!response.ok) throw new Error('Could not load catalog');
        const payload = await response.json();
        if (!Array.isArray(payload.data)) throw new Error('Invalid catalog response');
        backendSynced = true;
        const merged = catalogData ? catalogData.mergeWithApiBooks(payload.data) : payload.data;
        applyCatalog(merged);
      } catch {
        // Fallback smoothly to local curated 31-book catalog
        if (catalogData && !books.length) applyCatalog(catalogData.BOOKS.slice());
        else renderShelf();
      } finally {
        request = null;
      }
    })();
    return request;
  }

  function openBookReader(book, sourceEl, startPage, extra = {}) {
    if (!book || isOpeningBook) return;
    isOpeningBook = true;
    selectedBookId = book.id;
    shelf.querySelectorAll('[data-book-card]').forEach((el) => {
      el.dataset.selected = String(el.dataset.bookCard === selectedBookId);
    });
    const shelfList = shelf.querySelector('.lp-books');
    if (shelfList) shelfList.dataset.transitioning = 'true';
    if (bookDialog.open) bookDialog.close();
    if (window.libraryReader) {
      window.libraryReader.open(book, {
        sourceEl,
        startPage,
        sourceRect: extra.sourceRect || null,
        onOpenComplete() {
          isOpeningBook = false;
          if (shelfList) delete shelfList.dataset.transitioning;
        },
        onCloseComplete() {
          isOpeningBook = false;
          if (shelfList) delete shelfList.dataset.transitioning;
          renderShelf();
          if (typeof extra.onCloseComplete === 'function') extra.onCloseComplete();
        },
      });
    } else {
      isOpeningBook = false;
      if (shelfList) delete shelfList.dataset.transitioning;
    }
  }

  function openBook(book) {
    if (!book) return;
    selectedBookId = book.id;
    const total = Number(book.totalPages || book.pageCount) || 240;
    const prog = window.libraryStorage ? window.libraryStorage.getBookProgress(book.id, total) : { hasStarted: false, lastPage: 1, percent: 0, bookmarks: [], completed: false };
    const metadata = [
      ['ISBN', book.isbn],
      ['Publisher', book.publisher],
      ['Edition', book.edition],
      ['Total pages', total.toLocaleString() + ' pp.'],
      ['Language', book.language || 'English'],
      ['Publication year', Number(book.publicationYear) > 0 ? book.publicationYear : ''],
    ].filter(([, value]) => value);
    const copies = Array.isArray(book.copies) ? book.copies : [];
    const category = book.category || subjectName(categoriesFor(book)[0]);
    const chapters = Array.isArray(book.chapters) ? book.chapters : [];

    const readCtaLabel = prog.hasStarted && prog.lastPage > 1
      ? `Resume Reading (Page ${prog.lastPage})`
      : 'Open Book';

    bookDialog.innerHTML = '<div class="lp-detail-surface"><header class="lp-detail-bar"><p class="lp-kicker"><span></span> Catalog record</p>' +
      '<button type="button" data-close-book class="lp-icon-button lp-close" aria-label="Close book details">×</button></header>' +
      '<div class="lp-detail-layout"><section class="lp-detail-visual" style="' + bookColors(book) + '" aria-label="Book preview">' +
      bookPreview(book) + '<div class="lp-detail-visual-actions"><button class="lp-button lp-button-outline" type="button" data-open-cover aria-pressed="false">Open cover</button><span data-preview-hint>Drag to rotate</span></div></section>' +
      '<div class="lp-detail-info">' + (category ? '<p class="lp-detail-category">' + html(category) + '</p>' : '') +
      '<h2 id="libraryBookTitle">' + html(book.title) + '</h2>' +
      (book.subtitle ? '<p class="lp-detail-subtitle">' + html(book.subtitle) + '</p>' : '') +
      (book.authorNames ? '<p class="lp-detail-author">By ' + html(book.authorNames) + '</p>' : '') +
      (book.description ? '<p class="lp-detail-description">' + html(book.description) + '</p>' : '') +
      (metadata.length ? '<dl class="lp-book-metadata">' + metadata.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + html(value) + '</dd></div>').join('') + '</dl>' : '') +
      '<div class="lp-location"><div><span class="lp-metadata-label">Shelf &amp; Reading Progress</span><strong>' +
      html(book.primaryShelfPosition || book.primaryShelf || 'Unassigned') + '</strong> · <span>' +
      (prog.completed ? 'Completed (100%)' : prog.hasStarted ? `Page ${prog.lastPage} / ${total} (${prog.percent}%)` : 'Ready to read') +
      '</span></div>' + availabilityBadge(book) + '</div>' +
      '<div class="lp-detail-primary-row">' +
      '<button type="button" class="lp-button lp-button-primary" data-detail-open-reader="' + html(book.id) + '">' + readCtaLabel + '</button>' +
      (book.primaryShelf ? '<a class="lp-button lp-button-outline" href="' + inventoryLink(book) + '">Locate on floor map</a>' : '') +
      '</div>' +
      (chapters.length ? '<details class="lp-book-disclosure" open><summary>Chapters (' + chapters.length + ')</summary><ol class="lp-detail-chapters">' +
        chapters.map((ch) => `<li><button type="button" data-detail-chapter-page="${ch.startPage}" data-detail-book-id="${html(book.id)}"><span>Ch. ${ch.number}: ${html(ch.title)}</span><small>pp. ${ch.startPage}–${ch.endPage}</small></button></li>`).join('') +
        '</ol></details>' : '') +
      (copies.length ? '<details class="lp-book-disclosure"><summary>Physical copies (' + copies.length + ')</summary><ul class="lp-copy-list">' +
        copies.map((copy) => '<li><div><strong>' + html(copy.barcode) + '</strong><small>' + html([copy.accessionNumber, copy.shelfPosition?.positionCode].filter(Boolean).join(' · ')) + '</small></div>' +
          '<div><strong>' + html(textValue(copy.status).toLowerCase()) + '</strong><small>' + html(textValue(copy.condition).toLowerCase()) + ' condition</small></div></li>').join('') +
        '</ul></details>' : '') +
      '</div></div></div>';

    addRotation(bookDialog.querySelector('.lp-book-stage'));
    bookDialog.showModal();
    bookDialog.querySelector('[data-close-book]').focus();
  }

  function setTourChapter(chapter) {
    const source = chapterSource[chapter];
    if (tourPlayer.getAttribute('src') !== source) tourPlayer.src = source;
    tourDialog.querySelectorAll('[data-tour-chapter]').forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.tourChapter === chapter)));
  }

  if (window.libraryReader) {
    window.libraryReader.setProgressListener(() => {
      renderShelf();
    });
  }

  previousBook.addEventListener('click', () => showFeatured(featureIndex - 1));
  nextBook.addEventListener('click', () => showFeatured(featureIndex + 1));
  featuredDetails.addEventListener('click', () => openBook(featured[featureIndex]));
  featureTabs.addEventListener('click', (event) => {
    const button = event.target.closest('[data-feature-index]');
    if (button) showFeatured(Number(button.dataset.featureIndex));
  });
  shelfViewControl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-shelf-view]');
    if (!button) return;
    view = button.dataset.shelfView;
    Array.from(shelfViewControl.children).forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    renderShelf();
  });
  if (categoryPills) {
    categoryPills.addEventListener('click', (event) => {
      const pill = event.target.closest('[data-cat-filter]');
      if (!pill) return;
      subject.value = pill.dataset.catFilter;
      renderShelf();
    });
  }
  if (shelfPrevBtn) {
    shelfPrevBtn.addEventListener('click', () => {
      const rail = byId('libraryShelfRail');
      if (rail) rail.scrollBy({ left: -Math.max(260, rail.clientWidth * 0.72), behavior: 'smooth' });
    });
  }
  if (shelfNextBtn) {
    shelfNextBtn.addEventListener('click', () => {
      const rail = byId('libraryShelfRail');
      if (rail) rail.scrollBy({ left: Math.max(260, rail.clientWidth * 0.72), behavior: 'smooth' });
    });
  }

  search.addEventListener('input', renderShelf);
  subject.addEventListener('change', renderShelf);
  availableOnly.addEventListener('change', renderShelf);

  shelf.addEventListener('click', (event) => {
    const detailsBtn = event.target.closest('[data-view-details]');
    if (detailsBtn) {
      event.stopPropagation();
      const target = books.find((item) => item.id === detailsBtn.dataset.viewDetails);
      if (target) openBook(target);
      return;
    }

    const readerBtn = event.target.closest('[data-open-reader]');
    const cardEl = event.target.closest('[data-book-card]');
    if (readerBtn || cardEl) {
      const bookId = readerBtn?.dataset.openReader || cardEl?.dataset.bookCard;
      const target = books.find((item) => item.id === bookId);
      const coverEl = cardEl?.querySelector('.lp-cover') || readerBtn || cardEl;
      if (target) openBookReader(target, coverEl);
      return;
    }

    if (event.target.closest('[data-retry-catalog]')) fetchCatalog();
    if (event.target.closest('[data-clear-filters]')) {
      search.value = '';
      subject.value = '';
      availableOnly.checked = false;
      renderShelf();
      search.focus();
    }
  });

  bookDialog.addEventListener('click', (event) => {
    if (event.target === bookDialog || event.target.closest('[data-close-book]')) bookDialog.close();

    const openReaderBtn = event.target.closest('[data-detail-open-reader]');
    if (openReaderBtn) {
      const target = books.find((item) => item.id === openReaderBtn.dataset.detailOpenReader);
      const coverEl = bookDialog.querySelector('.lp-front-cover');
      if (target) openBookReader(target, coverEl);
      return;
    }

    const chBtn = event.target.closest('[data-detail-chapter-page]');
    if (chBtn) {
      const target = books.find((item) => item.id === chBtn.dataset.detailBookId);
      const startPage = Number(chBtn.dataset.detailChapterPage) || 1;
      const coverEl = bookDialog.querySelector('.lp-front-cover');
      if (target) openBookReader(target, coverEl, startPage);
      return;
    }

    const button = event.target.closest('[data-open-cover]');
    if (!button) return;
    const stage = bookDialog.querySelector('.lp-book-stage');
    const isOpen = stage.dataset.open !== 'true';
    stage.dataset.open = isOpen;
    stage.tabIndex = isOpen ? -1 : 0;
    stage.setAttribute('aria-label', isOpen ? 'Open book preview' : '3D book. Drag or use the arrow keys to rotate.');
    stage.querySelector('.lp-title-page').hidden = !isOpen;
    button.setAttribute('aria-pressed', String(isOpen));
    button.textContent = isOpen ? 'Close cover' : 'Open cover';
    bookDialog.querySelector('[data-preview-hint]').textContent = isOpen ? 'Title page' : 'Drag to rotate';
  });

  document.querySelectorAll('[data-library-tour]').forEach((button) => button.addEventListener('click', () => {
    if (!tourPlayer.getAttribute('src')) setTourChapter('grand');
    tourDialog.showModal();
  }));
  tourDialog.addEventListener('click', (event) => {
    if (event.target === tourDialog || event.target.closest('[data-close-tour]')) tourDialog.close();
    const chapter = event.target.closest('[data-tour-chapter]');
    if (chapter) setTourChapter(chapter.dataset.tourChapter);
  });
  tourDialog.addEventListener('close', () => tourPlayer.pause());

  // Initialize featured & shelf right away with the curated 31-book catalog
  if (books.length) applyCatalog(books);

  window.libraryHome = {
    buildBookPreview: bookPreview,
    buildBookJacket: jacket,
    openIntroDetails: openBook,
    openBookReader,
    bookColors,
    async getBooks() {
      if (!backendSynced) await fetchCatalog();
      return books;
    },
    show(section, refresh) {
      home.hidden = false;
      byId('libraryHomeLink')?.removeAttribute('aria-current');
      byId('libraryCollectionLink')?.removeAttribute('aria-current');
      if (section === 'collection') byId('libraryCollectionLink')?.setAttribute('aria-current', 'page');
      else byId('libraryHomeLink')?.setAttribute('aria-current', 'page');
      if (refresh || !backendSynced) fetchCatalog();
      else renderShelf();
    },
    hide() {
      home.hidden = true;
      if (bookDialog.open) bookDialog.close();
    },
  };
})();
