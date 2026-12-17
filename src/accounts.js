// Copyright (c) 2026 Mohammadamin Zare, University College London. All rights reserved. See LICENSE.
// Accounts for My ISA: email + password, then a 6-digit code by email on every sign-in
// (skipped on a device the person chose to trust for 30 days). Holdings are encrypted before they are stored.
//
// Environment:
//   DATABASE_URL     Postgres connection string (e.g. a free Neon database). Required in production.
//   AUTH_SECRET      long random string; keys for codes, sessions and holdings encryption are derived from it.
//   BREVO_API_KEY or RESEND_API_KEY, with EMAIL_FROM   sends the codes.
//   ACCOUNTS_DEV=1   local testing only: stores accounts in data/accounts-dev.json and prints codes to the
//                    console instead of emailing them. Refused on Render.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { log } from "./util.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DAY = 864e5;
const SESSION_SHORT = 12 * 3600e3, SESSION_LONG = 30 * DAY, TRUST = 30 * DAY, CODE_TTL = 10 * 60e3;
export const accounts = { enabled: false, reason: "not configured", email: null };
let store = null, keys = null, sendEmail = null, dev = false;

// ---------------------------------------------------------------- keys and hashing
const hmac = (key, s) => crypto.createHmac("sha256", key).update(s).digest("base64url");
const token = () => crypto.randomBytes(32).toString("base64url");
const scrypt = (pw, salt) => new Promise((ok, fail) => crypto.scrypt(pw.normalize("NFKC"), salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? fail(e) : ok(k))));
async function hashPassword(pw) { const salt = crypto.randomBytes(16); return `s1$${salt.toString("base64url")}$${(await scrypt(pw, salt)).toString("base64url")}`; }
async function checkPassword(pw, stored) {
  const [, salt, hash] = String(stored || "").split("$");
  if (!salt || !hash) { await scrypt(pw, "timing-pad"); return false; }
  const a = await scrypt(pw, Buffer.from(salt, "base64url")), b = Buffer.from(hash, "base64url");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function seal(obj, userId) { // AES-256-GCM, bound to the user id so a blob cannot be moved to another account
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", keys.data, iv);
  c.setAAD(Buffer.from(userId));
  const ct = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}
function open(blob, userId) {
  if (!blob) return null;
  const b = Buffer.from(blob, "base64"), d = crypto.createDecipheriv("aes-256-gcm", keys.data, b.subarray(0, 12));
  d.setAAD(Buffer.from(userId)); d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"));
}

// ---------------------------------------------------------------- storage: Postgres, or a local file for testing
function pgStore(url) {
  let pool = null;
  const q = async (sql, args) => {
    if (!pool) {
      const { default: pg } = await import("pg");
      pool = new pg.Pool({ connectionString: url, max: 4, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } });
    }
    return (await pool.query(sql, args)).rows;
  };
  return {
    async init() {
      await q(`create table if not exists gs_users (id text primary key, email text unique not null, data jsonb not null, created timestamptz default now())`);
      await q(`create table if not exists gs_tokens (hash text primary key, user_id text not null references gs_users(id) on delete cascade, kind text not null, expires timestamptz not null)`);
      await q(`delete from gs_tokens where expires < now()`);
    },
    userByEmail: async (email) => (await q(`select id, email, data from gs_users where email = $1`, [email]))[0] || null,
    userById: async (id) => (await q(`select id, email, data from gs_users where id = $1`, [id]))[0] || null,
    createUser: async (u) => q(`insert into gs_users (id, email, data) values ($1, $2, $3)`, [u.id, u.email, u.data]),
    saveUser: async (u) => q(`update gs_users set email = $2, data = $3 where id = $1`, [u.id, u.email, u.data]),
    deleteUser: async (id) => q(`delete from gs_users where id = $1`, [id]),
    putToken: async (hash, userId, kind, expires) => q(`insert into gs_tokens (hash, user_id, kind, expires) values ($1, $2, $3, $4)`, [hash, userId, kind, new Date(expires)]),
    getToken: async (hash, kind) => (await q(`select user_id from gs_tokens where hash = $1 and kind = $2 and expires > now()`, [hash, kind]))[0]?.user_id || null,
    dropToken: async (hash) => q(`delete from gs_tokens where hash = $1`, [hash]),
    dropTokens: async (userId, keepHash = "") => q(`delete from gs_tokens where user_id = $1 and hash <> $2`, [userId, keepHash]),
  };
}
function fileStore() {
  const file = path.join(root, "data", "accounts-dev.json");
  let db = { users: {}, tokens: {} };
  try { db = JSON.parse(fs.readFileSync(file, "utf8")); } catch { /* first run */ }
  const persist = () => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(db, null, 1)); };
  const live = (t) => t && t.expires > Date.now();
  return {
    async init() {},
    userByEmail: async (email) => Object.values(db.users).find((u) => u.email === email) || null,
    userById: async (id) => db.users[id] || null,
    createUser: async (u) => { if (Object.values(db.users).some((x) => x.email === u.email)) throw Object.assign(new Error("duplicate"), { code: "23505" }); db.users[u.id] = structuredClone(u); persist(); },
    saveUser: async (u) => { if (Object.values(db.users).some((x) => x.email === u.email && x.id !== u.id)) throw Object.assign(new Error("duplicate"), { code: "23505" }); db.users[u.id] = structuredClone(u); persist(); },
    deleteUser: async (id) => { delete db.users[id]; for (const [h, t] of Object.entries(db.tokens)) if (t.userId === id) delete db.tokens[h]; persist(); },
    putToken: async (hash, userId, kind, expires) => { db.tokens[hash] = { userId, kind, expires }; persist(); },
    getToken: async (hash, kind) => { const t = db.tokens[hash]; return live(t) && t.kind === kind ? t.userId : null; },
    dropToken: async (hash) => { delete db.tokens[hash]; persist(); },
    dropTokens: async (userId, keepHash = "") => { for (const [h, t] of Object.entries(db.tokens)) if (t.userId === userId && h !== keepHash) delete db.tokens[h]; persist(); },
  };
}

