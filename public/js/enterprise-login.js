(function () {
  'use strict';

  const { esc, api, toast, openModal, closeModal } = window.entUI;

  function renderLoginPage(onSuccess, prefillError = '') {
    const root = document.getElementById('portalRoot');
    let selectedRole = 'STUDENT';

    root.innerHTML = `
      <div class="ent-login-page">
        <aside class="ent-login-aside">
          <div>
            <a href="/" class="ent-brand-lockup">
              <span class="ent-crest" aria-hidden="true"><i></i><i></i><i></i></span>
              <span>
                <strong class="ent-brand-title">LibraryPro</strong>
                <span class="ent-brand-sub">IIST Central Library</span>
              </span>
            </a>
          </div>
          <div class="ent-login-aside-copy">
            <h1>Academic knowledge,<br>governed with precision.</h1>
            <p>Sign in with your verified IIST Central Library credentials to access your assigned portal — Administration, Circulation Desk, or Student Reading Room.</p>
            <div class="ent-login-pillars">
              <div class="ent-login-pillar"><span>01</span> PostgreSQL-backed circulation, inventory &amp; audit trail</div>
              <div class="ent-login-pillar"><span>02</span> PBKDF2-SHA256 authenticated sessions &amp; strict RBAC</div>
              <div class="ent-login-pillar"><span>03</span> Connected to the 200+ page digital folio reader</div>
            </div>
          </div>
          <div>
            <a href="/" class="ent-public-link">← Return to Public Digital Library</a>
          </div>
        </aside>

        <main class="ent-login-main">
          <section class="ent-login-card" aria-labelledby="loginHeading">
            <h2 id="loginHeading">Sign in to LibraryPro</h2>
            <p>Select your portal role and enter your campus credentials.</p>

            <div class="ent-role-tabs" role="group" aria-label="Portal role selection">
              <button type="button" class="ent-role-tab" data-role-tab="ADMIN" aria-pressed="false">Administrator</button>
              <button type="button" class="ent-role-tab" data-role-tab="LIBRARIAN" aria-pressed="false">Librarian</button>
              <button type="button" class="ent-role-tab" data-role-tab="STUDENT" aria-pressed="true">Student</button>
            </div>

            <div id="loginErrorBox" class="ent-alert ent-alert-error" ${prefillError ? '' : 'hidden'}>${esc(prefillError)}</div>

            <form class="ent-form" id="entLoginForm" novalidate>
              <div class="ent-field">
                <label for="loginIdentifier" id="loginIdentifierLabel">Student ID or Email</label>
                <input type="text" class="ent-input" id="loginIdentifier" autocomplete="username" placeholder="e.g. IIST26CS0001 or name@iist.edu" required>
              </div>

              <div class="ent-field">
                <label for="loginPassword">Password</label>
                <div class="ent-pw-wrap">
                  <input type="password" class="ent-input" id="loginPassword" autocomplete="current-password" placeholder="Enter your password" required>
                  <button type="button" class="ent-pw-toggle" id="togglePwBtn" aria-label="Show password">Show</button>
                </div>
              </div>

              <div class="ent-form-row">
                <label class="ent-checkbox">
                  <input type="checkbox" id="loginRemember"> Remember me for 30 days
                </label>
                <button type="button" class="ent-link-btn" id="forgotPwBtn">Forgot password?</button>
              </div>

              <button type="submit" class="ent-btn ent-btn-primary" id="loginSubmitBtn" style="width:100%;min-height:42px;">
                Sign in securely
              </button>
            </form>
          </section>
        </main>
      </div>
    `;

    const roleTabs = root.querySelectorAll('[data-role-tab]');
    const idLabel = document.getElementById('loginIdentifierLabel');
    const idInput = document.getElementById('loginIdentifier');
    const pwInput = document.getElementById('loginPassword');
    const errBox = document.getElementById('loginErrorBox');
    const submitBtn = document.getElementById('loginSubmitBtn');

    function setRole(role) {
      selectedRole = role;
      roleTabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.roleTab === role)));
      if (role === 'STUDENT') {
        idLabel.textContent = 'Student ID or Email';
        idInput.placeholder = 'e.g. IIST26CS0001 or student@iist.edu';
      } else if (role === 'LIBRARIAN') {
        idLabel.textContent = 'Librarian ID or Email';
        idInput.placeholder = 'e.g. LIB260001 or librarian@iist.edu';
      } else {
        idLabel.textContent = 'Administrator Email or Username';
        idInput.placeholder = 'e.g. admin@iist.edu';
      }
      errBox.hidden = true;
    }

    roleTabs.forEach((btn) => btn.addEventListener('click', () => setRole(btn.dataset.roleTab)));

    document.getElementById('togglePwBtn').addEventListener('click', (e) => {
      const show = pwInput.type === 'password';
      pwInput.type = show ? 'text' : 'password';
      e.currentTarget.textContent = show ? 'Hide' : 'Show';
    });

    document.getElementById('forgotPwBtn').addEventListener('click', () => {
      openModal({
        title: 'Reset Password',
        bodyHtml: `
          <form class="ent-form" id="forgotStep1">
            <div class="ent-field">
              <label for="fpIdentifier">Enter your Email or Student ID</label>
              <input class="ent-input" id="fpIdentifier" required placeholder="e.g. IIST26CS0001 or user@iist.edu">
            </div>
            <button type="submit" class="ent-btn ent-btn-primary">Request Reset Token</button>
          </form>
          <div id="fpResult" hidden></div>
          <form class="ent-form" id="forgotStep2" hidden style="margin-top:8px;padding-top:12px;border-top:1px solid var(--ent-border);">
            <div class="ent-field">
              <label for="fpToken">Reset Token</label>
              <input class="ent-input" id="fpToken" required>
            </div>
            <div class="ent-field">
              <label for="fpNewPw">New Password (min 8 characters)</label>
              <input type="password" class="ent-input" id="fpNewPw" minlength="8" required>
            </div>
            <button type="submit" class="ent-btn ent-btn-gold">Confirm Password Reset</button>
          </form>
        `,
        footerHtml: '<button type="button" class="ent-btn ent-btn-outline" id="fpClose">Close</button>',
        onMount(bd) {
          bd.querySelector('#fpClose').onclick = closeModal;
          bd.querySelector('#forgotStep1').onsubmit = async (ev) => {
            ev.preventDefault();
            try {
              const res = await api.post('/auth/forgot-password', { identifier: bd.querySelector('#fpIdentifier').value.trim() });
              const d = res.data || {};
              const box = bd.querySelector('#fpResult');
              box.hidden = false;
              box.className = 'ent-alert ent-alert-info';
              box.innerHTML = `<p style="margin:0;">${esc(d.message)}</p>${d.resetToken ? `<p style="margin:6px 0 0;font-family:var(--ent-mono);font-size:.78rem;">Token: <strong>${esc(d.resetToken)}</strong></p>` : ''}`;
              if (d.resetToken) bd.querySelector('#fpToken').value = d.resetToken;
              bd.querySelector('#forgotStep2').hidden = false;
            } catch (err) {
              toast(err.message, 'error');
            }
          };
          bd.querySelector('#forgotStep2').onsubmit = async (ev) => {
            ev.preventDefault();
            try {
              await api.post('/auth/reset-password', {
                token: bd.querySelector('#fpToken').value.trim(),
                newPassword: bd.querySelector('#fpNewPw').value,
              });
              toast('Password reset successfully. Sign in with your new password.');
              closeModal();
            } catch (err) {
              toast(err.message, 'error');
            }
          };
        },
      });
    });

    document.getElementById('entLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      const identifier = idInput.value.trim();
      const password = pwInput.value;
      const rememberMe = document.getElementById('loginRemember').checked;

      if (!identifier || !password) {
        errBox.textContent = 'Please enter both your Email / Student ID and password.';
        errBox.hidden = false;
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Authenticating…';
      try {
        const res = await api.post('/auth/login', {
          identifier,
          password,
          role: selectedRole,
          rememberMe,
        });
        toast(`Welcome back, ${res.data.user.fullName}`);
        onSuccess(res.data.user, res.data.portalRoute);
      } catch (err) {
        errBox.textContent = err.message || 'Authentication failed.';
        errBox.hidden = false;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign in securely';
      }
    });
  }

  window.entLogin = { renderLoginPage };
})();

