(function () {
  'use strict';

  const pageCache = new Map();
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => entities[ch]);

  const PASS_FOCUS = [
    'conceptual motivation and core definitions',
    'formal invariants and boundary behavior',
    'worked execution and quantitative scaling',
    'structural tradeoffs and alternative models',
    'diagnostic verification and corner cases',
    'system-level synthesis and cross-chapter ties',
    'seminar review and applied problem framing',
  ];

  const LENSES = [
    {
      role: 'Foundational Theory',
      subtitle: 'Conceptual Mechanics & Invariants',
      lead: (ctx) => `In Section ${ctx.secCode} (p. ${ctx.page}) of ${ctx.bookTitle}, examining ${ctx.topic} through ${ctx.passFocus} establishes the formal boundaries governing how ${ctx.subjectDomain} systems behave under realistic academic constraints.`,
      analysis: (ctx) => `Rather than treating ${ctx.topic} as an isolated rule on page ${ctx.page}, ${ctx.author} relates it directly to ${ctx.nextTopic} within ${ctx.chapterTitle}, clarifying why early assumptions about state and cost govern downstream stability.`,
      exampleTitle: 'Analytical Observation',
      exampleBody: (ctx) => `Consider a canonical instance of ${ctx.topic} on shelf unit ${ctx.shelf} (§${ctx.secCode}): when input scale grows by a factor of ${ctx.stepCount}, the invariant "${ctx.formula}" constrains both upper-bound resource usage and consistency.`,
    },
    {
      role: 'Formal Specification',
      subtitle: 'Definitions, Contracts & Axioms',
      lead: (ctx) => `Section ${ctx.secCode} (p. ${ctx.page}) presents a rigorous specification of ${ctx.topic} focused on ${ctx.passFocus}, separating observable guarantees from internal implementation choices within ${ctx.chapterTitle}.`,
      analysis: (ctx) => `By expressing ${ctx.topic} through explicit preconditions on page ${ctx.page} of ${ctx.bookTitle}, readers eliminate ambiguity between ${ctx.prevTopic} and ${ctx.nextTopic}, ensuring deterministic behavior across edge boundaries.`,
      exampleTitle: 'Canonical Notation & Rule',
      exampleBody: (ctx) => `Formal signature applied in Section ${ctx.secCode}: ${ctx.formula}. Every valid transition preserves the Chapter ${ctx.chNum} invariant.`,
    },
    {
      role: 'Worked Walkthrough',
      subtitle: 'Step-by-Step Derivation & Trace',
      lead: (ctx) => `Walking through Section ${ctx.secCode} (p. ${ctx.page}) of ${ctx.bookTitle} highlights ${ctx.topic} via ${ctx.passFocus}, showing how abstract principles translate into measurable execution.`,
      analysis: (ctx) => `Notice during step ${ctx.stepCount} of the ${ctx.topic} derivation on page ${ctx.page} how intermediate updates interact with ${ctx.prevTopic}; skipping verification here is a primary source of subtle errors in ${ctx.category}.`,
      exampleTitle: 'Worked Trace',
      exampleBody: (ctx) => `Step 1 (§${ctx.secCode}): Initialize parameters for ${ctx.topic}. Step 2: Evaluate transition criterion (${ctx.formula}). Step 3: Reconcile boundary state with ${ctx.nextTopic}.`,
    },
    {
      role: 'Structural Comparison',
      subtitle: 'Tradeoffs & Design Alternatives',
      lead: (ctx) => `Section ${ctx.secCode} (p. ${ctx.page}) compares design approaches for ${ctx.topic} around ${ctx.passFocus}, weighing asymptotic efficiency, memory footprint, and clarity against the goals of ${ctx.chapterTitle}.`,
      analysis: (ctx) => `While baseline formulations in ${ctx.bookTitle} prioritize immediate clarity, refined strategies on page ${ctx.page} pairing ${ctx.topic} with ${ctx.nextTopic} eliminate worst-case bottlenecks without sacrificing maintainability.`,
      exampleTitle: 'Comparative Decision Matrix',
      exampleBody: (ctx) => `Baseline favors simplicity for small inputs (§${ctx.secCode}); the structured variant centered on ${ctx.topic} leverages "${ctx.formula}" to sustain predictable scaling.`,
    },
    {
      role: 'Diagnostics & Edge Cases',
      subtitle: 'Failure Modes, Bounds & Verification',
      lead: (ctx) => `Mastering ${ctx.topic} in Section ${ctx.secCode} (p. ${ctx.page}) centers on ${ctx.passFocus}, anticipating degenerate inputs, boundary conditions, and numerical or logical failure modes before deployment.`,
      analysis: (ctx) => `Across ${ctx.bookTitle}, stress-testing ${ctx.topic} at page ${ctx.page} against sparse or adversarial inputs exposes subtle coupling with ${ctx.prevTopic} that standard happy-paths conceal.`,
      exampleTitle: 'Boundary Check',
      exampleBody: (ctx) => `Verify empty, singleton, and maximum-capacity states (§${ctx.secCode}) against ${ctx.formula}; confirm invariant preservation before advancing to ${ctx.nextTopic}.`,
    },
    {
      role: 'Applied Synthesis',
      subtitle: 'Integration Across Subsystems',
      lead: (ctx) => `In Section ${ctx.secCode} (p. ${ctx.page}) of ${ctx.bookTitle}, ${ctx.topic} is examined through ${ctx.passFocus}, bridging ${ctx.prevTopic} with higher-level orchestration in ${ctx.chapterTitle}.`,
      analysis: (ctx) => `Coordinating interfaces around ${ctx.topic} at page ${ctx.page} minimizes coupling across ${ctx.category} modules, reflecting the editorial discipline championed by ${ctx.author}.`,
      exampleTitle: 'Architectural Integration Note',
      exampleBody: (ctx) => `Bind ${ctx.topic} (§${ctx.secCode}) to an explicit abstraction boundary, expose telemetry aligned with "${ctx.formula}", and document assumptions for maintainers.`,
    },
  ];

  function buildSvgDiagram(type, ctx) {
    const labelA = esc(ctx.topic.slice(0, 22));
    const labelB = esc(ctx.nextTopic.slice(0, 22));
    const labelC = esc(('Ch. ' + ctx.chNum + ' · ' + ctx.secCode).slice(0, 24));
    const accent = esc(ctx.accent || '#876537');
    const ink = '#202a24';

    if (type === 'tree') {
      return `<svg viewBox="0 0 360 132" class="lp-page-svg" role="img" aria-label="Hierarchical structure diagram for ${labelA}">
        <line x1="180" y1="24" x2="96" y2="66" stroke="${ink}" stroke-width="1.3"/>
        <line x1="180" y1="24" x2="264" y2="66" stroke="${ink}" stroke-width="1.3"/>
        <line x1="96" y1="66" x2="54" y2="106" stroke="${ink}" stroke-width="1.1"/>
        <line x1="96" y1="66" x2="138" y2="106" stroke="${ink}" stroke-width="1.1"/>
        <line x1="264" y1="66" x2="222" y2="106" stroke="${ink}" stroke-width="1.1"/>
        <line x1="264" y1="66" x2="306" y2="106" stroke="${ink}" stroke-width="1.1"/>
        <rect x="114" y="10" width="132" height="24" rx="3" fill="#f9f5e6" stroke="${accent}" stroke-width="1.5"/>
        <text x="180" y="26" text-anchor="middle" font-size="9.5" fill="${ink}">${labelA}</text>
        <rect x="40" y="54" width="112" height="22" rx="3" fill="#f9f5e6" stroke="${ink}" stroke-width="1.1"/>
        <text x="96" y="69" text-anchor="middle" font-size="8.5" fill="${ink}">${labelB}</text>
        <rect x="208" y="54" width="112" height="22" rx="3" fill="#f9f5e6" stroke="${ink}" stroke-width="1.1"/>
        <text x="264" y="69" text-anchor="middle" font-size="8.5" fill="${ink}">${labelC}</text>
        <circle cx="54" cy="108" r="9" fill="#ece4cf" stroke="${ink}"/><text x="54" y="111" text-anchor="middle" font-size="8" fill="${ink}">L1</text>
        <circle cx="138" cy="108" r="9" fill="#ece4cf" stroke="${ink}"/><text x="138" y="111" text-anchor="middle" font-size="8" fill="${ink}">L2</text>
        <circle cx="222" cy="108" r="9" fill="#ece4cf" stroke="${ink}"/><text x="222" y="111" text-anchor="middle" font-size="8" fill="${ink}">R1</text>
        <circle cx="306" cy="108" r="9" fill="#ece4cf" stroke="${ink}"/><text x="306" y="111" text-anchor="middle" font-size="8" fill="${ink}">R2</text>
      </svg>`;
    }

    if (type === 'graph' || type === 'neural') {
      return `<svg viewBox="0 0 360 132" class="lp-page-svg" role="img" aria-label="Network graph diagram for ${labelA}">
        <line x1="64" y1="36" x2="180" y2="28" stroke="${ink}" stroke-width="1.1"/>
        <line x1="64" y1="36" x2="180" y2="68" stroke="${ink}" stroke-width="1.1"/>
        <line x1="64" y1="96" x2="180" y2="68" stroke="${ink}" stroke-width="1.1"/>
        <line x1="64" y1="96" x2="180" y2="104" stroke="${ink}" stroke-width="1.1"/>
        <line x1="180" y1="28" x2="294" y2="66" stroke="${accent}" stroke-width="1.4"/>
        <line x1="180" y1="68" x2="294" y2="66" stroke="${accent}" stroke-width="1.4"/>
        <line x1="180" y1="104" x2="294" y2="66" stroke="${accent}" stroke-width="1.4"/>
        <circle cx="64" cy="36" r="14" fill="#f9f5e6" stroke="${ink}" stroke-width="1.2"/><text x="64" y="39" text-anchor="middle" font-size="8.5" fill="${ink}">x₁</text>
        <circle cx="64" cy="96" r="14" fill="#f9f5e6" stroke="${ink}" stroke-width="1.2"/><text x="64" y="99" text-anchor="middle" font-size="8.5" fill="${ink}">x₂</text>
        <circle cx="180" cy="28" r="13" fill="#efe7d1" stroke="${accent}" stroke-width="1.3"/><text x="180" y="31" text-anchor="middle" font-size="8" fill="${ink}">h₁</text>
        <circle cx="180" cy="68" r="13" fill="#efe7d1" stroke="${accent}" stroke-width="1.3"/><text x="180" y="71" text-anchor="middle" font-size="8" fill="${ink}">h₂</text>
        <circle cx="180" cy="104" r="13" fill="#efe7d1" stroke="${accent}" stroke-width="1.3"/><text x="180" y="107" text-anchor="middle" font-size="8" fill="${ink}">h₃</text>
        <rect x="242" y="50" width="104" height="32" rx="4" fill="#f9f5e6" stroke="${accent}" stroke-width="1.4"/>
        <text x="294" y="65" text-anchor="middle" font-size="8" fill="${ink}">${labelA}</text>
        <text x="294" y="76" text-anchor="middle" font-size="7" fill="#536057">${labelC}</text>
      </svg>`;
    }

    if (type === 'waveform') {
      return `<svg viewBox="0 0 360 132" class="lp-page-svg" role="img" aria-label="Analytical curve diagram for ${labelA}">
        <line x1="36" y1="108" x2="338" y2="108" stroke="${ink}" stroke-width="1.2"/>
        <line x1="36" y1="18" x2="36" y2="108" stroke="${ink}" stroke-width="1.2"/>
        <path d="M 36 102 Q 115 96, 175 62 T 325 22" fill="none" stroke="${accent}" stroke-width="2"/>
        <path d="M 36 98 C 110 88, 210 74, 325 56" fill="none" stroke="${ink}" stroke-width="1.2" stroke-dasharray="4 3"/>
        <circle cx="175" cy="62" r="3.5" fill="${accent}"/>
        <text x="184" y="57" font-size="8.5" fill="${ink}">${labelA}</text>
        <text x="248" y="88" font-size="8" fill="#536057">${labelB}</text>
        <text x="330" y="121" text-anchor="end" font-size="8" fill="#536057">${labelC}</text>
      </svg>`;
    }

    if (type === 'matrix') {
      return `<svg viewBox="0 0 360 132" class="lp-page-svg" role="img" aria-label="Structured matrix diagram for ${labelA}">
        <rect x="34" y="20" width="136" height="84" fill="#f9f5e6" stroke="${ink}" stroke-width="1.2"/>
        <line x1="34" y1="48" x2="170" y2="48" stroke="${ink}" stroke-width="0.9"/>
        <line x1="34" y1="76" x2="170" y2="76" stroke="${ink}" stroke-width="0.9"/>
        <line x1="79" y1="20" x2="79" y2="104" stroke="${ink}" stroke-width="0.9"/>
        <line x1="124" y1="20" x2="124" y2="104" stroke="${ink}" stroke-width="0.9"/>
        <rect x="79" y="48" width="45" height="28" fill="${accent}" fill-opacity="0.22"/>
        <text x="101" y="65" text-anchor="middle" font-size="8.5" fill="${ink}">M[i,j]</text>
        <path d="M 182 62 L 214 62" stroke="${accent}" stroke-width="1.6"/>
        <polygon points="214,58 222,62 214,66" fill="${accent}"/>
        <rect x="228" y="28" width="108" height="68" rx="3" fill="#efe8d5" stroke="${accent}" stroke-width="1.3"/>
        <text x="282" y="54" text-anchor="middle" font-size="8.5" fill="${ink}">${labelA}</text>
        <text x="282" y="70" text-anchor="middle" font-size="7.5" fill="#536057">${labelB}</text>
        <text x="282" y="84" text-anchor="middle" font-size="7" fill="#536057">${labelC}</text>
      </svg>`;
    }

    // Default: pipeline / architecture
    return `<svg viewBox="0 0 360 132" class="lp-page-svg" role="img" aria-label="System pipeline diagram for ${labelA}">
      <rect x="18" y="40" width="92" height="46" rx="3" fill="#f9f5e6" stroke="${ink}" stroke-width="1.2"/>
      <text x="64" y="60" text-anchor="middle" font-size="8.2" fill="${ink}">Stage I</text>
      <text x="64" y="74" text-anchor="middle" font-size="7.2" fill="#536057">${labelA}</text>
      <line x1="110" y1="63" x2="132" y2="63" stroke="${accent}" stroke-width="1.6"/>
      <polygon points="130,59 138,63 130,67" fill="${accent}"/>
      <rect x="138" y="34" width="96" height="58" rx="3" fill="#efe7d1" stroke="${accent}" stroke-width="1.5"/>
      <text x="186" y="57" text-anchor="middle" font-size="8.5" fill="${ink}">Core Transform</text>
      <text x="186" y="72" text-anchor="middle" font-size="7.2" fill="#536057">${labelC}</text>
      <line x1="234" y1="63" x2="254" y2="63" stroke="${accent}" stroke-width="1.6"/>
      <polygon points="252,59 260,63 252,67" fill="${accent}"/>
      <rect x="260" y="40" width="84" height="46" rx="3" fill="#f9f5e6" stroke="${ink}" stroke-width="1.2"/>
      <text x="302" y="60" text-anchor="middle" font-size="8.2" fill="${ink}">Output</text>
      <text x="302" y="74" text-anchor="middle" font-size="7.2" fill="#536057">${labelB}</text>
    </svg>`;
  }

  function findChapterForPage(book, pageNumber) {
    const chapters = book.chapters || [];
    for (const ch of chapters) {
      if (pageNumber >= ch.startPage && pageNumber <= ch.endPage) return ch;
    }
    return chapters[0] || {
      chapterId: 'ch-1',
      number: 1,
      title: 'Foundations',
      focus: 'Core principles and study methods.',
      keyTopics: ['Core Model', 'Analysis', 'Design', 'Verification'],
      equationOrCode: 'invariant(state) === true',
      diagramType: 'architecture',
      startPage: 1,
      endPage: book.totalPages || 220,
    };
  }

  function getImportedPage(book, pageNumber) {
    if (!window.libraryStorage) return null;
    const imported = window.libraryStorage.getImportedBookContent(book.id);
    if (!imported || !Array.isArray(imported.pages)) return null;
    const record = imported.pages[pageNumber - 1];
    if (!record) return null;
    return {
      pageNumber,
      chapterId: record.chapterId || 'imp-1',
      chapterNumber: record.chapterNumber || 1,
      chapterTitle: record.chapterTitle || imported.sourceName || book.title,
      title: record.title || ('Page ' + pageNumber),
      kind: 'imported',
      sourceNotice: 'Imported Authorized Edition · ' + (imported.sourceName || 'Uploaded Document'),
      blocks: Array.isArray(record.blocks) ? record.blocks : [{ type: 'p', text: String(record.content || '') }],
      diagramHtml: '',
      footnote: 'Authorized document page ' + pageNumber + ' of ' + imported.pages.length + '.',
    };
  }

  function synthesizePage(book, pageNumber) {
    const imported = getImportedPage(book, pageNumber);
    if (imported) return imported;

    const totalPages = Math.max(200, Number(book.totalPages) || 220);
    const page = Math.min(totalPages, Math.max(1, Number(pageNumber) || 1));
    const chapter = findChapterForPage(book, page);
    const topics = chapter.keyTopics && chapter.keyTopics.length ? chapter.keyTopics : ['Core Concept', 'Analysis', 'Implementation', 'Verification'];
    const offset = page - chapter.startPage;
    const topicIdx = offset % topics.length;
    const passIdx = Math.floor(offset / topics.length);
    const topic = topics[topicIdx];
    const prevTopic = topics[(topicIdx - 1 + topics.length) % topics.length];
    const nextTopic = topics[(topicIdx + 1) % topics.length];
    const secCode = chapter.number + '.' + (offset + 1);
    const lens = LENSES[(offset + chapter.number + passIdx) % LENSES.length];

    const ctx = {
      bookTitle: book.title,
      author: book.authorNames || 'IIST Faculty',
      category: book.category || 'Academic Collection',
      subjectDomain: (book.category || 'academic').toLowerCase(),
      shelf: book.primaryShelf || 'FL-01',
      chNum: chapter.number,
      chapterTitle: chapter.title,
      page,
      topic,
      prevTopic,
      nextTopic,
      secCode,
      passFocus: PASS_FOCUS[passIdx % PASS_FOCUS.length],
      stepCount: passIdx + 2,
      formula: chapter.equationOrCode || 'f(x) -> state',
      accent: book.palette?.accent || '#876537',
    };

    // Page 1: Title Plate & Supplementary Notice
    if (page === 1) {
      return {
        pageNumber: 1,
        chapterId: chapter.chapterId,
        chapterNumber: 1,
        chapterTitle: 'Title & Supplementary Edition Notice',
        title: book.title,
        kind: 'frontmatter',
        sourceNotice: 'Original Educational Supplementary Material · Not the Official Copyrighted Text',
        blocks: [
          { type: 'eyebrow', text: (book.publisher || 'IIST Press') + ' · ' + (book.edition || 'Academic Edition') + ' (' + (book.publicationYear || 2023) + ')' },
          { type: 'h2', text: book.title },
          { type: 'subtitle', text: book.subtitle || book.category },
          { type: 'p', text: 'Prepared for the IIST Central Library digital reading room by ' + ctx.author + ' curriculum notes. ' + (book.description || '') },
          { type: 'callout', title: 'Edition & Content Integrity Notice', text: 'This interactive folio provides original educational supplementary material—chapter summaries, structured derivations, diagrams, and self-study exercises—prepared for academic demonstration across ' + totalPages + ' sequential pages. Official licensed PDF/EPUB editions can be imported directly via the Reader Import tool.' },
          { type: 'meta', items: [['ISBN', book.isbn || 'N/A'], ['Category', book.category], ['Shelf Position', book.primaryShelfPosition || book.primaryShelf], ['Pages', totalPages + ' Sequential Pages']] },
        ],
        diagramHtml: '',
        footnote: 'IIST Central Library · Digital Preservation & Study Folio (Page 1).',
      };
    }

    // Page 2: Preface & Chapter Roadmap
    if (page === 2) {
      const chapters = (book.chapters || []).slice(0, 6).map((c) => `Ch. ${c.number} (${c.startPage}–${c.endPage}): ${c.title}`).join(' · ');
      return {
        pageNumber: 2,
        chapterId: chapter.chapterId,
        chapterNumber: 1,
        chapterTitle: 'Preface & Guide to Study',
        title: 'How to Read This Volume',
        kind: 'frontmatter',
        sourceNotice: 'Original Supplementary Edition · Study Guide',
        blocks: [
          { type: 'eyebrow', text: 'Preface & Study Methodology' },
          { type: 'h3', text: 'Scope of ' + book.title },
          { type: 'p', text: `Prepared for upper-division undergraduate and graduate study in ${book.category}, ${book.title} by ${ctx.author} (${book.publisher || 'IIST Press'}, ${book.publicationYear || 2023}) organizes ${book.chapters?.length || 10} progressive chapters spanning ${totalPages} pages. Each chapter pairs formal intuition with diagrams, concrete traces, and verification exercises.` },
          { type: 'p', text: 'Opening sequence preview: ' + chapters + '. Use the Table of Contents drawer at any time to jump directly to any chapter boundary or bookmark key derivations for revision.' },
          { type: 'code', label: 'Primary Analytical Anchor', text: chapter.equationOrCode || 'study(concept) -> verify(invariant)' },
        ],
        diagramHtml: buildSvgDiagram(chapter.diagramType, ctx),
        footnote: 'Preface · Recommended prerequisite background and notation conventions.',
      };
    }

    // Final page: Colophon & Master Revision Summary
    if (page === totalPages) {
      return {
        pageNumber: totalPages,
        chapterId: chapter.chapterId,
        chapterNumber: chapter.number,
        chapterTitle: 'Colophon & Master Index',
        title: 'End of Volume — Completion & Revision Notes',
        kind: 'colophon',
        sourceNotice: 'Original Supplementary Edition · Final Folio',
        blocks: [
          { type: 'eyebrow', text: 'Colophon · Page ' + totalPages + ' of ' + totalPages },
          { type: 'h3', text: 'Volume Completion & Synthesis' },
          { type: 'p', text: 'You have reached the final folio of ' + book.title + ' (' + ctx.author + '). Across ' + (book.chapters?.length || 10) + ' chapters, the syllabus connected foundational definitions in Chapter 1 through advanced synthesis in ' + chapter.title + '.' },
          { type: 'callout', title: 'Next Study Actions', text: 'Mark this book as Completed in the reader toolbar, review your saved page bookmarks before exams, or locate the physical hardcover copy at shelf ' + (book.primaryShelfPosition || book.primaryShelf) + '.' },
          { type: 'p', text: 'Catalog Reference: ' + book.id + ' · ISBN ' + (book.isbn || 'N/A') + ' · IIST Central Library Digital Collection.' },
        ],
        diagramHtml: '',
        footnote: 'Colophon · End of ' + book.title + ' (' + totalPages + ' pages).',
      };
    }

    // Chapter Opener Page
    if (offset === 0 || (chapter.number === 1 && page === 3)) {
      return {
        pageNumber: page,
        chapterId: chapter.chapterId,
        chapterNumber: chapter.number,
        chapterTitle: 'Chapter ' + chapter.number + ': ' + chapter.title,
        title: 'Chapter ' + chapter.number + ' — ' + chapter.title,
        kind: 'chapter-opener',
        sourceNotice: 'Original Supplementary Material · Chapter ' + chapter.number + ' Opening',
        blocks: [
          { type: 'eyebrow', text: 'Chapter ' + chapter.number + ' · Pages ' + chapter.startPage + '–' + chapter.endPage },
          { type: 'h2', text: chapter.title },
          { type: 'p', text: chapter.focus + ' In this chapter of ' + book.title + ', we examine ' + topics.join(', ') + ' through progressive mathematical and practical lenses.' },
          { type: 'callout', title: 'Chapter Learning Objectives', text: '1. Formulate invariants governing ' + topics[0] + '. 2. Analyze interactions between ' + prevTopic + ' and ' + nextTopic + '. 3. Solve the chapter exercises using "' + ctx.formula + '".' },
          { type: 'code', label: 'Key Chapter Expression', text: ctx.formula },
        ],
        diagramHtml: buildSvgDiagram(chapter.diagramType, ctx),
        footnote: 'Chapter ' + chapter.number + ' Opener · ' + book.title,
      };
    }

    // Regular Instructional Pages (100% unique per page via section code, lens, topic cycle, and exercise ID)
    const includeDiagram = offset % 3 === 1;
    const includeExercise = offset % 2 === 0;
    const exerciseId = `${chapter.number}.${offset}-A`;
    const blocks = [
      { type: 'eyebrow', text: `Section ${secCode} · ${lens.role}` },
      { type: 'h3', text: `${secCode} ${topic}: ${lens.subtitle}` },
      { type: 'p', text: lens.lead(ctx) },
      { type: 'p', text: lens.analysis(ctx) },
      { type: 'callout', title: lens.exampleTitle + ' (' + secCode + ')', text: lens.exampleBody(ctx) },
    ];

    if (!includeDiagram) {
      blocks.push({
        type: 'code',
        label: `Reference Expression · §${secCode}`,
        text: `${ctx.formula}   /* ${topic} (${book.categoryCode} p.${page}) */`,
      });
    }

    if (includeExercise) {
      blocks.push({
        type: 'exercise',
        title: `Exercise ${exerciseId}`,
        text: `Given a system modeled under ${chapter.title} on page ${page}, show how altering ${topic} shifts the invariant "${ctx.formula}" relative to ${nextTopic}. Verify both base and boundary cases.`,
      });
    } else {
      blocks.push({
        type: 'p',
        text: `Summary Note §${secCode}: Keep the distinction between ${topic} and ${prevTopic} explicit when transitioning to ${nextTopic} in the pages ahead of ${chapter.title}.`,
      });
    }

    return {
      pageNumber: page,
      chapterId: chapter.chapterId,
      chapterNumber: chapter.number,
      chapterTitle: 'Chapter ' + chapter.number + ': ' + chapter.title,
      title: `${secCode} ${topic}`,
      kind: 'section',
      sourceNotice: 'Original Supplementary Material · ' + book.title,
      blocks,
      diagramHtml: includeDiagram ? buildSvgDiagram(chapter.diagramType, ctx) : '',
      footnote: `${book.title} · Ch. ${chapter.number} (§${secCode}) · Page ${page}`,
    };
  }

  function getPage(book, pageNumber) {
    if (!book) return null;
    const total = Math.max(200, Number(book.totalPages) || 220);
    const page = Math.min(total, Math.max(1, Math.round(Number(pageNumber) || 1)));
    let bookMap = pageCache.get(book.id);
    if (!bookMap) {
      bookMap = new Map();
      pageCache.set(book.id, bookMap);
    }
    if (bookMap.has(page)) return bookMap.get(page);
    const built = synthesizePage(book, page);
    // Keep cache bounded per book (up to 64 pages cached at a time for lazy efficiency)
    if (bookMap.size >= 64) {
      const oldestKey = bookMap.keys().next().value;
      bookMap.delete(oldestKey);
    }
    bookMap.set(page, built);
    return built;
  }

  function clearCacheForBook(bookId) {
    pageCache.delete(bookId);
  }

  // Authorized document importer (TXT / Markdown / JSON) -> splits into >= 200 navigable page records
  function parseAuthorizedTextToPages(book, rawText, fileName) {
    const cleaned = String(rawText || '').replace(/\r\n/g, '\n').trim();
    if (!cleaned) throw new Error('The uploaded file is empty.');

    if (fileName.toLowerCase().endsWith('.json')) {
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed.pages) && parsed.pages.length >= 1) {
        return {
          sourceName: fileName,
          importedAt: new Date().toISOString(),
          pages: parsed.pages.map((p, idx) => ({
            pageNumber: idx + 1,
            chapterId: p.chapterId || 'imp-1',
            chapterNumber: p.chapterNumber || 1,
            chapterTitle: p.chapterTitle || book.title,
            title: p.title || ('Page ' + (idx + 1)),
            blocks: Array.isArray(p.blocks) ? p.blocks : [{ type: 'p', text: String(p.content || p.text || '') }],
          })),
        };
      }
    }

    const paragraphs = cleaned.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    const targetCount = Math.max(200, Number(book.totalPages) || 220);
    const chunkSize = Math.max(1, Math.ceil(paragraphs.length / targetCount));
    const pages = [];
    for (let i = 0; i < paragraphs.length; i += chunkSize) {
      const slice = paragraphs.slice(i, i + chunkSize);
      pages.push({
        pageNumber: pages.length + 1,
        chapterId: 'imp-' + (Math.floor(pages.length / 20) + 1),
        chapterNumber: Math.floor(pages.length / 20) + 1,
        chapterTitle: 'Authorized Edition · Section ' + (Math.floor(pages.length / 20) + 1),
        title: fileName + ' — Page ' + (pages.length + 1),
        blocks: slice.map((text) => ({ type: 'p', text })),
      });
    }
    return {
      sourceName: fileName,
      importedAt: new Date().toISOString(),
      pages,
    };
  }

  function renderPageHtml(pageData) {
    if (!pageData) return '';
    const blocksHtml = pageData.blocks.map((block) => {
      if (block.type === 'eyebrow') return `<p class="lp-pg-eyebrow">${esc(block.text)}</p>`;
      if (block.type === 'h2') return `<h2 class="lp-pg-h2">${esc(block.text)}</h2>`;
      if (block.type === 'h3') return `<h3 class="lp-pg-h3">${esc(block.text)}</h3>`;
      if (block.type === 'subtitle') return `<p class="lp-pg-subtitle">${esc(block.text)}</p>`;
      if (block.type === 'callout') {
        return `<aside class="lp-pg-callout"><strong>${esc(block.title)}</strong><p>${esc(block.text)}</p></aside>`;
      }
      if (block.type === 'exercise') {
        return `<div class="lp-pg-exercise"><strong>${esc(block.title)}</strong><p>${esc(block.text)}</p></div>`;
      }
      if (block.type === 'code') {
        return `<figure class="lp-pg-code"><figcaption>${esc(block.label)}</figcaption><pre><code>${esc(block.text)}</code></pre></figure>`;
      }
      if (block.type === 'meta') {
        return `<dl class="lp-pg-meta">${block.items.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
      }
      return `<p class="lp-pg-p">${esc(block.text)}</p>`;
    }).join('');

    const diagram = pageData.diagramHtml
      ? `<figure class="lp-pg-figure">${pageData.diagramHtml}<figcaption>Figure · ${esc(pageData.title)}</figcaption></figure>`
      : '';

    return `<div class="lp-pg-body">${blocksHtml}${diagram}</div>`;
  }

  window.libraryContentEngine = {
    getPage,
    clearCacheForBook,
    parseAuthorizedTextToPages,
    renderPageHtml,
  };
})();
