// auth-utils.js
// Globals exposed: logout(), requireRole(role), getLoggedUser()
// Include this file on pages that use logout or role guards via:
// <script src="auth-utils.js"></script>

(function () {
  const MAIN_SELECTOR = 'index.html'; // main role-chooser page

  // ✅ Updated Logout: supports optional redirectPage parameter
  // Usage: logout('student-dashboard.html') or logout() for default
  function logout(redirectPage = MAIN_SELECTOR) {
    try {
      localStorage.removeItem('loggedInUser');
    } catch (e) {
      console.warn('logout error', e);
    }
    // Use replace() so back button won't return to protected page
    window.location.replace(redirectPage);
  }

  // Return logged-in user object or null
  function getLoggedUser() {
    try {
      return JSON.parse(localStorage.getItem('loggedInUser') || 'null');
    } catch (e) {
      return null;
    }
  }

  // Require role: accepts string or array of strings (case-insensitive)
  // If not satisfied -> redirect to MAIN_SELECTOR and return false
  function requireRole(requiredRole) {
    const u = getLoggedUser();
    if (!u || !u.role) {
      window.location.replace(MAIN_SELECTOR);
      return false;
    }
    if (!requiredRole) return true;

    const actual = String(u.role).toLowerCase();
    if (Array.isArray(requiredRole)) {
      const ok = requiredRole.map(r => String(r).toLowerCase()).includes(actual);
      if (!ok) {
        window.location.replace(MAIN_SELECTOR);
        return false;
      }
    } else {
      if (String(requiredRole).toLowerCase() !== actual) {
        window.location.replace(MAIN_SELECTOR);
        return false;
      }
    }
    return true;
  }

  // Expose globally
  window.logout = logout;
  window.getLoggedUser = getLoggedUser;
  window.requireRole = requireRole;

  // Convenience: any element with [data-logout] will call logout()
  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest && ev.target.closest('[data-logout]');
    if (btn) {
      ev.preventDefault();
      logout(); // default behavior
    }
  });
})();
