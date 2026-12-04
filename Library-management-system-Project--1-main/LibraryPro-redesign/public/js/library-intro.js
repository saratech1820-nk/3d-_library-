(function () {
  'use strict';

  const get = (id) => document.getElementById(id);
  const track = get('libraryIntro');
  const scene = get('libraryIntroScene');
  const stage = get('libraryIntroStage');
  const windows = get('libraryIntroWindow');
  const headlines = get('libraryIntroTitles');
  const titleMask = get('libraryIntroTitleMask');
  const canvas = get('libraryIntroCanvas');
  const fallback = get('libraryIntroFallback');
  const workspace = get('mainAppContainer');
  const phaseLabel = get('libraryIntroPhase');
  const caption = get('libraryIntroCaption');
  const actions = get('libraryIntroButtons');
  const detailsButton = get('libraryIntroDetails');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const palettes = [
    ['#53573b', '#e3ce8b', '#e5e5d8'],
    ['#aa975e', '#392619', '#eddfc6'],
    ['#355b61', '#d1c5a9', '#e4e5d9'],
    ['#75505d', '#ecdcce', '#e9dbdb'],
    ['#aa7d4c', '#39271d', '#eadac8'],
    ['#396383', '#ebeade', '#dfe4e7'],
  ];
  const clamp = (value) => Math.min(1, Math.max(0, value));
  const mix = (a, b, amount) => a + (b - a) * amount;
  const ease = (start, end, value) => {
    const t = clamp((value - start) / (end - start));
    return t * t * (3 - 2 * t);
  };
  const featuredCount = () => Math.min(3, books.length);
  const volumes = () => (books.length === 1 || books.length >= 16) ? books : books.concat(books);
  const shelfStart = () => featuredCount() - .43;
  const shelfStep = .46;
  const worldHeight = 4.72;
  const panelCount = 4;
  const defaultBook = { id: 'library-collection', title: 'IIST Central Library', authorNames: 'LibraryPro', pageCount: 240 };

  let books = [defaultBook];
  let ready = false;
  let loading;
  let renderer;
  let requested = false;
  let active = false;
  let frame = 0;
  let lastTime = 0;
  let current = 0;
  let selected = -1;
  let lastShelf = false;
  let openAmount = 0;
  let openTarget = 0;
  let openingScroll = 0;
  let pageStarted = 0;
  let drag;
  let yawOffset = 0;
  let pitchOffset = 0;
  let hoveredSlot = -1;
  let isOpeningBook = false;
  let hitTargets = [];

  const paletteFor = (index) => {
    const book = books[index % books.length];
    if (book && book.palette) {
      return {
        cover: book.palette.cover,
        ink: book.palette.ink,
        surface: book.palette.mat,
        accent: book.palette.accent,
        spineBand: book.palette.spineBand,
        motif: book.palette.motif,
        variant: index,
      };
    }
    const [cover, ink, surface] = palettes[index % palettes.length];
    return { cover, ink, surface, variant: index % palettes.length };
  };

  for (let i = 0; i < panelCount; i++) {
    const panel = document.createElement('div');
    panel.className = 'lp-intro-panel';
    if (i === panelCount - 1) panel.dataset.shelf = '';
    windows.append(panel);
  }

  function setBooks(titles) {
    books = titles.length ? titles : [defaultBook];
    const scenes = Math.min(3, books.length) + (books.length - 1) * shelfStep + 1.5;
    track.style.setProperty('--intro-screens', scenes);
    headlines.replaceChildren();
    fallback.replaceChildren();
    for (const [index, book] of books.entries()) {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.dataset.introIndex = index;
      choice.textContent = book.title;
      choice.setAttribute('aria-pressed', 'false');
      headlines.append(choice);
    }
    for (const [index, book] of volumes().entries()) {
      const preview = document.createElement('div');
      preview.className = 'lp-intro-volume';
      preview.innerHTML = window.libraryHome.buildBookPreview(book);
      const bookStage = preview.firstElementChild;
      bookStage.removeAttribute('tabindex');
      bookStage.removeAttribute('role');
      bookStage.removeAttribute('aria-label');
      bookStage.querySelector('.lp-title-page').hidden = false;
      const sheet = document.createElement('i');
      sheet.className = 'lp-intro-leaf';
      bookStage.querySelector('.lp-physical-book').append(sheet);
      const { cover, ink } = paletteFor(index % books.length);
      bookStage.style.setProperty('--lp-cover', cover);
      bookStage.style.setProperty('--lp-cover-ink', ink);
      fallback.append(preview);
    }
    selected = -1;
  }

  async function prepare() {
    if (ready || loading) return;
    setBooks(books);
    loading = window.libraryHome.getBooks();
    try {
      const titles = await loading;
      setBooks(titles);
      ready = !!titles.length;
    } finally {
      loading = null;
    }
    if (!renderer && active && ready) {
      try {
        const { createBookScene } = await import('./library-books-3d.js');
        renderer = createBookScene(canvas);
        renderer.setBooks(books, paletteFor);
        scene.dataset.renderer = 'webgl';
        canvas.hidden = false;
        fallback.hidden = true;
      } catch {
        scene.dataset.renderer = 'css';
      }
    }
    schedule();
  }

  function featurePose(index, position) {
    const last = featuredCount() - 1;
    const offset = index - Math.min(position, last + .17);
    if (index >= featuredCount() || Math.abs(offset) > 1.12) return null;
    return {
      x: 0, y: -offset * 4.73 - .04, z: 0,
      yaw: .27 - offset * .45, pitch: .12 - offset * .18, roll: -.13 + offset * .09,
      scale: 1.05 - Math.min(.18, Math.abs(offset) * .17), depth: 1, open: 0, page: 0,
    };
  }

  function shelfPose(index, position, worldWidth) {
    const count = volumes().length;
    const distance = ((index - position + count * 2.5) % count) - count / 2;
    const direction = Math.sign(distance);
    const lift = 1 - ease(0, 1.05, Math.abs(distance));
    const spacing = Math.max(.53, Math.min(.66, (worldWidth - 1.4) / Math.max(6, volumes().length - 2)));
    const narrow = stage.clientWidth < 530;
    const expand = ease(0, 1, Math.abs(distance)) * (narrow ? .38 : .67);
    return {
      x: distance * spacing + direction * expand,
      y: -.21 + lift * .22, z: lift * .9,
      yaw: Math.PI * .49 * (1 - lift) + .09 * lift - direction * (1 - lift) * .035,
      pitch: -.025 + .038 * lift, roll: direction * .012 * (1 - lift),
      scale: 1.06 + .22 * lift, depth: 1 + .12 * (1 - lift), open: 0, page: 0,
    };
  }

  function blendPose(left, right, alpha) {
    if (!right) return left;
    if (!left) left = { ...right, y: -4.7, yaw: Math.PI * .5, z: -.7, scale: .78 };
    const values = {};
    for (const key of Object.keys(right)) values[key] = mix(left[key], right[key], alpha);
    return values;
  }

  function paintFallback(poses, pixelScale) {
    for (const [index, element] of Array.from(fallback.children).entries()) {
      const pose = poses[index];
      element.hidden = !pose;
      if (!pose) continue;
      element.style.transform = 'translate3d(' + pose.x * pixelScale + 'px,' + -pose.y * pixelScale + 'px,0) scale(' + pose.scale + ')';
      element.style.zIndex = String(Math.round(pose.z * 10));
      element.style.setProperty('--lp-book-width', (1.96 * pixelScale) + 'px');
      element.style.setProperty('--intro-yaw', pose.yaw + 'rad');
      element.style.setProperty('--intro-tilt', pose.pitch + 'rad');
      element.style.setProperty('--intro-roll', pose.roll + 'rad');
      element.style.setProperty('--intro-hinge', (-2.96 * pose.open) + 'rad');
      element.style.setProperty('--intro-page-visible', String(pose.open));
      element.style.setProperty('--intro-leaf-turn', (-Math.PI * pose.page) + 'rad');
      element.style.setProperty('--intro-leaf-opacity', pose.page > 0 && pose.page < .995 ? '1' : '0');
    }
  }
  function updateTitles(index, onShelf) {
    if (selected !== index || lastShelf !== onShelf) {
      selected = index;
      lastShelf = onShelf;
      const book = books[index];
      phaseLabel.textContent = onShelf ? '[ LIBRARY SHELF · CLICK ANY BOOK TO OPEN ]' : '[ FEATURED COLLECTION · CLICK BOOK TO READ ]';
      caption.textContent = book.authorNames || '';
      stage.setAttribute('aria-label', `Open ${book.title} by ${book.authorNames || 'IIST'}`);
      for (const [position, title] of Array.from(headlines.children).entries()) {
        title.setAttribute('aria-pressed', String(position === index));
      }
      scene.style.setProperty('--shelf-surface', onShelf ? paletteFor(index).surface : '#e4e3d9');
    }
    const title = headlines.children[index];
    if (title) {
      const centre = title.offsetLeft + title.offsetWidth / 2;
      headlines.style.setProperty('--intro-titles-offset', (titleMask.clientWidth / 2 - centre) + 'px');
    }
  }

  function paint(now) {
    frame = 0;
    if (!active) return;
    const bounds = track.getBoundingClientRect();
    const viewport = scene.offsetHeight || 1;
    const dashboardVisible = bounds.bottom < viewport * .53;
    workspace.inert = !dashboardVisible;
    document.body.classList.toggle('lp-intro-dashboard-visible', dashboardVisible);
    const end = shelfStart() + (books.length - 1) * shelfStep + .53;
    const desired = Math.max(0, Math.min(-bounds.top / viewport, end));
    const delta = lastTime ? Math.min(55, now - lastTime) : 16;
    lastTime = now;
    current = mix(current, desired, 1 - Math.exp(-delta / 105));
    if (Math.abs(current - desired) < .0007) current = desired;
    openAmount = mix(openAmount, openTarget, 1 - Math.exp(-delta / 112));
    if (Math.abs(openAmount - openTarget) < .001) openAmount = openTarget;
    const page = pageStarted ? clamp((now - pageStarted) / 720) : 0;
    if (page >= 1) pageStarted = 0;

    const assembling = ease(shelfStart() - .30, shelfStart() + .22, current);
    const onShelf = assembling > .61;
    const shelfPosition = featuredCount() - 1 + Math.min(books.length - 1, Math.max(0, (current - shelfStart() - .22) / shelfStep));
    const slot = assembling < .6
      ? Math.min(featuredCount() - 1, Math.round(current))
      : Math.round(shelfPosition) % volumes().length;
    const index = slot % books.length;
    const height = Math.max(1, stage.clientHeight);
    const width = Math.max(1, stage.clientWidth);
    const worldWidth = worldHeight * width / height;
    const poses = volumes().map((_book, position) => {
      const a = featurePose(position, current);
      const b = assembling ? shelfPose(position, shelfPosition, worldWidth) : null;
      const pose = blendPose(a, b, assembling);
      if (!pose) return pose;
      if (hoveredSlot === position && !openAmount) {
        pose.z += .14;
        pose.scale *= 1.03;
      }
      if (position !== slot) return pose;
      pose.yaw = mix(pose.yaw + yawOffset, 0, openAmount);
      pose.pitch = mix(pose.pitch + pitchOffset, -.045, openAmount);
      pose.roll *= 1 - openAmount;
      pose.x += .70 * openAmount;
      pose.z += .75 * openAmount;
      pose.scale *= 1 - openAmount * (width < 530 ? .39 : .15);
      pose.open = openAmount;
      pose.page = page;
      return pose;
    });

    for (const [position, panel] of Array.from(windows.children).entries()) {
      const shelfPanel = position === panelCount - 1;
      const distance = position - Math.min(current, featuredCount() - 1 + .17);
      const alpha = shelfPanel ? assembling : position >= featuredCount() ? 0 : (1 - assembling) * (1 - ease(.40, 1.04, Math.abs(distance)));
      panel.style.opacity = String(alpha);
      panel.style.setProperty('--intro-image-y', (shelfPanel ? 0 : distance * height * .52) + 'px');
    }
    const pxScale = height / worldHeight;
    hitTargets = poses.map((pose) => pose ? {
      x: pose.x / worldWidth,
      y: pose.y / worldHeight,
      w: Math.max(46, 1.96 * pose.scale * pxScale * (Math.abs(pose.yaw) > 0.7 ? 0.34 : 1)),
      h: Math.max(120, 3.06 * pose.scale * pxScale),
    } : null);
    updateTitles(index, onShelf);
    actions.hidden = !ready;
    if (renderer) renderer.draw(poses, width, height);
    else paintFallback(poses, height / worldHeight);
    if (!drag) {
      yawOffset *= Math.exp(-delta / 390);
      pitchOffset *= Math.exp(-delta / 390);
    }
    if (desired !== current || openAmount !== openTarget || pageStarted || Math.abs(yawOffset) > .001 || Math.abs(pitchOffset) > .001) schedule();
  }

  function schedule() {
    if (active && !frame) frame = requestAnimationFrame(paint);
  }

  function selectTitle(index) {
    setOpen(0);
    const step = (index - featuredCount() + 1 + books.length) % books.length;
    const travel = !lastShelf && index < featuredCount() ? index : shelfStart() + .22 + step * shelfStep;
    window.scrollTo({ top: track.offsetTop + travel * scene.offsetHeight, behavior: 'smooth' });
  }

  headlines.addEventListener('click', (event) => {
    const title = event.target.closest('[data-intro-index]');
    if (title) selectTitle(Number(title.dataset.introIndex));
  });
  function findHitSlot(clientX, clientY) {
    const area = stage.getBoundingClientRect();
    if (!area.width || !area.height) return { slot: -1, distance: Infinity, rect: null };
    const x = (clientX - area.left) / area.width - .5;
    const y = .5 - (clientY - area.top) / area.height;
    if (Math.abs(y) > .42) return { slot: -1, distance: Infinity, rect: null };
    let closest = -1;
    let distance = Infinity;
    hitTargets.forEach((hit, index) => {
      if (!hit) return;
      const gap = Math.abs(x - hit.x);
      if (gap < distance) { distance = gap; closest = index; }
    });
    const maxGap = lastShelf ? .11 : .24;
    if (closest < 0 || distance > maxGap) return { slot: -1, distance, rect: null };
    const hit = hitTargets[closest];
    const cx = area.left + (hit.x + .5) * area.width;
    const cy = area.top + (.5 - hit.y) * area.height;
    return {
      slot: closest,
      distance,
      rect: { left: cx - hit.w / 2, top: cy - hit.h / 2, width: hit.w, height: hit.h },
    };
  }

  function launchIntroBook(bookIndex, sourceRect) {
    if (!ready || isOpeningBook || !books.length) return;
    const targetBook = books[bookIndex % books.length];
    if (!targetBook || !window.libraryReader) return;
    isOpeningBook = true;
    selected = bookIndex % books.length;
    window.libraryReader.open(targetBook, {
      sourceEl: stage,
      sourceRect,
      onCloseComplete() {
        isOpeningBook = false;
        schedule();
      },
    });
  }

  stage.setAttribute('tabindex', '0');
  stage.setAttribute('role', 'button');
  stage.setAttribute('aria-label', 'Click or press Enter to open featured book');

  stage.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || openTarget || isOpeningBook) return;
    drag = { x: event.clientX, y: event.clientY, yaw: yawOffset, pitch: pitchOffset };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', (event) => {
    if (!drag) {
      const hit = findHitSlot(event.clientX, event.clientY);
      if (hoveredSlot !== hit.slot) {
        hoveredSlot = hit.slot;
        stage.style.cursor = hit.slot >= 0 ? 'pointer' : 'grab';
        schedule();
      }
      return;
    }
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    if (Math.abs(x) + Math.abs(y) < 5 && stage.dataset.dragging !== 'true') return;
    stage.dataset.dragging = 'true';
    yawOffset = drag.yaw + x * .014;
    pitchOffset = Math.max(-.77, Math.min(.77, drag.pitch + y * .010));
    schedule();
  });
  stage.addEventListener('pointerleave', () => {
    if (hoveredSlot !== -1) {
      hoveredSlot = -1;
      schedule();
    }
  });
  stage.addEventListener('pointerup', (event) => {
    if (!drag || stage.dataset.dragging === 'true' || openTarget || isOpeningBook) return;
    const hit = findHitSlot(event.clientX, event.clientY);
    if (hit.slot >= 0) {
      launchIntroBook(hit.slot % books.length, hit.rect);
    } else if (!lastShelf && books[selected]) {
      launchIntroBook(selected, null);
    }
  });
  stage.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (ready && books[selected]) launchIntroBook(selected, null);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      selectTitle((selected + 1) % books.length);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      selectTitle((selected - 1 + books.length) % books.length);
    }
  });
  stage.addEventListener('lostpointercapture', () => {
    drag = null;
    stage.dataset.dragging = 'false';
    schedule();
  });
  function setOpen(next) {
    openTarget = next;
  }
  detailsButton.addEventListener('click', () => {
    if (ready && books[selected]) window.libraryHome.openIntroDetails(books[selected]);
  });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    renderer = null;
    canvas.hidden = true;
    fallback.hidden = false;
    scene.dataset.renderer = 'css';
    schedule();
  });

  window.addEventListener('scroll', () => {
    if (openTarget && Math.abs(-track.getBoundingClientRect().top / (scene.offsetHeight || 1) - openingScroll) > .14) setOpen(0);
    schedule();
  }, { passive: true });
  window.addEventListener('resize', schedule);
  get('libraryIntroSkip').addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    window.addEventListener('hashchange', () => requestAnimationFrame(() => {
      get('pageWorkspace').focus({ preventScroll: true });
    }), { once: true });
  });

  window.libraryIntro = {
    setActive(show) {
      requested = show;
      const changed = active !== (show && !reducedMotion.matches);
      active = show && !reducedMotion.matches;
      track.hidden = !active;
      document.body.classList.toggle('lp-intro-run', active);
      if (active) {
        if (changed) {
          current = 0;
          lastTime = 0;
          setOpen(0);
        }
        prepare();
        schedule();
      } else {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        workspace.inert = false;
        document.body.classList.remove('lp-intro-dashboard-visible');
      }
      return changed;
    },
  };
  reducedMotion.addEventListener('change', () => window.libraryIntro.setActive(requested));
})();
