import { api, auth } from "./api.js";
import { state } from "./state.js";
import { openConfirm } from "./util.js";

export function renderAuth(el, onDone) {
  let mode = "login";

  const draw = (focusPrimary = false) => {
    const reg = mode === "register";
    el.hidden = false;

    const formPane = `
      <div class="auth-form-pane">
        <span class="auth-brand">Khata</span>
        <h1 id="auth-heading">${reg ? "Create Account" : "Login"}</h1>
        <p class="auth-sub">${reg ? "Fill out your details to get started." : "Sign in to your expense ledger."}</p>
        <form id="auth-form">
          ${reg ? `
            <label><span class="sr">Name</span>
              <input name="name" placeholder="Name" autocomplete="name" required maxlength="100">
            </label>` : ""}
          <label><span class="sr">Email</span>
            <input name="email" type="email" placeholder="Email" autocomplete="email" required maxlength="255">
          </label>
          <label><span class="sr">Password</span>
            <input name="password" type="password" placeholder="Password" required minlength="${reg ? 8 : 1}" maxlength="72"
              autocomplete="${reg ? "new-password" : "current-password"}">
            ${reg ? `<small class="muted">At least 8 characters.</small>` : ""}
          </label>
          <p class="form-error" role="alert"></p>
          <button class="btn primary auth-pill" type="submit">${reg ? "SIGN UP" : "Login"}</button>
        </form>
        ${!reg ? `<button type="button" class="auth-forgot" id="forgot-pw">Forgot Password?</button>` : ""}
      </div>`;

    const welcomePane = `
      <div class="auth-welcome-pane ${reg ? "curve-right" : "curve-left"}">
        <h2>${reg ? "Welcome Back!" : "New User?"}</h2>
        <p>${reg ? "Provide your personal details to use all features." : "Register yourself to explore all features."}</p>
        <button type="button" class="auth-switch-btn" data-switch="${reg ? "login" : "register"}">
          ${reg ? "SIGN IN" : "SIGN UP"}
        </button>
      </div>`;

    el.innerHTML = `
      <section class="auth-split ${reg ? "is-register" : "is-login"}" aria-labelledby="auth-heading">
        ${reg ? welcomePane + formPane : formPane + welcomePane}
      </section>`;

    el.querySelector("[data-switch]").onclick = () => {
      mode = reg ? "login" : "register";
      draw(true);
    };

    const forgotBtn = el.querySelector("#forgot-pw");
    if (forgotBtn) {
      forgotBtn.onclick = () => {
        openConfirm({
          title: "Password reset",
          message: "Self-service email reset is not configured on this local server. Once logged in, you can update your password anytime under Settings.",
          confirmLabel: "Got it",
          danger: false,
          onConfirm: async () => {},
        });
      };
    }

    const form = el.querySelector("#auth-form");
    const submitBtn = form.querySelector('button[type="submit"]');
    if (focusPrimary) {
      form.querySelector("input")?.focus();
    }

    form.onsubmit = async (e) => {
      e.preventDefault();
      const err = el.querySelector(".form-error");
      err.textContent = "";
      submitBtn.disabled = true;
      submitBtn.setAttribute("aria-busy", "true");
      try {
        const res = await api.post(`/api/auth/${reg ? "register" : "login"}`, Object.fromEntries(new FormData(form)));
        auth.set(res.access_token);
        state.user = res.user;
        el.hidden = true;
        onDone();
      } catch (ex) {
        err.textContent = ex.message;
        submitBtn.disabled = false;
        submitBtn.removeAttribute("aria-busy");
      }
    };
  };
  draw();
}