// ---------------------------------------------------------------- email
function emailSender(env) {
  const from = env.EMAIL_FROM, name = env.EMAIL_FROM_NAME || "Gower Street";
  if (env.BREVO_API_KEY && from) return { provider: "Brevo", send: async (to, subject, text, html) => {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", { method: "POST", headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: { email: from, name }, to: [{ email: to }], subject, textContent: text, htmlContent: html }) });
    if (!r.ok) throw new Error(`Brevo ${r.status}: ${(await r.text()).slice(0, 200)}`);
  } };
  if (env.RESEND_API_KEY && from) return { provider: "Resend", send: async (to, subject, text, html) => {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: `${name} <${from}>`, to: [to], subject, text, html }) });
    if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
  } };
  if (dev) return { provider: "console (ACCOUNTS_DEV)", send: async (to, subject, text) => log("accounts", `[dev email to ${to}] ${subject}: ${text.split("\n")[0]}`) };
  return null;
}
const WHY = { signin: "to finish signing in", signup: "to confirm your email and create your account", reset: "to reset your password", change: "to confirm your new email address", delete: "to delete your account" };
async function mailCode(to, code, purpose) {
  const subject = `${code} is your Gower Street code`;
  const text = `Your Gower Street code is ${code}\n\nEnter it ${WHY[purpose]}. It expires in 10 minutes.\n\nIf this wasn't you, you can ignore this email; nothing changes without the code.`;
  const html = `<div style="font-family:Inter,Arial,sans-serif;color:#10241a;max-width:460px"><p style="font-size:15px">Your Gower Street code is</p>
<p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:8px 0 16px">${code}</p>
<p style="font-size:14px;color:#3d5246">Enter it ${WHY[purpose]}. It expires in 10 minutes.</p>
<p style="font-size:13px;color:#6b7f73">If this wasn't you, you can ignore this email; nothing changes without the code.</p></div>`;
  await sendEmail.send(to, subject, text, html);
}

