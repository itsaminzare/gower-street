// Copyright (c) 2026 Mohammadamin Zare, University College London. All rights reserved. See LICENSE.
// Account page: sign in (password, then an emailed code unless this device is trusted), create an account,
// reset a forgotten password, and manage the profile. All of it talks to /api/auth/* and /api/me*.
(() => {
  const box = document.getElementById("acct"), title = document.getElementById("acct-title"), lede = document.getElementById("acct-lede");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const next = new URLSearchParams(location.search).get("next") === "isa" ? "/isa" : null;

  async function api(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || "Something went wrong. Please try again."), { status: r.status });
    return d;
  }
  const head = (t, l) => { title.textContent = t; lede.textContent = l; document.title = `${t} · Gower Street`; };
  const field = (id, label, type = "text", extra = "") => `<label class="fld"><span>${label}</span><input id="${id}" type="${type}" ${extra} /></label>`;
  const err = () => `<p class="acct-err" role="alert" hidden></p>`;
  function showErr(form, msg) { const p = form.querySelector(".acct-err"); p.textContent = msg; p.hidden = !msg; }
  // Run a form's submit handler with the button busy and errors shown in place
  function onSubmit(form, fn) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const b = form.querySelector("button[type=submit]"), label = b.textContent;
      b.disabled = true; b.textContent = "Please wait…"; showErr(form, "");
      try { await fn(); } catch (x) { showErr(form, x.message); }
      finally { if (b.isConnected) { b.disabled = false; b.textContent = label; } }
    });
  }
  const val = (id) => document.getElementById(id).value;
  const done = () => { location.href = next || "/account"; };

  // ---- signed out
  function signIn(prefill = "") {
    head("Sign in", "Keep your ISA on every device. Your holdings are encrypted before we store them.");
    box.innerHTML = `<form id="f" novalidate>
      ${field("email", "Email", "email", `autocomplete="username" required value="${esc(prefill)}"`)}
      ${field("pw", "Password", "password", 'autocomplete="current-password" required')}
      <label class="chk"><input id="remember" type="checkbox" checked /><span>Keep me signed in for 30 days</span></label>
      ${err()}
      <button class="btn btn-primary" type="submit">Sign in</button>
      <p class="acct-links"><button type="button" class="link" id="to-forgot">Forgot your password?</button></p>
    </form>
    <p class="acct-alt">New to Gower Street? <button type="button" class="link" id="to-signup">Create an account</button></p>`;
    const f = document.getElementById("f");
    onSubmit(f, async () => {
      const d = await api("POST", "/api/auth/login", { email: val("email"), password: val("pw"), remember: document.getElementById("remember").checked });
      if (d.ok) return done();
      code(d, "signin");
    });
    document.getElementById("to-signup").onclick = () => signUp(val("email"));
    document.getElementById("to-forgot").onclick = () => forgot(val("email"));
  }
  function signUp(prefill = "") {
    head("Create an account", "Free. Your holdings are encrypted before we store them, and you can delete everything at any time.");
    box.innerHTML = `<form id="f" novalidate>
      ${field("name", "Your name", "text", 'autocomplete="name" maxlength="80"')}
      ${field("email", "Email", "email", `autocomplete="email" required value="${esc(prefill)}"`)}
      ${field("pw", "Password", "password", 'autocomplete="new-password" required minlength="10"')}
      <p class="hint">At least 10 characters. A few words strung together works well.</p>
      <label class="chk"><input id="remember" type="checkbox" checked /><span>Keep me signed in for 30 days</span></label>
      ${err()}
      <button class="btn btn-primary" type="submit">Create account</button>
      <p class="hint">By creating an account you agree to our <a href="/terms">terms</a>. Our <a href="/privacy">privacy notice</a> explains how we handle your data.</p>
    </form>
    <p class="acct-alt">Already have an account? <button type="button" class="link" id="to-signin">Sign in</button></p>`;
    onSubmit(document.getElementById("f"), async () => {
      const d = await api("POST", "/api/auth/signup", { name: val("name"), email: val("email"), password: val("pw"), remember: document.getElementById("remember").checked });
      code(d, "signup");
    });
    document.getElementById("to-signin").onclick = () => signIn(val("email"));
  }
  // Second step: the 6-digit code from the email
  function code(d, kind) {
    let challenge = d.challenge;
    head("Check your email", `We sent a 6-digit code to ${d.sentTo}. It expires in 10 minutes.`);
    box.innerHTML = `<form id="f" novalidate>
      ${field("code", "Code", "text", 'inputmode="numeric" autocomplete="one-time-code" maxlength="7" required class="code"')}
      <label class="chk"><input id="trust" type="checkbox" /><span>Trust this device for 30 days<br /><small>Skips the code on this device. Don't tick this on a shared computer.</small></span></label>
      ${err()}
      <button class="btn btn-primary" type="submit">${kind === "signup" ? "Create account" : "Sign in"}</button>
      <p class="acct-links"><button type="button" class="link" id="resend">Send a new code</button> · <button type="button" class="link" id="back">Start again</button></p>
    </form>`;
    const f = document.getElementById("f"), input = document.getElementById("code");
    input.focus();
    onSubmit(f, async () => {
      await api("POST", kind === "signup" ? "/api/auth/signup/verify" : "/api/auth/login/verify", { challenge, code: input.value, trust: document.getElementById("trust").checked });
      done();
    });
    document.getElementById("resend").onclick = async () => {
      try { const r = await api("POST", "/api/auth/resend", { challenge }); challenge = r.challenge; showErr(f, ""); lede.textContent = `We sent a new code to ${r.sentTo}.`; }
      catch (x) { showErr(f, x.message); }
    };
    document.getElementById("back").onclick = () => (kind === "signup" ? signUp() : signIn());
  }
  function forgot(prefill = "") {
    head("Reset your password", "We'll email you a code. Resetting signs you out on every other device.");
    box.innerHTML = `<form id="f" novalidate>
      ${field("email", "Email", "email", `autocomplete="email" required value="${esc(prefill)}"`)}
      ${err()}
      <button class="btn btn-primary" type="submit">Email me a code</button>
    </form>
    <p class="acct-alt"><button type="button" class="link" id="to-signin">Back to sign in</button></p>`;
    onSubmit(document.getElementById("f"), async () => {
      const d = await api("POST", "/api/auth/forgot", { email: val("email") });
      head("Check your email", `If there's an account for ${d.sentTo}, we've sent it a 6-digit code.`);
      box.innerHTML = `<form id="f" novalidate>
        ${field("code", "Code", "text", 'inputmode="numeric" autocomplete="one-time-code" maxlength="7" required class="code"')}
        ${field("pw", "New password", "password", 'autocomplete="new-password" required minlength="10"')}
        <p class="hint">At least 10 characters.</p>
        ${err()}
        <button class="btn btn-primary" type="submit">Set new password</button>
      </form>`;
      onSubmit(document.getElementById("f"), async () => {
        await api("POST", "/api/auth/forgot/verify", { challenge: d.challenge, code: val("code"), password: val("pw") });
        done();
      });
    });
    document.getElementById("to-signin").onclick = () => signIn(val("email"));
  }

  // ---- signed in: the profile
  function profile(me) {
    const first = (me.name || "").split(" ")[0];
    head(first ? `Hello, ${first}` : "Your account", "Your details, your password, and your saved ISA.");
    const n = me.holdings?.length || 0;
    box.innerHTML = `
      <div class="acct-sec">
        <h3>Your ISA</h3>
        <p>${n ? `${n} holding${n === 1 ? "" : "s"} saved to your account${me.holdingsUpdated ? `, last changed ${new Date(me.holdingsUpdated).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}.` : "Nothing saved yet. Add your holdings on My ISA and they'll be saved here."}</p>
        <a class="btn btn-primary btn-sm" href="/isa">Open My ISA <span class="arr">→</span></a>
      </div>
      <form class="acct-sec" id="f-name" novalidate>
        <h3>Name</h3>
        ${field("name", "Your name", "text", `autocomplete="name" maxlength="80" value="${esc(me.name)}"`)}
        ${err()}
        <button class="btn btn-ghost btn-sm" type="submit">Save name</button>
      </form>
      <form class="acct-sec" id="f-email" novalidate>
        <h3>Email</h3>
        <p>Signed in as <b>${esc(me.email)}</b>. Codes are sent here.</p>
        ${field("new-email", "New email", "email", 'autocomplete="email"')}
        ${field("email-pw", "Your password", "password", 'autocomplete="current-password"')}
        ${err()}
        <button class="btn btn-ghost btn-sm" type="submit">Change email</button>
      </form>
      <form class="acct-sec" id="f-pw" novalidate>
        <h3>Password</h3>
        ${field("cur-pw", "Current password", "password", 'autocomplete="current-password"')}
        ${field("new-pw", "New password", "password", 'autocomplete="new-password" minlength="10"')}
        <p class="hint">Changing it signs you out on your other devices.</p>
        ${err()}
        <button class="btn btn-ghost btn-sm" type="submit">Change password</button>
      </form>
      <div class="acct-sec">
        <h3>Devices</h3>
        <p>Sign out on every other browser and stop trusting them, if you've lost a device or used a shared computer.</p>
        <p class="acct-ok" hidden id="everywhere-ok">Done. Only this browser is still signed in.</p>
        <div class="acct-row"><button class="btn btn-ghost btn-sm" id="everywhere">Sign out other devices</button><button class="btn btn-ghost btn-sm" id="signout">Sign out</button></div>
      </div>
      <form class="acct-sec danger" id="f-del" novalidate>
        <h3>Delete account</h3>
        <p>Deletes your account and your saved holdings from our database straight away. This can't be undone. Holdings saved in this browser stay here until you clear them.</p>
        ${field("del-pw", "Your password", "password", 'autocomplete="current-password"')}
        ${err()}
        <button class="btn btn-danger btn-sm" type="submit">Delete my account</button>
      </form>`;
    const ok = (form, msg) => { showErr(form, ""); const p = document.createElement("p"); p.className = "acct-ok"; p.textContent = msg; form.querySelector(".acct-ok")?.remove(); form.querySelector(".acct-err").before(p); };
    const fName = document.getElementById("f-name");
    onSubmit(fName, async () => { const r = await api("PATCH", "/api/me", { name: val("name") }); ok(fName, "Saved."); head(r.name ? `Hello, ${r.name.split(" ")[0]}` : "Your account", lede.textContent); });
    const fEmail = document.getElementById("f-email");
    onSubmit(fEmail, async () => {
      const d = await api("POST", "/api/me/email", { email: val("new-email"), password: val("email-pw") });
      fEmail.innerHTML = `<h3>Email</h3><p>We sent a 6-digit code to ${esc(d.sentTo)}.</p>${field("email-code", "Code", "text", 'inputmode="numeric" autocomplete="one-time-code" maxlength="7" class="code"')}${err()}<button class="btn btn-ghost btn-sm" type="submit">Confirm new email</button>`;
      fEmail.replaceWith(fEmail.cloneNode(true)); // drop the old submit handler
      const f2 = document.getElementById("f-email");
      document.getElementById("email-code").focus();
      onSubmit(f2, async () => { await api("POST", "/api/me/email/verify", { challenge: d.challenge, code: val("email-code") }); profile(await api("GET", "/api/me")); });
    });
    const fPw = document.getElementById("f-pw");
    onSubmit(fPw, async () => { await api("POST", "/api/me/password", { current: val("cur-pw"), password: val("new-pw") }); fPw.reset(); ok(fPw, "Password changed. Your other devices have been signed out."); });
    document.getElementById("everywhere").onclick = async () => { await api("POST", "/api/me/signout-everywhere", {}); document.getElementById("everywhere-ok").hidden = false; };
    document.getElementById("signout").onclick = async () => { await api("POST", "/api/auth/logout", {}); signIn(); };
    const fDel = document.getElementById("f-del");
    onSubmit(fDel, async () => {
      if (!confirm("Delete your Gower Street account and saved holdings? This can't be undone.")) return;
      await api("DELETE", "/api/me", { password: val("del-pw") });
      head("Account deleted", "Your account and saved holdings have been removed from our database.");
      box.innerHTML = `<p>You can keep using My ISA without an account: holdings are then saved only in your browser.</p><a class="btn btn-primary" href="/isa">Open My ISA</a>`;
    });
  }

  (async () => {
    try {
      const cfg = await api("GET", "/api/auth/config");
      if (!cfg.enabled) {
        head("Accounts are coming soon", "For now, My ISA saves your holdings in this browser, with no sign-up needed.");
        box.innerHTML = `<a class="btn btn-primary" href="/isa">Open My ISA <span class="arr">→</span></a>`;
        return;
      }
      if (cfg.signedIn) profile(await api("GET", "/api/me"));
      else if (new URLSearchParams(location.search).get("new")) signUp(); else signIn();
    } catch (e) { box.innerHTML = `<p class="acct-err" role="alert">${esc(e.message)}</p>`; }
  })();
})();
