// Login + signup views.

(function () {
  function renderLogin(ctx, mount) {
    mount.innerHTML = `
      <div class="auth-shell">
        <div class="auth-card">
          <h1>Sign in</h1>
          <p class="auth-sub">Welcome back. Sign in to access your events.</p>

          <form id="loginForm" class="auth-form" novalidate>
            <label>Email
              <input type="email" id="loginEmail" required autocomplete="email" />
            </label>
            <label>Password
              <input type="password" id="loginPassword" required autocomplete="current-password" />
            </label>
            <button type="submit" class="btn btn-primary btn-block">Sign in</button>
          </form>

          <div class="auth-divider"><span>or</span></div>

          <button id="googleSignInBtn" class="btn btn-google btn-block">
            <span class="google-g">G</span> Continue with Google
          </button>

          <div class="auth-links">
            <a href="#/signup">Create an account</a>
            <a href="#" id="forgotPwLink">Forgot password?</a>
          </div>
        </div>
      </div>
    `;

    Shared.$('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type=submit]');
      btn.disabled = true;
      btn.textContent = 'Signing in...';
      try {
        const email = Shared.$('#loginEmail').value.trim();
        const pw = Shared.$('#loginPassword').value;
        await Auth.signIn(email, pw);
        Shared.toast('Signed in', 'success');
        Router.navigate('/');
      } catch (err) {
        Shared.toast(err.message || 'Sign-in failed', 'error');
        btn.disabled = false;
        btn.textContent = 'Sign in';
      }
    });

    Shared.$('#googleSignInBtn').addEventListener('click', async () => {
      try {
        await Auth.signInWithGoogle();
        Shared.toast('Signed in', 'success');
        Router.navigate('/');
      } catch (err) {
        Shared.toast(err.message || 'Google sign-in failed', 'error');
      }
    });

    Shared.$('#forgotPwLink').addEventListener('click', async (e) => {
      e.preventDefault();
      const email = Shared.$('#loginEmail').value.trim();
      if (!email) {
        Shared.toast('Enter your email above first, then click forgot password', 'info');
        return;
      }
      try {
        await Auth.sendPasswordReset(email);
        Shared.toast('Password reset email sent', 'success');
      } catch (err) {
        Shared.toast(err.message, 'error');
      }
    });
  }

  function renderSignup(ctx, mount) {
    mount.innerHTML = `
      <div class="auth-shell">
        <div class="auth-card">
          <h1>Create account</h1>
          <p class="auth-sub">Sign up to apply to events or take on a role you've been invited to.</p>

          <form id="signupForm" class="auth-form" novalidate>
            <label>Name
              <input type="text" id="signupName" required autocomplete="name" />
            </label>
            <label>Email
              <input type="email" id="signupEmail" required autocomplete="email" />
            </label>
            <label>Password (min 6 chars)
              <input type="password" id="signupPassword" required minlength="6" autocomplete="new-password" />
            </label>
            <button type="submit" class="btn btn-primary btn-block">Create account</button>
          </form>

          <div class="auth-divider"><span>or</span></div>

          <button id="googleSignUpBtn" class="btn btn-google btn-block">
            <span class="google-g">G</span> Continue with Google
          </button>

          <div class="auth-links">
            <a href="#/login">Already have an account? Sign in</a>
          </div>
        </div>
      </div>
    `;

    Shared.$('#signupForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type=submit]');
      btn.disabled = true;
      btn.textContent = 'Creating...';
      try {
        const name = Shared.$('#signupName').value.trim();
        const email = Shared.$('#signupEmail').value.trim();
        const pw = Shared.$('#signupPassword').value;
        await Auth.signUp(email, pw, name);
        Shared.toast('Account created', 'success');
        Router.navigate('/');
      } catch (err) {
        Shared.toast(err.message || 'Sign-up failed', 'error');
        btn.disabled = false;
        btn.textContent = 'Create account';
      }
    });

    Shared.$('#googleSignUpBtn').addEventListener('click', async () => {
      try {
        await Auth.signInWithGoogle();
        Shared.toast('Account created', 'success');
        Router.navigate('/');
      } catch (err) {
        Shared.toast(err.message || 'Google sign-up failed', 'error');
      }
    });
  }

  window.Views = window.Views || {};
  window.Views.login = renderLogin;
  window.Views.signup = renderSignup;
})();
