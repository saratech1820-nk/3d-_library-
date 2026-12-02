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
    try {
      await api.post('/auth/logout');
    } catch {}
    currentUser = null;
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
    try {
      const res = await api.get('/auth/me');
      currentUser = res.data.user;
    } catch {
      currentUser = null;
    }

    if (!currentUser) {
      if (path !== '/login') {
        const msg = expectedRoleForPath(path)
          ? 'Authentication required to access ' + path + '.'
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

    if (path === '/login' || path === '/dashboard') {
      const dest = routeForRole(currentUser.role);
      history.replaceState(null, '', dest);
    }
    renderRolePortal(currentUser);
  }

  window.entRouter = { logout, refreshUser: boot };
  window.addEventListener('popstate', boot);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
