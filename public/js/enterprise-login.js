(function () {
  'use strict';

  const { esc, api, toast, openModal, closeModal } = window.entUI;

  function renderLoginPage(onSuccess, prefillError = '') {
    const root = document.getElementById('portalRoot');

    root.innerHTML = `
      <div class="ent-login-page">
        <aside class="ent-login-aside">
          <div>
            <a href="/#home" class="ent-brand-lockup">
              <span class="ent-crest" aria-hidden="true"><i></i><i></i><i></i></span>
              <span>
                <strong class="ent-brand-title">LibraryPro</strong>
                <span class="ent-brand-sub">IIST Central Library</span>
              </span>
            </a>
          </div>
          <div class="ent-login-aside-copy">
            <h1>An institutional <em>reading room</em><br>built with quiet rigor.</h1>
            <p>Sign in once with your campus credentials. LibraryPro automatically verifies your institutional role and opens your designated portal.</p>
            <div class="ent-login-pillars">
              <div class="ent-login-pillar"><span>01</span> Automatic role-verified redirection after sign-in</div>
              <div class="ent-login-pillar"><span>02</span> Encrypted PBKDF2-SHA256 &amp; persistent session security</div>
              <div class="ent-login-pillar"><span>03</span> Connected directly to Floor 01 holdings &amp; digital folios</div>
            </div>
          </div>
          <div>
            <a href="/#home" class="ent-public-link">← Return to Library Home</a>
          </div>
        </aside>

        <main class="ent-login-main">
          <section class="ent-login-card" aria-labelledby="loginHeading">
            <h2 id="loginHeading">Welcome to LibraryPro</h2>
            <p>Sign in to access your IIST Central Library account.</p>

            <div id="loginErrorBox" class="ent-alert ent-alert-error" style="margin-bottom:16px;" ${prefillError ? '' : 'hidden'}>${esc(prefillError)}</div>

            <form class="ent-form" id="entLoginForm" novalidate>
              <div class="ent-field">
                <label for="loginIdentifier">Email Address or Student ID</label>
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
                  <input type="checkbox" id="loginRemember"> Remember Me
                </label>
                <button type="button" class="ent-link-btn" id="forgotPwBtn">Forgot Password?</button>
              </div>

              <button type="submit" class="ent-btn ent-btn-primary" id="loginSubmitBtn" style="width:100%;min-height:44px;">
                Sign In
              </button>
            </form>
          </section>
        </main>
      </div>
    `;

    const idInput = document.getElementById('loginIdentifier');
    const pwInput = document.getElementById('loginPassword');
    const errBox = document.getElementById('loginErrorBox');
    const submitBtn = document.getElementById('loginSubmitBtn');

    let isSubmitting = false;

    document.getElementById('togglePwBtn').addEventListener('click', (e) => {
      const show = pwInput.type === 'password';
      pwInput.type = show ? 'text' : 'password';
      e.currentTarget.textContent = show ? 'Hide' : 'Show';
      e.currentTarget.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });

    document.getElementById('forgotPwBtn').addEventListener('click', () => {
      openModal({
        title: 'Forgot Password',
        bodyHtml: `
          <form class="ent-form" id="forgotStep1">
            <div class="ent-field">
              <label for="fpIdentifier">Email Address or Student ID</label>
              <input class="ent-input" id="fpIdentifier" required placeholder="e.g. IIST26CS0001 or user@iist.edu">
            </div>
            <button type="submit" class="ent-btn ent-btn-primary" id="fpReqBtn">Request Reset Token</button>
          </form>
          <div id="fpResult" hidden></div>
          <form class="ent-form" id="forgotStep2" hidden style="margin-top:8px;padding-top:12px;border-top:1px solid var(--ent-border);">
            <div class="ent-field"><label for="fpToken">Reset Token</label><input class="ent-input" id="fpToken" required></div>
            <div class="ent-field"><label for="fpNewPw">New Password (min 8 characters)</label><input type="password" class="ent-input" id="fpNewPw" minlength="8" required></div>
            <button type="submit" class="ent-btn ent-btn-gold" id="fpConfirmBtn">Confirm Password Reset</button>
          </form>
        `,
        footerHtml: '<button type="button" class="ent-btn ent-btn-outline" id="fpClose">Close</button>',
        onMount(bd) {
          bd.querySelector('#fpClose').onclick = closeModal;
          bd.querySelector('#forgotStep1').onsubmit = async (ev) => {
            ev.preventDefault();
            const btn = bd.querySelector('#fpReqBtn');
            btn.disabled = true;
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
            } finally {
              btn.disabled = false;
            }
          };
          bd.querySelector('#forgotStep2').onsubmit = async (ev) => {
            ev.preventDefault();
            const btn = bd.querySelector('#fpConfirmBtn');
            btn.disabled = true;
            try {
              await api.post('/auth/reset-password', {
                token: bd.querySelector('#fpToken').value.trim(),
                newPassword: bd.querySelector('#fpNewPw').value,
              });
              toast('Password reset successfully. Sign in with your new password.');
              closeModal();
            } catch (err) {
              toast(err.message, 'error');
            } finally {
              btn.disabled = false;
            }
          };
        },
      });
    });

    document.getElementById('entLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isSubmitting) return;
      errBox.hidden = true;

      const identifier = idInput.value.trim();
      const password = pwInput.value;
      const rememberMe = document.getElementById('loginRemember').checked;

      if (!identifier || !password) {
        errBox.textContent = 'Please enter your Email Address or Student ID and password.';
        errBox.hidden = false;
        return;
      }

      if (password.length < 4) {
        errBox.textContent = 'Invalid credentials. Please verify your Email Address or Student ID and password.';
        errBox.hidden = false;
        return;
      }

      isSubmitting = true;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing in…';
      try {
        const res = await api.post('/auth/login', { identifier, password, rememberMe });
        toast(`Signed in as ${res.data.user.fullName}`);
        onSuccess(res.data.user, res.data.portalRoute);
      } catch (err) {
        errBox.textContent = err.message || 'Invalid credentials. Please check your Email Address or Student ID and password.';
        errBox.hidden = false;
      } finally {
        isSubmitting = false;
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign In';
      }
    });
  }

  window.entLogin = { renderLoginPage };
})();
