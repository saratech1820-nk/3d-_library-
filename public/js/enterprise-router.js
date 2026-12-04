(function () {
  'use strict';

  const { api, toast } = window.entUI;

  let currentUser = null;

  function expectedRoleForPath(path) {
    if (path === '/admin/dashboard') return 'ADMIN';
    if (path === '/librarian/dashboard') return 'LIBRARIAN';
    if (path === '/student/dashboard') return 'STUDENT';
    return '';
  }

  function routeForRole(role) {
    if (role === 'ADMIN') return '/admin/dashboard';
    if (role === 'LIBRARIAN') return '/librarian/dashboard';
    return '/student/dashboard';
  }

  function renderRolePortal(user) {
    const opts = {
      onLogout: logout,
      onRefreshUser: () => boot(),
    };
    if (user.role === 'ADMIN') window.entAdmin.render(user, 'overview', opts);
    else if (user.role === 'LIBRARIAN') window.entLibrarian.render(user, 'overview', opts);
    else window.entStudent.render(user, 'dashboard', opts);
  }

  async function logout() {
    currentUser = null;
    try {
      await api.post('/auth/logout');
    } catch {}
    const root = document.getElementById('portalRoot');
    if (root) root.innerHTML = '';
    history.replaceState(null, '', '/login');
    window.entLogin.renderLoginPage(handleAuthenticated);
    toast('You have been signed out.');
  }

  function handleAuthenticated(user, targetRoute) {
    currentUser = user;
    const dest = targetRoute || routeForRole(user.role);
    if (window.location.pathname !== dest) {
      history.pushState(null, '', dest);
    }
    renderRolePortal(user);
  }

  async function boot() {
    const path = window.location.pathname;
    const params = new URLSearchParams(window.location.search);
    const wasDenied = params.get('denied') === '1';
    try {
      const res = await api.get('/auth/me');
      currentUser = res.data.user;
    } catch {
      currentUser = null;
    }

    if (!currentUser) {
      if (path !== '/login') {
        const msg = expectedRoleForPath(path)
          ? 'Please sign in to access your IIST Central Library account.'
          : '';
        history.replaceState(null, '', '/login');
        window.entLogin.renderLoginPage(handleAuthenticated, msg);
      } else {
        window.entLogin.renderLoginPage(handleAuthenticated);
      }
      return;
    }

    const reqRole = expectedRoleForPath(path);
    if (reqRole && reqRole !== currentUser.role) {
      // Strictly block cross-role portal access!
      const correctRoute = routeForRole(currentUser.role);
      toast(`Access denied: ${currentUser.role} cannot access ${path}. Redirected to ${correctRoute}.`, 'error');
      history.replaceState(null, '', correctRoute);
      renderRolePortal(currentUser);
      return;
    }

    if (wasDenied) {
      history.replaceState(null, '', routeForRole(currentUser.role));
      toast(`Access denied for the requested dashboard. Redirected to your authorized portal.`, 'error');
    } else if (path === '/login' || path === '/dashboard') {
      const dest = routeForRole(currentUser.role);
      history.replaceState(null, '', dest);
    }
    renderRolePortal(currentUser);
  }

  window.entRouter = { logout, refreshUser: boot };
  window.addEventListener('popstate', boot);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) boot();
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