// ---------------------------------------------------------------- codes and rate limits (in memory: a restart just means asking for a new code)
const codes = new Map(); // challenge id -> { purpose, email, userId, codeHash, expires, tries, data }
const hits = new Map();  // key -> [times]
function limited(key, max, windowMs) {
  const now = Date.now(), list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) { hits.set(key, list); return true; }
  list.push(now); hits.set(key, list); return false;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, c] of codes) if (c.expires < now) codes.delete(k);
  for (const [k, l] of hits) if (!l.some((t) => now - t < DAY)) hits.delete(k);
}, 10 * 60e3).unref();

async function issueCode(purpose, email, userId, ip, data = {}) {
  if (limited(`code:${email}`, 5, 3600e3) || limited(`codeip:${ip}`, 15, 3600e3)) throw httpError(429, "Too many codes requested. Wait a few minutes and try again.");
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, "0"), id = token();
  codes.set(id, { purpose, email, userId, codeHash: hmac(keys.code, `${id}:${code}`), expires: Date.now() + CODE_TTL, tries: 0, data });
  await mailCode(email, code, purpose);
  return id;
}
function takeCode(id, code, purpose) {
  const c = codes.get(String(id || ""));
  if (!c || c.purpose !== purpose || c.expires < Date.now()) throw httpError(400, "That code has expired. Ask for a new one.");
  const ok = crypto.timingSafeEqual(Buffer.from(c.codeHash), Buffer.from(hmac(keys.code, `${id}:${String(code || "").replace(/\D/g, "")}`)));
  if (!ok) {
    if (++c.tries >= 5) { codes.delete(id); throw httpError(400, "Too many wrong codes. Ask for a new one."); }
    throw httpError(400, "That code is not right. Check the email and try again.");
  }
  codes.delete(id);
  return c;
}

