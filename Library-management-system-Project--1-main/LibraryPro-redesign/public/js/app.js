// LibraryPro application controller
// Authoritative C++ Backend REST Integration

// API Base
const API = '/api/v1';

document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initSidebarToggle();
  initGlobalSearch();
  syncViewFromLocation();
  window.addEventListener('hashchange', syncViewFromLocation);
});

const workspaceViews = new Set([
  'dashboard', 'catalog', 'copies', 'members', 'issue', 'return', 'renewals',
  'reservations', 'fines', 'inventory', 'reports', 'settings',
]);

const isLibraryPage = (view) => view === 'home' || view === 'collection';

function syncViewFromLocation() {
  const [hash, search = ''] = window.location.hash.slice(1).split('?');
  if (hash === 'home-main' && isLibraryPage(currentView)) return;
  const view = hash === 'intro' || isLibraryPage(hash) || workspaceViews.has(hash) ? hash : 'intro';
  const parameters = new URLSearchParams(search);
  const query = parameters.get(view === 'inventory' ? 'shelf' : 'q') || '';
  loadView(view, query, { updateHistory: false });
}

function initNavigation() {
  document.querySelectorAll('.nav-item').forEach((item) => {
    item.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (matchMedia('(max-width: 900px)').matches && document.getElementById('appSidebar').classList.contains('mobile-open')) {
        setWorkspaceMenu(false);
        document.getElementById('workspaceMenuBtn').focus();
      }
      loadView(item.dataset.view);
    });
  });
}

function setWorkspaceMenu(isOpen) {
  document.getElementById('appSidebar').classList.toggle('mobile-open', isOpen);
  document.getElementById('workspaceMenuBtn').setAttribute('aria-expanded', String(isOpen));
  document.getElementById('workspaceScrim').hidden = !isOpen;
}

function initSidebarToggle() {
  const toggleBtn = document.getElementById('sidebarToggleBtn');
  const sidebar = document.getElementById('appSidebar');
  const menu = document.getElementById('workspaceMenuBtn');

  menu.addEventListener('click', () => {
    const opening = !sidebar.classList.contains('mobile-open');
    setWorkspaceMenu(opening);
    if (opening) sidebar.querySelector('.nav-item.active')?.focus();
  });
  document.getElementById('workspaceScrim').addEventListener('click', () => {
    setWorkspaceMenu(false);
    menu.focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !sidebar.classList.contains('mobile-open')) return;
    setWorkspaceMenu(false);
    menu.focus();
  });
  toggleBtn.addEventListener('click', () => {
    if (matchMedia('(max-width: 900px)').matches) {
      setWorkspaceMenu(false);
      menu.focus();
      return;
    }
    const isCollapsed = sidebar.classList.toggle('collapsed');
    toggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
  });
}

let currentView = '';

function initGlobalSearch() {
  const search = document.getElementById('globalSearchInput');
  if (search) {
    search.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        const q = search.value.trim();
        if (q) {
          loadView('catalog', q);
        }
      }
    });
  }
}

function showToast(message, isError = false) {
  const toast = document.getElementById('toastNotification');
  if (toast) {
    toast.textContent = message;
    toast.style.display = 'block';
    toast.style.borderLeftColor = isError ? '#DC2626' : '#647DE4';
    setTimeout(() => { toast.style.display = 'none'; }, 3500);
  }
}

// Modal management
function openModal(title, bodyHtml, footerHtml) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = bodyHtml;
  document.getElementById('modalFooter').innerHTML = footerHtml;
  document.getElementById('appModal').classList.add('active');
}

function closeModal() {
  document.getElementById('appModal').classList.remove('active');
}
document.getElementById('appModalCloseBtn')?.addEventListener('click', closeModal);

// VIEW ROUTER
async function redirectToEnterprisePortal() {
  try {
    const res = await fetch(`${API}/auth/me`, { credentials: 'same-origin' });
    if (res.ok) {
      const json = await res.json();
      const dest = json?.data?.user?.portalRoute || '/login';
      window.location.href = dest;
      return;
    }
  } catch {}
  window.location.href = '/login';
}

