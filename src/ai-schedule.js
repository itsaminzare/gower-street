// Copyright (c) 2026 Mohammadamin Zare, University College London. All rights reserved. See LICENSE.
// Decides when the AI jobs run by themselves. Every run costs money, so with nobody on the site each job runs
// once a day; while someone is here, a job runs again once its last result is a few hours old.
export const HOUR = 3600e3;
const hours = (v, d) => (Number(v) > 0 ? Number(v) : d) * HOUR;
const jobs = [];
let lastVisit = 0;

export function isDue({ now, last, lastTry, lastVisit, busy, idle }) {
  if (now - lastTry < Math.min(HOUR, busy)) return false; // a failed run waits before trying again
  return now - last >= (now - lastVisit < HOUR ? busy : idle);
}

/** run() starts the job; it may return "not-ready" to be asked again a minute later. last() is when it last succeeded (ms). */
export function schedule(env, { run, last, firstCheckMs }) {
  const job = { run, last, lastTry: 0, ready: false, busy: hours(env.AI_BUSY_HOURS, 3), idle: hours(env.AI_IDLE_HOURS, 24) };
  jobs.push(job);
  setTimeout(() => { job.ready = true; check(job); }, firstCheckMs);
}

async function check(job) {
  const now = Date.now();
  if (!job.ready || !isDue({ now, last: job.last() || 0, lastTry: job.lastTry, lastVisit, busy: job.busy, idle: job.idle })) return;
  job.lastTry = now;
  if ((await job.run(now - lastVisit < HOUR ? "visitor on the site" : "daily update")) === "not-ready") job.lastTry = 0;
}
setInterval(() => jobs.forEach(check), 60_000).unref();

/** Called when a page asks for live data */
export function visited() { lastVisit = Date.now(); jobs.forEach(check); }