// ---------------------------------------------------------------- helpers
const httpError = (status, message) => Object.assign(new Error(message), { status });
const normEmail = (e) => String(e || "").trim().toLowerCase();
const validEmail = (e) => e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
function passwordProblem(pw, email) {
  pw = String(pw || "");
  if (pw.length < 10) return "Use at least 10 characters for your password.";
  if (pw.length > 200) return "That password is too long.";
  if (pw.toLowerCase().includes(email.split("@")[0]) && email.split("@")[0].length >= 4) return "Your password shouldn't contain your email address.";
  if (/^(.)\1+$/.test(pw) || ["password12", "1234567890", "qwertyuiop", "gowerstreet"].some((w) => pw.toLowerCase().startsWith(w))) return "That password is too easy to guess.";
  return null;
}
const cleanName = (n) => String(n || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
const mask = (email) => { const [u, d] = email.split("@"); return `${u.slice(0, 2)}${"•".repeat(Math.max(1, Math.min(6, u.length - 2)))}@${d}`; };
function cleanHoldings(h) { // [[symbol, pounds], ...]: the same shape the page keeps in the browser
  if (!Array.isArray(h) || h.length > 100) throw httpError(400, "Holdings must be a list of up to 100 items.");
  return h.map((x) => [String(x?.[0] || "").slice(0, 20), Math.max(0, Math.min(1e9, Number(x?.[1]) || 0))]).filter(([s]) => /^[A-Za-z0-9.\-^=]+$/.test(s));
}
function profile(u) {
  let holdings = null;
  try { holdings = open(u.data.holdings, u.id); } catch { holdings = null; }
  return { name: u.data.name || "", email: u.email, created: u.data.created, holdings, holdingsUpdated: u.data.holdingsUpdated || null };
}

// cookies
const parseCookies = (req) => Object.fromEntries(String(req.headers.cookie || "").split(";").map((c) => c.trim().split("=")).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join("="))]));
const secure = (req) => req.headers["x-forwarded-proto"] === "https" || !!process.env.RENDER;
function cookie(req, name, value, maxAgeMs) {
  const parts = [`${name}=${value}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (secure(req)) parts.push("Secure");
  if (maxAgeMs != null) parts.push(`Max-Age=${Math.max(0, Math.round(maxAgeMs / 1000))}`);
  return parts.join("; ");
}
async function startSession(req, res, userId, remember, trustDevice) {
  const sid = token(), set = [];
  await store.putToken(hmac(keys.session, sid), userId, "session", Date.now() + (remember ? SESSION_LONG : SESSION_SHORT));
  set.push(cookie(req, "gs_sid", sid, remember ? SESSION_LONG : null)); // not remembered: ends when the browser closes
  if (trustDevice) {
    const td = token();
    await store.putToken(hmac(keys.session, td), userId, "trust", Date.now() + TRUST);
    set.push(cookie(req, "gs_td", td, TRUST));
  }
  res.setHeader("Set-Cookie", set);
}
async function currentUser(req) {
  const sid = parseCookies(req).gs_sid;
  if (!sid) return null;
  const hash = hmac(keys.session, sid), id = await store.getToken(hash, "session");
  if (!id) return null;
  const u = await store.userById(id);
  return u ? { u, hash } : null;
}
async function trusted(req, userId) {
  const td = parseCookies(req).gs_td;
  return !!td && (await store.getToken(hmac(keys.session, td), "trust")) === userId;
}

// ---------------------------------------------------------------- setup
export async function startAccounts(env) {
  dev = env.ACCOUNTS_DEV === "1";
  if (dev && env.RENDER) { dev = false; log("accounts", "ACCOUNTS_DEV is ignored on Render"); }
  const secret = env.AUTH_SECRET || (dev ? "dev-only-secret-not-for-production" : "");
  if (secret.length < 32) return Object.assign(accounts, { reason: "AUTH_SECRET (32+ characters) not set" });
  const k = (label) => Buffer.from(crypto.hkdfSync("sha256", secret, "gower-street-accounts", label, 32));
  keys = { code: k("codes"), session: k("sessions"), data: k("holdings") };
  if (env.DATABASE_URL) store = pgStore(env.DATABASE_URL);
  else if (dev) store = fileStore();
  else return Object.assign(accounts, { reason: "DATABASE_URL not set" });
  sendEmail = emailSender(env);
  if (!sendEmail) return Object.assign(accounts, { reason: "no email sender: set BREVO_API_KEY or RESEND_API_KEY, and EMAIL_FROM" });
  try { await store.init(); }
  catch (e) { log("accounts", "database error:", e.message); return Object.assign(accounts, { reason: "database unreachable" }); }
  Object.assign(accounts, { enabled: true, reason: null, email: sendEmail.provider });
  log("accounts", `accounts on: ${env.DATABASE_URL ? "Postgres" : "local file (dev)"}, email via ${sendEmail.provider}`);
}

// ---------------------------------------------------------------- routes
export async function handleAccounts(req, res, p, { json, readBody, clientIp }) {
  if (!p.startsWith("/api/auth/") && p !== "/api/me" && !p.startsWith("/api/me/")) return false;
  res.setHeader("Cache-Control", "no-store");
  if (p === "/api/auth/config") { // tells pages whether to offer accounts, and whether this browser is signed in (no 401 noise)
    let signedIn = false;
    if (accounts.enabled) try { signedIn = !!(await currentUser(req)); } catch { /* database blip: treat as signed out */ }
    json(res, 200, { enabled: accounts.enabled, signedIn }); return true;
  }
  if (!accounts.enabled) { json(res, 503, { error: "Accounts are not switched on yet." }); return true; }
  try {
    const ip = clientIp(req);
    let body = {};
    if (req.method !== "GET") {
      // Changes only from our own pages: JSON bodies (which other sites cannot send without asking) and a matching Origin
      if (!String(req.headers["content-type"] || "").startsWith("application/json")) throw httpError(415, "Send JSON.");
      const origin = req.headers.origin;
      if (origin && new URL(origin).host !== req.headers.host) throw httpError(403, "Cross-site request refused.");
      try { body = await readBody(req); } catch { throw httpError(400, "Bad request."); }
    }
    const route = `${req.method} ${p}`;

    // --- create an account: email + password, confirmed by a code
    if (route === "POST /api/auth/signup") {
      const email = normEmail(body.email), name = cleanName(body.name);
      if (!validEmail(email)) throw httpError(400, "Enter a valid email address.");
      const bad = passwordProblem(body.password, email); if (bad) throw httpError(400, bad);
      if (limited(`signup:${ip}`, 10, 3600e3)) throw httpError(429, "Too many attempts. Try again later.");
      if (await store.userByEmail(email)) throw httpError(409, "There's already an account with that email. Sign in instead.");
      const challenge = await issueCode("signup", email, null, ip, { name, pw: await hashPassword(String(body.password)), remember: !!body.remember });
      json(res, 200, { challenge, sentTo: mask(email) }); return true;
    }
    if (route === "POST /api/auth/signup/verify") {
      const c = takeCode(body.challenge, body.code, "signup");
      const u = { id: crypto.randomUUID(), email: c.email, data: { name: c.data.name, pw: c.data.pw, created: new Date().toISOString() } };
      try { await store.createUser(u); } catch (e) { if (e.code === "23505") throw httpError(409, "There's already an account with that email. Sign in instead."); throw e; }
      await startSession(req, res, u.id, c.data.remember, !!body.trust);
      log("accounts", "new account");
      json(res, 200, { ok: true }); return true;
    }

    // --- sign in: password, then a code unless this device is trusted
    if (route === "POST /api/auth/login") {
      const email = normEmail(body.email);
      if (limited(`login:${ip}`, 20, 15 * 60e3) || limited(`login:${email}`, 10, 15 * 60e3)) throw httpError(429, "Too many attempts. Wait 15 minutes and try again.");
      const u = validEmail(email) ? await store.userByEmail(email) : null;
      const ok = await checkPassword(String(body.password || ""), u?.data.pw); // runs even with no account, so timing doesn't tell
      if (!u || !ok) throw httpError(401, "That email and password don't match.");
      if (await trusted(req, u.id)) { await startSession(req, res, u.id, !!body.remember, false); json(res, 200, { ok: true }); return true; }
      const challenge = await issueCode("signin", u.email, u.id, ip, { remember: !!body.remember });
      json(res, 200, { challenge, sentTo: mask(u.email) }); return true;
    }
    if (route === "POST /api/auth/login/verify") {
      const c = takeCode(body.challenge, body.code, "signin");
      if (!(await store.userById(c.userId))) throw httpError(400, "That account no longer exists.");
      await startSession(req, res, c.userId, c.data.remember, !!body.trust);
      json(res, 200, { ok: true }); return true;
    }
    if (route === "POST /api/auth/resend") {
      const c = codes.get(String(body.challenge || ""));
      if (!c) throw httpError(400, "That code has expired. Start again.");
      codes.delete(body.challenge);
      const challenge = await issueCode(c.purpose, c.email, c.userId, ip, c.data);
      json(res, 200, { challenge, sentTo: mask(c.email) }); return true;
    }

    // --- forgotten password: a code to the email, then a new password; signs out everywhere
    if (route === "POST /api/auth/forgot") {
      const email = normEmail(body.email);
      if (!validEmail(email)) throw httpError(400, "Enter a valid email address.");
      const u = await store.userByEmail(email);
      // Same answer whether or not there is an account, so this can't be used to find out who has one
      const challenge = u ? await issueCode("reset", u.email, u.id, ip) : (limited(`code:${email}`, 5, 3600e3), token());
      json(res, 200, { challenge, sentTo: mask(email) }); return true;
    }
    if (route === "POST /api/auth/forgot/verify") {
      const c = takeCode(body.challenge, body.code, "reset");
      const u = await store.userById(c.userId); if (!u) throw httpError(400, "That account no longer exists.");
      const bad = passwordProblem(body.password, u.email); if (bad) throw httpError(400, bad);
      u.data.pw = await hashPassword(String(body.password)); u.data.pwChanged = new Date().toISOString();
      await store.saveUser(u); await store.dropTokens(u.id);
      await startSession(req, res, u.id, false, false);
      json(res, 200, { ok: true }); return true;
    }

    if (route === "POST /api/auth/logout") {
      const sid = parseCookies(req).gs_sid;
      if (sid) await store.dropToken(hmac(keys.session, sid));
      res.setHeader("Set-Cookie", cookie(req, "gs_sid", "", 0));
      json(res, 200, { ok: true }); return true;
    }

    // --- everything below needs a signed-in user
    const me = await currentUser(req);
    if (!me) { json(res, 401, { error: "Not signed in." }); return true; }
    const u = me.u;

    if (route === "GET /api/me") { json(res, 200, profile(u)); return true; }
    if (route === "PATCH /api/me") {
      if ("name" in body) u.data.name = cleanName(body.name);
      await store.saveUser(u); json(res, 200, profile(u)); return true;
    }
    if (route === "PUT /api/me/holdings") {
      u.data.holdings = seal(cleanHoldings(body.holdings), u.id); u.data.holdingsUpdated = new Date().toISOString();
      await store.saveUser(u); json(res, 200, { ok: true, holdingsUpdated: u.data.holdingsUpdated }); return true;
    }
    if (route === "POST /api/me/password") {
      if (!(await checkPassword(String(body.current || ""), u.data.pw))) throw httpError(401, "Your current password isn't right.");
      const bad = passwordProblem(body.password, u.email); if (bad) throw httpError(400, bad);
      u.data.pw = await hashPassword(String(body.password)); u.data.pwChanged = new Date().toISOString();
      await store.saveUser(u); await store.dropTokens(u.id, me.hash); // other devices are signed out and untrusted
      json(res, 200, { ok: true }); return true;
    }
    if (route === "POST /api/me/email") { // change email: password, then a code to the new address
      const email = normEmail(body.email);
      if (!validEmail(email)) throw httpError(400, "Enter a valid email address.");
      if (email === u.email) throw httpError(400, "That's already your email.");
      if (!(await checkPassword(String(body.password || ""), u.data.pw))) throw httpError(401, "Your password isn't right.");
      if (await store.userByEmail(email)) throw httpError(409, "Another account already uses that email.");
      const challenge = await issueCode("change", email, u.id, ip);
      json(res, 200, { challenge, sentTo: mask(email) }); return true;
    }
    if (route === "POST /api/me/email/verify") {
      const c = takeCode(body.challenge, body.code, "change");
      if (c.userId !== u.id) throw httpError(400, "That code is for a different account.");
      const old = u.email; u.email = c.email;
      try { await store.saveUser(u); } catch (e) { if (e.code === "23505") throw httpError(409, "Another account already uses that email."); throw e; }
      sendEmail.send(old, "Your Gower Street email was changed", `The email on your Gower Street account was changed to ${mask(c.email)}. If this wasn't you, reply to this email straight away.`,
        `<p style="font-family:Arial,sans-serif">The email on your Gower Street account was changed to ${mask(c.email)}. If this wasn't you, reply to this email straight away.</p>`).catch(() => {});
      json(res, 200, profile(u)); return true;
    }
    if (route === "POST /api/me/signout-everywhere") {
      await store.dropTokens(u.id, me.hash);
      json(res, 200, { ok: true }); return true;
    }
    if (route === "DELETE /api/me") {
      if (!(await checkPassword(String(body.password || ""), u.data.pw))) throw httpError(401, "Your password isn't right.");
      await store.deleteUser(u.id);
      res.setHeader("Set-Cookie", [cookie(req, "gs_sid", "", 0), cookie(req, "gs_td", "", 0)]);
      log("accounts", "account deleted");
      json(res, 200, { ok: true }); return true;
    }
    json(res, 404, { error: "Not found." }); return true;
  } catch (e) {
    if (!e.status) log("accounts", "error:", e.message);
    json(res, e.status || 500, { error: e.status ? e.message : "Something went wrong. Please try again." });
    return true;
  }
}