async function loadView(view, queryParam = '', { updateHistory = true } = {}) {
  const requestedView = view;
  if (requestedView !== 'intro' && requestedView !== 'home' && requestedView !== 'collection' && requestedView !== 'inventory') {
    return redirectToEnterprisePortal();
  }
  const introChanged = window.libraryIntro.setActive(view === 'intro');
  if (view === 'intro') view = 'dashboard';
  const previousView = currentView;
  currentView = view;
  const pageChanged = previousView !== view;
  if (pageChanged) closeModal();
  const nextHash = '#' + requestedView + (queryParam
    ? '?' + new URLSearchParams({ [view === 'inventory' ? 'shelf' : 'q']: queryParam })
    : '');
  if (updateHistory && window.location.hash !== nextHash) history.pushState(null, '', nextHash);

  const libraryPage = isLibraryPage(view);
  document.getElementById('mainAppContainer').hidden = libraryPage;
  if (libraryPage) {
    setWorkspaceMenu(false);
    window.libraryHome.show(view, !isLibraryPage(previousView));
    if (view === 'collection') {
      requestAnimationFrame(() => document.getElementById('collection').scrollIntoView({ block: 'start' }));
    } else if (pageChanged || introChanged) {
      window.scrollTo(0, 0);
    }
    return;
  }

  window.libraryHome.hide();
  document.querySelectorAll('.nav-item').forEach((item) => {
    const isActive = item.dataset.view === view;
    item.classList.toggle('active', isActive);
    if (isActive) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
  if (pageChanged || introChanged) window.scrollTo(0, 0);
  const workspace = document.getElementById('pageWorkspace');

  try {
    switch (view) {
      case 'dashboard':
        await renderDashboard(workspace);
        break;
      case 'catalog':
        await renderCatalog(workspace, queryParam);
        break;
      case 'copies':
        await renderCopies(workspace);
        break;
      case 'members':
        await renderMembers(workspace);
        break;
      case 'issue':
        renderIssueDesk(workspace);
        break;
      case 'return':
        renderReturnDesk(workspace);
        break;
      case 'renewals':
        await renderRenewals(workspace);
        break;
      case 'reservations':
        await renderReservations(workspace);
        break;
      case 'fines':
        await renderFines(workspace);
        break;
      case 'inventory':
        await renderFloorInventory(workspace, queryParam);
        break;
      case 'reports':
        await renderReports(workspace);
        break;
      case 'settings':
        await renderSettings(workspace);
        break;
      default:
        await renderDashboard(workspace);
    }
  } catch (err) {
    console.error("View render error:", err);
    workspace.innerHTML = `<div class="card"><h3 style="color:#DC2626">Error Loading View</h3><p>${err.message}</p></div>`;
  }
}

// 1. DASHBOARD PORTAL GATE (underneath intro scroll)
async function renderDashboard(container) {
  let user = null;
  try {
    const res = await fetch(`${API}/auth/me`, { credentials: 'same-origin' });
    if (res.ok) user = (await res.json())?.data?.user || null;
  } catch {}

  if (user) {
    container.innerHTML = `
      <div class="card" style="max-width:720px;margin:32px auto;padding:28px;">
        <h1 class="page-title" style="margin-bottom:6px;">Signed in as ${user.fullName}</h1>
        <p class="page-subtitle" style="margin-bottom:18px;">Verified role: <strong>${user.role}</strong> · Ready to open your dedicated portal.</p>
        <div style="display:flex;gap:12px;flex-wrap:wrap;">
          <a class="btn btn-primary" href="${user.portalRoute}">Open ${user.role} Dashboard</a>
          <a class="btn btn-secondary" href="#home" onclick="loadView('home');return false;">Browse Public Collection</a>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="card" style="max-width:720px;margin:32px auto;padding:28px;">
      <h1 class="page-title" style="margin-bottom:8px;">LibraryPro Enterprise Portal</h1>
      <p class="page-subtitle" style="margin-bottom:18px;">Role-based portals for Administrators, Librarians, and Students require verified sign-in.</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;">
        <a class="btn btn-primary" href="/login">Sign in to Portal (/login)</a>
        <a class="btn btn-secondary" href="#home" onclick="loadView('home');return false;">Explore Public Digital Library</a>
      </div>
    </div>
  `;
}

function renderAdminDashboard(container, data) {
  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Administrator Overview</h1>
        <p class="page-subtitle">Central library operations, policy invariants, and circulation metrics.</p>
      </div>
      <div style="display:flex;gap:12px;">
        <button class="btn btn-secondary" onclick="loadView('reports')">View Audit Logs</button>
        <button class="btn btn-primary" onclick="loadView('catalog')">Manage Catalog</button>
      </div>
    </div>

    <div class="metrics-grid">
      <div class="metric-card">
        <span class="metric-label">Catalog Titles</span>
        <div class="metric-value-row">
          <span class="metric-value">${data.totalTitles}</span>
          <span class="metric-tag blue">Verified C++</span>
        </div>
      </div>
      <div class="metric-card">
        <span class="metric-label">Physical Copies</span>
        <div class="metric-value-row">
          <span class="metric-value">${data.totalCopies}</span>
          <span class="metric-tag blue">Barcoded</span>
        </div>
      </div>
      <div class="metric-card">
        <span class="metric-label">Active Loans</span>
        <div class="metric-value-row">
          <span class="metric-value">${data.activeLoans}</span>
          <span class="metric-tag green">14-Day Terms</span>
        </div>
      </div>
      <div class="metric-card">
        <span class="metric-label">Overdue Items</span>
        <div class="metric-value-row">
          <span class="metric-value">${data.overdueLoans}</span>
          <span class="metric-tag red">₹5/day Fine</span>
        </div>
      </div>
      <div class="metric-card">
        <span class="metric-label">Active Reservations</span>
        <div class="metric-value-row">
          <span class="metric-value">${data.activeReservations}</span>
          <span class="metric-tag yellow">7-Day Hold</span>
        </div>
      </div>
      <div class="metric-card">
        <span class="metric-label">Pending Approvals</span>
        <div class="metric-value-row">
          <span class="metric-value">${data.pendingApprovals}</span>
          <span class="metric-tag yellow">Independent Review</span>
        </div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:2fr 1fr;gap:24px;margin-bottom:28px;">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <h3 class="card-heading">Recent Circulation Activity</h3>
          <span class="badge info">Live C++ Pipeline</span>
        </div>
        <div class="table-responsive">
          <table class="pro-table">
            <thead>
              <tr>
                <th>Loan No</th>
                <th>Member</th>
                <th>Book Title</th>
                <th>Due Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>LN-2026-1001</strong></td>
                <td>Aarav Sharma</td>
                <td>The C++ Programming Language</td>
                <td>2026-11-29</td>
                <td><span class="badge success">ACTIVE</span></td>
              </tr>
              <tr>
                <td><strong>LN-2026-1002</strong></td>
                <td>Priya Venkatesh</td>
                <td>Fundamentals of Heat and Mass Transfer</td>
                <td>2026-11-08</td>
                <td><span class="badge error">OVERDUE (14d)</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3 class="card-heading" style="margin-bottom:14px;">Quick Invariant Actions</h3>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <button class="btn btn-secondary" style="justify-content:flex-start;" onclick="loadView('issue')">
            <span>Scan & Issue Book</span>
          </button>
          <button class="btn btn-secondary" style="justify-content:flex-start;" onclick="loadView('return')">
            <span>Process Book Return & Inspect</span>
          </button>
          <button class="btn btn-secondary" style="justify-content:flex-start;" onclick="loadView('members')">
            <span>Independent Member Approval Desk</span>
          </button>
          <button class="btn btn-secondary" style="justify-content:flex-start;" onclick="loadView('fines')">
            <span>Overdue Fine Waivers</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderLibrarianDashboard(container, data) {
  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Circulation & Inventory Desk</h1>
        <p class="page-subtitle">Welcome Dr. Meera Sen • Chief Librarian Portal.</p>
      </div>
      <div style="display:flex;gap:12px;">
        <button class="btn btn-primary" onclick="loadView('issue')">Issue Book</button>
        <button class="btn btn-secondary" onclick="loadView('return')">Return Book</button>
      </div>
    </div>

    <div class="metrics-grid">
      <div class="metric-card">
        <span class="metric-label">Books Issued Today</span>
        <div class="metric-value-row">
          <span class="metric-value">4</span>
          <span class="metric-tag green">Normal Flow</span>
        </div>
      </div>
      <div class="metric-card">
        <span class="metric-label">Returns Pending Inspection</span>
        <div class="metric-value-row">
          <span class="metric-value">1</span>
          <span class="metric-tag yellow">Damaged Copy</span>
        </div>
      </div>
      <div class="metric-card">
        <span class="metric-label">Pending Pickups</span>
        <div class="metric-value-row">
          <span class="metric-value">1</span>
          <span class="metric-tag blue">Hold Shelf CS-A01</span>
        </div>
      </div>
      <div class="metric-card">
        <span class="metric-label">Pending Applications</span>
        <div class="metric-value-row">
          <span class="metric-value">${data.pendingApprovals}</span>
          <span class="metric-tag yellow">Independent Approval</span>
        </div>
      </div>
    </div>

    <div class="card">
      <h3 class="card-heading" style="margin-bottom:16px;">Daily Circulation Queue</h3>
      <div class="table-responsive">
        <table class="pro-table">
          <thead>
            <tr>
              <th>Barcode</th>
              <th>Book Title</th>
              <th>Member Name</th>
              <th>Category</th>
              <th>Due Date</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>LP-CS-000101</code></td>
              <td>The C++ Programming Language</td>
              <td>Aarav Sharma</td>
              <td>UNDERGRADUATE</td>
              <td>2026-11-29</td>
              <td><button class="btn btn-secondary btn-sm" onclick="loadView('renewals')">Extend 7 Days</button></td>
            </tr>
            <tr>
              <td><code>LP-ME-000501</code></td>
              <td>Fundamentals of Heat and Mass Transfer</td>
              <td>Priya Venkatesh</td>
              <td>POSTGRADUATE</td>
              <td><span style="color:#DC2626;font-weight:600;">2026-11-08</span></td>
              <td><button class="btn btn-danger btn-sm" onclick="loadView('return')">Process Return</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderMemberDashboard(container, data) {
  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">My Library Account</h1>
        <p class="page-subtitle">Aarav Sharma • Barcode: <code>MEM-CS-2023-042</code> • Department of CSE</p>
      </div>
      <div>
        <span class="badge success" style="font-size:14px;padding:6px 14px;">Active Member (Valid Until 2027-08-31)</span>
      </div>
    </div>

    <div class="metrics-grid">
      <div class="metric-card">
        <span class="metric-label">Borrowed Books</span>
        <div class="metric-value-row">
          <span class="metric-value">1 / 3</span>
          <span class="metric-tag green">2 Slots Available</span>
        </div>
      </div>
      <div class="metric-card">
        <span class="metric-label">Active Reservations</span>
        <div class="metric-value-row">
          <span class="metric-value">0 / 3</span>
          <span class="metric-tag blue">3 Slots Available</span>
        </div>
      </div>
      <div class="metric-card">
        <span class="metric-label">Outstanding Fines</span>
        <div class="metric-value-row">
          <span class="metric-value">₹0.00</span>
          <span class="metric-tag green">Clear</span>
        </div>
      </div>
    </div>

    <div class="card" style="margin-bottom:24px;">
      <h3 class="card-heading" style="margin-bottom:16px;">Currently Borrowed Volumes</h3>
      <div class="table-responsive">
        <table class="pro-table">
          <thead>
            <tr>
              <th>Book Title</th>
              <th>Barcode</th>
              <th>Issue Date</th>
              <th>Due Date</th>
              <th>Renewals</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>The C++ Programming Language</strong> (4th Edition)</td>
              <td><code>LP-CS-000101</code></td>
              <td>2026-11-15</td>
              <td><span style="color:#15803D;font-weight:600;">2026-11-29</span></td>
              <td>0 / 1 used</td>
              <td><button class="btn btn-secondary btn-sm" onclick="renewLoanDirect('LN-2026-1001')">Renew (+7 Days)</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <h3 class="card-heading" style="margin-bottom:12px;">Recommended from Your Department</h3>
      <p style="color:#647083;margin-bottom:16px;">Based on Computer Science & AI curriculum.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:16px;">
        <div style="background:#FFFFFF;border:1px solid #D8DCE4;border-radius:8px;padding:16px;">
          <div style="font-weight:600;margin-bottom:4px;">Introduction to Algorithms (4th Ed)</div>
          <div style="font-size:13px;color:#647083;margin-bottom:8px;">Thomas H. Cormen • Shelf: CS-A01</div>
          <button class="btn btn-secondary btn-sm" onclick="loadView('catalog')">View in Catalog</button>
        </div>
        <div style="background:#FFFFFF;border:1px solid #D8DCE4;border-radius:8px;padding:16px;">
          <div style="font-weight:600;margin-bottom:4px;">Linear Algebra and Learning from Data</div>
          <div style="font-size:13px;color:#647083;margin-bottom:8px;">Gilbert Strang • Shelf: MA-C01</div>
          <button class="btn btn-secondary btn-sm" onclick="loadView('catalog')">View in Catalog</button>
        </div>
      </div>
    </div>
  `;
}

// 2. CATALOG VIEW
async function renderCatalog(container, searchQuery = '') {
  const res = await fetch(`${API}/books?q=${encodeURIComponent(searchQuery)}`);
  const json = await res.json();
  const books = json.data || [];

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Book Catalog Management</h1>
        <p class="page-subtitle">Persistent PostgreSQL records • C++ CatalogService repository.</p>
      </div>
      <div>
        <button class="btn btn-primary" onclick="showAddBookModal()">+ Add New Book Title</button>
      </div>
    </div>

    <div class="card" style="margin-bottom:20px;padding:16px 20px;">
      <div style="display:flex;gap:16px;align-items:center;">
        <input type="text" id="catalogFilterInput" class="form-input" style="max-width:320px;" placeholder="Filter by title, author, or ISBN..." value="${searchQuery}" onkeyup="if(event.key==='Enter') loadView('catalog', this.value)">
        <select id="catalogCategorySelect" class="form-select" style="max-width:240px;" onchange="loadView('catalog', document.getElementById('catalogFilterInput').value)">
          <option value="">All Categories</option>
          <option value="CS">Computer Science & AI (CS)</option>
          <option value="ME">Mechanical Engineering (ME)</option>
          <option value="MA">Mathematics (MA)</option>
          <option value="RF">Reference Collection (RF)</option>
        </select>
        <button class="btn btn-secondary" onclick="loadView('catalog', document.getElementById('catalogFilterInput').value)">Filter</button>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="pro-table">
          <thead>
            <tr>
              <th>Title & Subtitle</th>
              <th>ISBN</th>
              <th>Authors</th>
              <th>Publisher / Year</th>
              <th>Copies (Avail/Total)</th>
              <th>Primary Shelf</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${books.map(b => `
              <tr>
                <td>
                  <strong>${b.title}</strong>
                  <div style="font-size:12px;color:#647083;">${b.subtitle || ''} • ${b.edition || ''}</div>
                </td>
                <td><code>${b.isbn}</code></td>
                <td>${b.authorNames || 'Unknown'}</td>
                <td>${b.publisher} (${b.publicationYear})</td>
                <td>
                  <span class="badge ${b.availableCopies > 0 ? 'success' : 'error'}">
                    ${b.availableCopies} / ${b.totalCopies} Available
                  </span>
                </td>
                <td><code>${b.primaryShelfPosition || b.primaryShelf || 'TBD'}</code></td>
                <td>
                  <button class="btn btn-secondary btn-sm" onclick="showBookDetailModal('${b.id}')">Inspect</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function showAddBookModal() {
  const body = `
    <div class="form-group">
      <label class="form-label">Book Title *</label>
      <input type="text" id="newBookTitle" class="form-input" placeholder="e.g. Modern Compiler Implementation in C++">
    </div>
    <div class="form-group">
      <label class="form-label">Subtitle</label>
      <input type="text" id="newBookSubtitle" class="form-input" placeholder="e.g. Basic and Advanced Techniques">
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
      <div class="form-group">
        <label class="form-label">ISBN-13 *</label>
        <input type="text" id="newBookIsbn" class="form-input" placeholder="978-0521607650">
      </div>
      <div class="form-group">
        <label class="form-label">Author Name *</label>
        <input type="text" id="newBookAuthor" class="form-input" placeholder="Andrew W. Appel">
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
      <div class="form-group">
        <label class="form-label">Publisher</label>
        <input type="text" id="newBookPublisher" class="form-input" placeholder="Cambridge University Press">
      </div>
      <div class="form-group">
        <label class="form-label">Publication Year</label>
        <input type="number" id="newBookYear" class="form-input" value="2024">
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
      <div class="form-group">
        <label class="form-label">Category</label>
        <select id="newBookCategory" class="form-select">
          <option value="CS">Computer Science (CS)</option>
          <option value="ME">Mechanical Engineering (ME)</option>
          <option value="MA">Mathematics (MA)</option>
          <option value="RF">Reference (RF)</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Assigned Shelf</label>
        <input type="text" id="newBookShelf" class="form-input" value="CS-A03-T1-S1">
      </div>
    </div>
  `;

  const footer = `
    <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitAddBook()">Save Book Title</button>
  `;

  openModal("Add New Catalog Title", body, footer);
}

async function submitAddBook() {
  const title = document.getElementById('newBookTitle').value.trim();
  const isbn = document.getElementById('newBookIsbn').value.trim();
  const author = document.getElementById('newBookAuthor').value.trim();

  if (!title || !isbn || !author) {
    showToast("Please fill in required fields: Title, ISBN, Author", true);
    return;
  }

  const payload = {
    title: title,
    subtitle: document.getElementById('newBookSubtitle').value.trim(),
    isbn: isbn,
    author: author,
    publisher: document.getElementById('newBookPublisher').value.trim(),
    year: parseInt(document.getElementById('newBookYear').value) || 2024,
    category: document.getElementById('newBookCategory').value,
    shelf: document.getElementById('newBookShelf').value
  };

  const res = await fetch(`${API}/books`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    showToast(`Book '${title}' saved successfully to catalog.`);
    closeModal();
    loadView('catalog');
  } else {
    const err = await res.json().catch(() => ({}));
    showToast(err.error?.message || "Failed to save book title", true);
  }
}

async function showBookDetailModal(id) {
  const res = await fetch(`${API}/books/${id}`);
  const json = await res.json();
  const b = json.data;
  if (!b) return;

  const body = `
    <div style="margin-bottom:16px;">
      <h2 style="font-size:20px;font-weight:700;">${b.title}</h2>
      <div style="color:#647083;font-size:14px;margin-top:2px;">${b.subtitle || ''} • ${b.edition || ''}</div>
    </div>
    <p style="font-size:14px;color:#252C36;line-height:1.6;margin-bottom:20px;">${b.description || 'No description provided.'}</p>
    
    <div style="background:#F1F3F7;padding:12px 16px;border-radius:8px;margin-bottom:20px;font-size:13px;display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <div><strong>ISBN:</strong> <code>${b.isbn}</code></div>
      <div><strong>Language:</strong> ${b.language} (${b.pageCount} pages)</div>
      <div><strong>Publisher:</strong> ${b.publisher} (${b.publicationYear})</div>
      <div><strong>Authors:</strong> ${b.authorNames}</div>
    </div>

    <h4 style="font-size:15px;font-weight:600;margin-bottom:10px;">Physical Barcoded Copies (${b.copies ? b.copies.length : 0})</h4>
    <div class="table-responsive">
      <table class="pro-table" style="font-size:13px;">
        <thead>
          <tr>
            <th>Barcode</th>
            <th>Accession</th>
            <th>Status</th>
            <th>Condition</th>
            <th>Location</th>
          </tr>
        </thead>
        <tbody>
          ${(b.copies || []).map(cp => `
            <tr>
              <td><code>${cp.barcode}</code></td>
              <td>${cp.accessionNumber}</td>
              <td><span class="badge ${cp.status === 'AVAILABLE' ? 'success' : 'warning'}">${cp.status}</span></td>
              <td>${cp.condition}</td>
              <td><code>${cp.shelfPosition ? cp.shelfPosition.positionCode : 'TBD'}</code></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  const footer = `
    <button class="btn btn-secondary" onclick="closeModal()">Close</button>
    <button class="btn btn-primary" onclick="loadView('issue');closeModal();">Issue a Copy</button>
  `;

  openModal("Book Details & Inventory", body, footer);
}

// 3. BOOK COPIES INVENTORY
async function renderCopies(container) {
  const res = await fetch(`${API}/books`);
  const json = await res.json();
  const books = json.data || [];

  let allCopies = [];
  books.forEach(b => {
    if (b.copies) {
      b.copies.forEach(cp => {
        allCopies.push({ ...cp, bookTitle: b.title, bookId: b.id });
      });
    }
  });

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Physical Book Copies Ledger</h1>
        <p class="page-subtitle">Unique barcoded physical inventory • Accession records • Shelf positions.</p>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="pro-table">
          <thead>
            <tr>
              <th>Copy Barcode</th>
              <th>Accession No</th>
              <th>Book Title</th>
              <th>Copy Status</th>
              <th>Condition</th>
              <th>Price</th>
              <th>Shelf Position</th>
            </tr>
          </thead>
          <tbody>
            ${allCopies.map(cp => `
              <tr>
                <td><code><strong>${cp.barcode}</strong></code></td>
                <td>${cp.accessionNumber}</td>
                <td>${cp.bookTitle}</td>
                <td>
                  <span class="badge ${cp.status === 'AVAILABLE' ? 'success' : (cp.status === 'INSPECTION' ? 'error' : 'warning')}">
                    ${cp.status}
                  </span>
                </td>
                <td>${cp.condition}</td>
                <td>₹${cp.price.toFixed(2)}</td>
                <td><code>${cp.shelfPosition ? cp.shelfPosition.positionCode : 'TBD'}</code></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// 4. MEMBERS VIEW
async function renderMembers(container) {
  const res = await fetch(`${API}/members`);
  const json = await res.json();
  const members = json.data || [];

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Member Management</h1>
        <p class="page-subtitle">5 Categories: UG, PG, Research Scholar, Faculty, Staff • Independent Approval Protected.</p>
      </div>
      <div>
        <button class="btn btn-primary" onclick="showRegisterMemberModal()">+ Register New Member</button>
      </div>
    </div>

    <!-- Independent Approval Desk Alert -->
    <div class="card" style="margin-bottom:24px;border-left:4px solid #647DE4;">
      <h3 class="card-heading" style="margin-bottom:8px;">Independent Membership Approval Rule</h3>
      <p style="font-size:14px;color:#647083;line-height:1.6;">
        In accordance with college library governance, <strong>the creator of a membership application can never approve their own request</strong>.
        Approval must be validated by a distinct authorized staff member and is verified transactionally in C++.
      </p>
    </div>

    <div class="card">
      <h3 class="card-heading" style="margin-bottom:16px;">Registered Library Members (${members.length})</h3>
      <div class="table-responsive">
        <table class="pro-table">
          <thead>
            <tr>
              <th>Member Name & Email</th>
              <th>Reg No / Barcode</th>
              <th>Department</th>
              <th>Category</th>
              <th>Validity</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${members.map(m => `
              <tr>
                <td>
                  <strong>${m.fullName}</strong>
                  <div style="font-size:12px;color:#647083;">${m.email}</div>
                </td>
                <td>
                  <div>${m.regNumber}</div>
                  <code>${m.barcode}</code>
                </td>
                <td>${m.department}</td>
                <td><span class="badge secondary">${m.category}</span></td>
                <td>${m.validUntil}</td>
                <td>
                  <span class="badge ${m.status === 'ACTIVE' ? 'success' : (m.status === 'PENDING_APPROVAL' ? 'warning' : 'error')}">
                    ${m.status}
                  </span>
                </td>
                <td>
                  ${m.status === 'PENDING_APPROVAL' ? `
                    <button class="btn btn-primary btn-sm" onclick="approveMemberDirect('${m.id}', '${m.createdByUserId}')">Approve</button>
                  ` : `
                    <button class="btn btn-secondary btn-sm" onclick="showMemberDetail('${m.id}')">View</button>
                  `}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function showRegisterMemberModal() {
  const body = `
    <div class="form-group">
      <label class="form-label">Full Name *</label>
      <input type="text" id="regFullName" class="form-input" placeholder="e.g. Ananya Deshmukh">
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
      <div class="form-group">
        <label class="form-label">College Reg/Employee ID *</label>
        <input type="text" id="regNumber" class="form-input" placeholder="CS-2024-089">
      </div>
      <div class="form-group">
        <label class="form-label">Email Address *</label>
        <input type="email" id="regEmail" class="form-input" placeholder="ananya.d@iist.edu">
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
      <div class="form-group">
        <label class="form-label">Department *</label>
        <input type="text" id="regDepartment" class="form-input" placeholder="Computer Science & Engineering">
      </div>
      <div class="form-group">
        <label class="form-label">Member Category *</label>
        <select id="regCategory" class="form-select">
          <option value="UNDERGRADUATE">Undergraduate Student</option>
          <option value="POSTGRADUATE">Postgraduate Student</option>
          <option value="RESEARCH_SCHOLAR">Research Scholar</option>
          <option value="FACULTY">Faculty Member</option>
          <option value="STAFF">College Staff</option>
        </select>
      </div>
    </div>
    <p class="form-help">Creator Staff ID will be recorded as: <strong>${activeUser.name} (${activeUser.role})</strong>.</p>
  `;

  const footer = `
    <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitRegisterMember()">Submit Application</button>
  `;

  openModal("Register New Member", body, footer);
}

async function submitRegisterMember() {
  const fullName = document.getElementById('regFullName').value.trim();
  const regNumber = document.getElementById('regNumber').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const department = document.getElementById('regDepartment').value.trim();
  const category = document.getElementById('regCategory').value;

  if (!fullName || !regNumber || !email) {
    showToast("Please complete all required fields.", true);
    return;
  }

  const payload = {
    fullName, regNumber, email, department, category,
    creatorStaffId: activeUser.role === 'ADMIN' ? 'admin-root' : 'staff-librarian'
  };

  const res = await fetch(`${API}/members`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    showToast(`Membership application submitted for ${fullName}. Pending independent approval.`);
    closeModal();
    loadView('members');
  } else {
    const err = await res.json().catch(() => ({}));
    showToast(err.error?.message || "Failed to register member.", true);
  }
}

async function approveMemberDirect(memberId, creatorStaffId) {
  const currentStaffId = activeUser.role === 'ADMIN' ? 'admin-root' : 'staff-librarian';

  const res = await fetch(`${API}/members/${memberId}/approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ approverStaffId: currentStaffId })
  });

  const json = await res.json();
  if (res.ok) {
    showToast("Membership approved successfully! Account is now ACTIVE.");
    loadView('members');
  } else {
    showToast(json.error?.message || "Approval failed.", true);
  }
}

// 5. ISSUE DESK
function renderIssueDesk(container) {
  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Barcode Circulation Issue Desk</h1>
        <p class="page-subtitle">Scan member barcode & book copy barcode • Invariant validation in C++.</p>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;">
      <div class="card">
        <h3 class="card-heading" style="margin-bottom:16px;">Loan Transaction Terminal</h3>
        <div class="form-group">
          <label class="form-label">Member Barcode *</label>
          <div style="display:flex;gap:8px;">
            <input type="text" id="issueMemberBarcode" class="form-input" placeholder="e.g. MEM-CS-2023-042" value="MEM-CS-2023-042">
            <button class="btn btn-secondary btn-sm" onclick="document.getElementById('issueMemberBarcode').value='MEM-CS-2023-042'">Auto-fill</button>
          </div>
          <p class="form-help">Scan student or faculty physical barcode ID.</p>
        </div>

        <div class="form-group">
          <label class="form-label">Book Copy Barcode *</label>
          <div style="display:flex;gap:8px;">
            <input type="text" id="issueCopyBarcode" class="form-input" placeholder="e.g. LP-CS-000102" value="LP-CS-000102">
            <button class="btn btn-secondary btn-sm" onclick="document.getElementById('issueCopyBarcode').value='LP-CS-000102'">Auto-fill</button>
          </div>
          <p class="form-help">Scan book accession barcode inside front cover.</p>
        </div>

        <div style="background:#F1F3F7;padding:16px;border-radius:8px;margin-bottom:20px;font-size:14px;">
          <div><strong>Loan Period:</strong> 14 Calendar Days</div>
          <div><strong>Due Date:</strong> Today + 14 Days (2026-12-06)</div>
          <div><strong>Active Loan Invariant:</strong> Maximum 3 books per member</div>
          <div><strong>Overdue Policy:</strong> Overdue returns block new loans</div>
        </div>

        <button class="btn btn-primary" style="width:100%;" onclick="submitIssueBook()">Confirm & Issue Book</button>
      </div>

      <div class="card">
        <h3 class="card-heading" style="margin-bottom:16px;">Active Invariant Enforcement</h3>
        <ul style="color:#647083;font-size:14px;line-height:1.8;padding-left:18px;">
          <li>Member status must be <strong>ACTIVE</strong> (pending or suspended accounts rejected).</li>
          <li>Member active loans must be <strong>under 3</strong>.</li>
          <li>Borrowing is strictly <strong>blocked if any loan is OVERDUE</strong>.</li>
          <li>Copy status must be <strong>AVAILABLE</strong> (reserved or inspection copies rejected).</li>
          <li>Atomically transitions copy to <code>LOANED</code> state in PostgreSQL.</li>
        </ul>
      </div>
    </div>
  `;
}

async function submitIssueBook() {
  const memberBarcode = document.getElementById('issueMemberBarcode').value.trim();
  const copyBarcode = document.getElementById('issueCopyBarcode').value.trim();

  if (!memberBarcode || !copyBarcode) {
    showToast("Please enter both Member and Copy barcodes.", true);
    return;
  }

  const res = await fetch(`${API}/circulation/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ memberBarcode, copyBarcode })
  });

  const json = await res.json();
  if (res.ok) {
    showToast(`Book issued successfully! Loan No: ${json.data.loanNumber}`);
    loadView('dashboard');
  } else {
    showToast(json.error?.message || "Issue failed.", true);
  }
}

// 6. RETURN DESK
function renderReturnDesk(container) {
  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Barcode Return & Inspection Desk</h1>
        <p class="page-subtitle">Scan book copy barcode • Overdue fine calculation (₹5/day) • Physical inspection.</p>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;">
      <div class="card">
        <h3 class="card-heading" style="margin-bottom:16px;">Return Processing</h3>
        <div class="form-group">
          <label class="form-label">Book Copy Barcode *</label>
          <div style="display:flex;gap:8px;">
            <input type="text" id="returnCopyBarcode" class="form-input" placeholder="e.g. LP-ME-000501" value="LP-ME-000501">
            <button class="btn btn-secondary btn-sm" onclick="document.getElementById('returnCopyBarcode').value='LP-ME-000501'">Overdue Demo</button>
          </div>
          <p class="form-help">Demo copy <code>LP-ME-000501</code> is 14 days overdue.</p>
        </div>

        <div class="form-group">
          <label class="form-label">Physical Item Condition on Return *</label>
          <select id="returnCondition" class="form-select">
            <option value="GOOD">Good — Normal Wear (Available for next borrower)</option>
            <option value="DAMAGED">Damaged — Pages torn/binding loose (Moves to INSPECTION case)</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">Simulate Overdue Days</label>
          <input type="number" id="returnOverdueDays" class="form-input" value="14" min="0">
          <p class="form-help">Overdue fine rate: <strong>₹5.00 per day</strong>.</p>
        </div>

        <button class="btn btn-primary" style="width:100%;" onclick="submitReturnBook()">Process Return</button>
      </div>

      <div class="card">
        <h3 class="card-heading" style="margin-bottom:16px;">Inspection & Exception Protocols</h3>
        <div style="font-size:14px;color:#647083;line-height:1.7;">
          <p><strong>Damaged Books:</strong> If an item is flagged as <code>DAMAGED</code>, the C++ domain service routes the copy into an <code>INSPECTION</code> case. It does <em>not</em> return to general circulation until an authorized conservator reviews it.</p>
          <br>
          <p><strong>Overdue Fines:</strong> Fines accrue at ₹5/day with zero grace period. Fines are ledgered with exact monetary precision and can only be adjusted or waived by an Administrator with an audit reason.</p>
        </div>
      </div>
    </div>
  `;
}

async function submitReturnBook() {
  const copyBarcode = document.getElementById('returnCopyBarcode').value.trim();
  const condition = document.getElementById('returnCondition').value;
  const overdueDays = parseInt(document.getElementById('returnOverdueDays').value) || 0;

  if (!copyBarcode) {
    showToast("Please enter Copy barcode.", true);
    return;
  }

  const res = await fetch(`${API}/circulation/return`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ copyBarcode, condition, overdueDays })
  });

  const json = await res.json();
  if (res.ok) {
    const fineMsg = json.data.fineAmount > 0 ? ` Overdue fine recorded: ₹${json.data.fineAmount.toFixed(2)}` : '';
    const inspMsg = condition === 'DAMAGED' ? ' Copy routed to INSPECTION case.' : ' Copy returned to AVAILABLE status.';
    showToast(`Return completed!${fineMsg}${inspMsg}`);
    loadView('dashboard');
  } else {
    showToast(json.error?.message || "Return failed.", true);
  }
}

// 7. RENEWALS
async function renderRenewals(container) {
  const res = await fetch(`${API}/circulation/loans`);
  const json = await res.json();
  const loans = json.data || [];

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Loan Renewals</h1>
        <p class="page-subtitle">Maximum 1 renewal • 7-day calendar extension • Overdue loans cannot be renewed.</p>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="pro-table">
          <thead>
            <tr>
              <th>Loan Number</th>
              <th>Member Name</th>
              <th>Book Title</th>
              <th>Copy Barcode</th>
              <th>Due Date</th>
              <th>Renewals</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${loans.map(l => `
              <tr>
                <td><strong>${l.loanNumber}</strong></td>
                <td>${l.memberName}</td>
                <td>${l.bookTitle}</td>
                <td><code>${l.copyBarcode}</code></td>
                <td>${l.dueDate}</td>
                <td>${l.renewalCount} / 1</td>
                <td><span class="badge ${l.status === 'ACTIVE' ? 'success' : (l.status === 'OVERDUE' ? 'error' : 'secondary')}">${l.status}</span></td>
                <td>
                  ${l.status === 'ACTIVE' && l.renewalCount < 1 ? `
                    <button class="btn btn-secondary btn-sm" onclick="renewLoanDirect('${l.loanNumber}')">Extend 7 Days</button>
                  ` : `
                    <span style="font-size:12px;color:#AAB1BC;">Not eligible</span>
                  `}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function renewLoanDirect(loanNumber) {
  const res = await fetch(`${API}/circulation/renew`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ loanNumber })
  });

  const json = await res.json();
  if (res.ok) {
    showToast(`Loan ${loanNumber} renewed! New due date: ${json.data.dueDate}`);
    loadView('renewals');
  } else {
    showToast(json.error?.message || "Renewal failed.", true);
  }
}

// 8. RESERVATIONS
async function renderReservations(container) {
  const res = await fetch(`${API}/reservations`);
  const json = await res.json();
  const reservations = json.data || [];

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Book Reservations & Hold Queue</h1>
        <p class="page-subtitle">Title-based queue • Maximum 3 active holds • 7-day pickup deadline.</p>
      </div>
      <div>
        <button class="btn btn-primary" onclick="showReserveModal()">+ Reserve a Title</button>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="pro-table">
          <thead>
            <tr>
              <th>Queue ID</th>
              <th>Book Title</th>
              <th>Member Name</th>
              <th>Queue Date</th>
              <th>Status</th>
              <th>Hold Expiration</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${reservations.map(r => `
              <tr>
                <td><strong>${r.id}</strong></td>
                <td>${r.bookTitle}</td>
                <td>${r.memberName} (<code>${r.memberBarcode}</code>)</td>
                <td>${r.queueDate}</td>
                <td>
                  <span class="badge ${r.status === 'HOLD_READY' ? 'success' : (r.status === 'QUEUED' ? 'info' : 'secondary')}">
                    ${r.status}
                  </span>
                </td>
                <td>${r.holdExpiresAt || 'Pending copy availability'}</td>
                <td>
                  ${r.status === 'QUEUED' || r.status === 'HOLD_READY' ? `
                    <button class="btn btn-danger btn-sm" onclick="cancelReservationDirect('${r.id}')">Cancel</button>
                  ` : `
                    <span style="font-size:12px;color:#AAB1BC;">Closed</span>
                  `}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function showReserveModal() {
  const body = `
    <div class="form-group">
      <label class="form-label">Member Barcode *</label>
      <input type="text" id="resMemberBarcode" class="form-input" placeholder="MEM-CS-2023-042" value="MEM-CS-2023-042">
    </div>
    <div class="form-group">
      <label class="form-label">Select Book Title *</label>
      <select id="resBookId" class="form-select">
        <option value="b0000001-0000-0000-0000-000000000001">The C++ Programming Language</option>
        <option value="b0000001-0000-0000-0000-000000000002">Introduction to Algorithms</option>
        <option value="b0000001-0000-0000-0000-000000000003">Artificial Intelligence: A Modern Approach</option>
        <option value="b0000001-0000-0000-0000-000000000004">Linear Algebra and Learning from Data</option>
        <option value="b0000001-0000-0000-0000-000000000005">Fundamentals of Heat and Mass Transfer</option>
        <option value="b0000001-0000-0000-0000-000000000006">Patterns of Enterprise Application Architecture</option>
      </select>
    </div>
  `;

  const footer = `
    <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitReservation()">Place Reservation</button>
  `;

  openModal("Place Title Reservation", body, footer);
}

async function submitReservation() {
  const memberBarcode = document.getElementById('resMemberBarcode').value.trim();
  const bookId = document.getElementById('resBookId').value;

  const res = await fetch(`${API}/reservations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ memberBarcode, bookId })
  });

  const json = await res.json();
  if (res.ok) {
    showToast("Reservation queued successfully!");
    closeModal();
    loadView('reservations');
  } else {
    showToast(json.error?.message || "Reservation failed.", true);
  }
}

async function cancelReservationDirect(resId) {
  const res = await fetch(`${API}/reservations/${resId}/cancel`, {
    method: 'POST'
  });
  if (res.ok) {
    showToast("Reservation cancelled.");
    loadView('reservations');
  }
}

// 9. FINES VIEW
async function renderFines(container) {
  const res = await fetch(`${API}/circulation/fines`);
  const json = await res.json();
  const fines = json.data || [];

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Overdue Fines & Adjustments</h1>
        <p class="page-subtitle">Rate: ₹5.00 per overdue day • Zero grace period • Administrator waiver auditing.</p>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="pro-table">
          <thead>
            <tr>
              <th>Fine ID</th>
              <th>Member Name</th>
              <th>Book Title</th>
              <th>Overdue Days</th>
              <th>Fine Amount</th>
              <th>Status</th>
              <th>Waiver Reason</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${fines.map(f => `
              <tr>
                <td><strong>${f.id}</strong></td>
                <td>${f.memberName}</td>
                <td>${f.bookTitle}</td>
                <td>${f.overdueDays} days</td>
                <td><strong>₹${f.amount.toFixed(2)}</strong></td>
                <td><span class="badge ${f.status === 'OUTSTANDING' ? 'error' : 'success'}">${f.status}</span></td>
                <td>${f.waiverReason || '—'}</td>
                <td>
                  ${f.status === 'OUTSTANDING' && currentRole === 'ADMIN' ? `
                    <button class="btn btn-secondary btn-sm" onclick="showWaiveFineModal('${f.id}')">Waive Fine</button>
                  ` : `
                    <span style="font-size:12px;color:#AAB1BC;">${f.status}</span>
                  `}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function showWaiveFineModal(fineId) {
  const body = `
    <div class="form-group">
      <label class="form-label">Waiver Reason *</label>
      <textarea id="waiverReason" class="form-textarea" rows="3" placeholder="e.g. Approved medical leave attested by college dispensary."></textarea>
      <p class="form-help">Waiver reasons are permanently recorded in the administrator audit log.</p>
    </div>
  `;

  const footer = `
    <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitWaiveFine('${fineId}')">Confirm Waiver</button>
  `;

  openModal("Administrator Fine Waiver", body, footer);
}

async function submitWaiveFine(fineId) {
  const reason = document.getElementById('waiverReason').value.trim();
  if (!reason) {
    showToast("Please provide an audit waiver reason.", true);
    return;
  }

  const res = await fetch(`${API}/circulation/fines/${fineId}/waive`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason, adminId: 'admin-root' })
  });

  if (res.ok) {
    showToast("Fine waived successfully. Audit record created.");
    closeModal();
    loadView('fines');
  } else {
    showToast("Failed to waive fine.", true);
  }
}

// 10. FLOOR 01 INVENTORY
async function renderFloorInventory(container, selectedShelf = '') {
  const res = await fetch(`${API}/library/floors/1/scene`);
  const json = await res.json();
  const floor = json.floor;

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Floor 01 — Physical Shelf Layout</h1>
        <p class="page-subtitle">${floor.name} • 16 Shelves across 4 Academic Wings.</p>
      </div>
    </div>

    ${floor.sections.map(sec => `
      <div class="card" style="margin-bottom:24px;">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
          <span style="display:inline-block;width:12px;height:12px;border-radius:3px;background-color:${sec.color};"></span>
          <h3 class="card-heading">${sec.name} (${sec.code})</h3>
        </div>
        <div class="floor-grid">
          ${sec.shelves.map(sh => `
            <div class="shelf-box" data-shelf-code="${encodeURIComponent(sh)}" onclick="showToast('Shelf ${sh} inspected: 5 tiers, 82% capacity')">
              <div class="shelf-code">${sh}</div>
              <div class="shelf-section">${sec.name}</div>
              <div class="shelf-meter">
                <div class="shelf-meter-fill" style="width:75%;background-color:${sec.color};"></div>
              </div>
              <div style="font-size:11px;color:#647083;margin-top:6px;">75 / 100 books</div>
            </div>
          `).join('')}
        </div>
      </div>
    `).join('')}
  `;
  if (selectedShelf) {
    const shelf = Array.from(container.querySelectorAll('[data-shelf-code]'))
      .find((item) => item.dataset.shelfCode === encodeURIComponent(selectedShelf));
    if (shelf && currentView === 'inventory') {
      shelf.dataset.highlighted = 'true';
      shelf.setAttribute('aria-current', 'location');
      shelf.scrollIntoView({ block: 'nearest' });
    }
  }
}

// 11. REPORTS & AUDIT
async function renderReports(container) {
  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Circulation Reports & Audit Logs</h1>
        <p class="page-subtitle">Immutable audit trail of member approvals, circulation transactions, and policy adjustments.</p>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:24px;">
      <div class="card">
        <h3 class="card-heading" style="margin-bottom:14px;">Circulation by Category</h3>
        <ul style="list-style:none;padding:0;font-size:14px;display:flex;flex-direction:column;gap:12px;">
          <li style="display:flex;justify-content:space-between;">
            <span>Undergraduate Students</span>
            <strong>48% (124 loans)</strong>
          </li>
          <li style="display:flex;justify-content:space-between;">
            <span>Postgraduate Students</span>
            <strong>28% (72 loans)</strong>
          </li>
          <li style="display:flex;justify-content:space-between;">
            <span>Research Scholars</span>
            <strong>14% (36 loans)</strong>
          </li>
          <li style="display:flex;justify-content:space-between;">
            <span>Faculty Members</span>
            <strong>10% (26 loans)</strong>
          </li>
        </ul>
      </div>

      <div class="card">
        <h3 class="card-heading" style="margin-bottom:14px;">Policy Invariants Status</h3>
        <ul style="list-style:none;padding:0;font-size:14px;display:flex;flex-direction:column;gap:12px;">
          <li style="display:flex;justify-content:space-between;">
            <span>Active Borrowing Policy Version</span>
            <span class="badge info">v1.2 (Active)</span>
          </li>
          <li style="display:flex;justify-content:space-between;">
            <span>Independent Approval Invariant</span>
            <span class="badge success">Enforced (C++)</span>
          </li>
          <li style="display:flex;justify-content:space-between;">
            <span>Overdue Issue Block</span>
            <span class="badge success">Enforced (C++)</span>
          </li>
          <li style="display:flex;justify-content:space-between;">
            <span>Fine Rate</span>
            <strong>₹5.00 / day</strong>
          </li>
        </ul>
      </div>
    </div>

    <div class="card">
      <h3 class="card-heading" style="margin-bottom:16px;">Security & Transaction Audit Log</h3>
      <div class="table-responsive">
        <table class="pro-table" style="font-size:13px;">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Actor</th>
              <th>Event Type</th>
              <th>Details</th>
              <th>Severity</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>2026-11-22 16:42:01</td>
              <td>admin-root</td>
              <td>MEMBER_APPROVED</td>
              <td>Approved member CS-2023-042 (Aarav Sharma) created by staff-librarian</td>
              <td><span class="badge success">INFO</span></td>
            </tr>
            <tr>
              <td>2026-11-22 15:30:19</td>
              <td>staff-librarian</td>
              <td>INSPECTION_CREATED</td>
              <td>Copy LP-ME-000501 flagged as DAMAGED on return desk</td>
              <td><span class="badge warning">WARN</span></td>
            </tr>
            <tr>
              <td>2026-11-22 14:15:00</td>
              <td>system-cron</td>
              <td>FINE_ACCRUAL</td>
              <td>Calculated overdue fine ₹70 for loan LN-2026-1002 (14 days @ ₹5)</td>
              <td><span class="badge info">INFO</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// 12. SETTINGS VIEW
async function renderSettings(container) {
  const res = await fetch(`${API}/settings/policy`);
  const json = await res.json();
  const p = json.data;

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Borrowing Policy & College Settings</h1>
        <p class="page-subtitle">Configure immutable borrowing terms, fine rates, and institution identity.</p>
      </div>
      <div>
        <button class="btn btn-primary" onclick="submitPolicySettings()">Save Policy Version</button>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;">
      <div class="card">
        <h3 class="card-heading" style="margin-bottom:16px;">Borrowing Rule Invariants</h3>
        <div class="form-group">
          <label class="form-label">Loan Period (Calendar Days)</label>
          <input type="number" id="policyLoanDays" class="form-input" value="${p.loanPeriodDays}">
        </div>
        <div class="form-group">
          <label class="form-label">Maximum Active Loans per Member</label>
          <input type="number" id="policyMaxLoans" class="form-input" value="${p.maxActiveLoans}">
        </div>
        <div class="form-group">
          <label class="form-label">Overdue Fine per Day (INR ₹)</label>
          <input type="number" id="policyFinePerDay" class="form-input" value="${p.finePerDay}" step="0.5">
        </div>
        <div class="form-group">
          <label class="form-label">Maximum Renewals Allowed</label>
          <input type="number" id="policyMaxRenewals" class="form-input" value="${p.maxRenewals}">
        </div>
        <div class="form-group">
          <label class="form-label">Renewal Extension (Calendar Days)</label>
          <input type="number" id="policyRenewExtension" class="form-input" value="${p.renewalExtensionDays}">
        </div>
      </div>

      <div class="card">
        <h3 class="card-heading" style="margin-bottom:16px;">Institution Identity</h3>
        <div class="form-group">
          <label class="form-label">College Name</label>
          <input type="text" id="policyCollegeName" class="form-input" value="${p.collegeName}">
        </div>
        <div class="form-group">
          <label class="form-label">College Code</label>
          <input type="text" id="policyCollegeCode" class="form-input" value="${p.collegeCode}">
        </div>
        <div style="background:#F1F3F7;padding:16px;border-radius:8px;margin-top:24px;font-size:13px;line-height:1.6;">
          <strong>Policy Version:</strong> v${p.version}<br>
          Policy updates create an immutable versioned record. Existing active loans preserve the terms under which they were originally issued.
        </div>
      </div>
    </div>
  `;
}

async function submitPolicySettings() {
  const payload = {
    loanPeriodDays: parseInt(document.getElementById('policyLoanDays').value),
    maxActiveLoans: parseInt(document.getElementById('policyMaxLoans').value),
    finePerDay: parseFloat(document.getElementById('policyFinePerDay').value),
    maxRenewals: parseInt(document.getElementById('policyMaxRenewals').value),
    collegeName: document.getElementById('policyCollegeName').value.trim(),
    collegeCode: document.getElementById('policyCollegeCode').value.trim()
  };

  const res = await fetch(`${API}/settings/policy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    document.getElementById('headerCollegeName').textContent = payload.collegeName;
    document.getElementById('headerCollegeCode').textContent = `${payload.collegeCode} • C++20 Core`;
    showToast("Borrowing policy version updated and committed.");
  } else {
    showToast("Failed to update policy.", true);
  }
}
