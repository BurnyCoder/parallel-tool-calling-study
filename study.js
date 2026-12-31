// Only aggregate numbers are served on Pages. The local inspector uses textContent.
"use strict";
const el = id => document.getElementById(id);
let data, mode = "scores";

function choose(first, second, showFirst) {
  el(first).setAttribute("aria-pressed", String(showFirst));
  el(second).setAttribute("aria-pressed", String(!showFirst));
}
function example(same) {
  choose("same", "different", same);
  el("tool").textContent = same ? 'weather("Tokyo")' : 'local_time("Tokyo")';
  el("illustration").textContent = same ? "Two independent weather lookups" : "Independent weather and time lookups";
  el("example").textContent = same
    ? "Illustration · Both cities are known before either call returns."
    : "Illustration · The time lookup needs no weather result.";
}
el("same").onclick = () => example(true);
el("different").onclick = () => example(false);

const numeric = Number.isFinite;
const number = n => numeric(n) ? n.toLocaleString("en-US", {maximumFractionDigits: 4}) : "Pending";
const money = n => numeric(n) ? "$" + n.toFixed(3) : "Pending";
const metric = n => numeric(n) ? n.toFixed(2) + "%" : "Pending";
const score = n => numeric(n) ? metric(100 * n) : '<span class="faint">Pending</span>';
function change(before, after) {
  if (!numeric(before) || !numeric(after)) return '<span class="faint">Pending</span>';
  const delta = 100 * (after - before);
  const value = delta !== 0 && Math.abs(delta) < .005 ? "<0.005" : Math.abs(delta).toFixed(2);
  return '<span class="' + (delta > 0 ? "gain" : delta < 0 ? "loss" : "") + '">' +
    (delta > 0 ? "+" : delta < 0 ? "−" : "") + value + "</span>";
}
function trace(run, name) {
  const completed = number(run.completed);
  const scored = run.scored
    ? number(run.scored) + " scored · " + metric(100 * run.passes / run.scored) + " raw pass rate · " + number(run.truncated) + " truncated"
    : "Awaiting a fully scored category";
  return `<div class="trace">
    <div class="heading"><b>${name}</b><span>${completed} / 4,441 generated</span></div>
    <progress aria-label="${name} generation progress" value="${run.completed}" max="4441"></progress>
    <p class="faint">${run.invalid ? "Check duplicate or missing case IDs" : scored}</p>
  </div>`;
}
function compare() {
  choose("scores", "progress", mode === "scores");
  if (!data) return;
  const changes = [];
  el("pairs").innerHTML = ["off", "on"].map((name, i) => {
    const [base, final] = [data.runs[i], data.runs[i + 2]];
    const complete = [base, final].filter(r => numeric(r.overall) && numeric(r.parallel)).length;
    const rows = ["overall", "parallel"].map(key => {
      if (numeric(base[key]) && numeric(final[key])) changes.push(final[key] - base[key]);
      return `<tr><th scope="row">${key === "overall" ? "Overall" : "Parallel"}</th>
        <td>${score(base[key])}</td><td>${score(final[key])}</td><td>${change(base[key],final[key])}</td></tr>`;
    });
    const detail = mode === "scores"
      ? `<table aria-label="Thinking ${name}"><thead><tr><th>Measure</th><th>Original</th><th>Adapted</th><th>Δ points</th></tr></thead><tbody>${rows.join("")}</tbody></table>`
      : trace(base, "Original") + trace(final, "Adapted");
    return `<section class="panel"><div class="heading"><h3>Thinking ${name}</h3>
      <span class="tag">${complete} / 2 complete</span></div>${detail}</section>`;
  }).join("");
  el("decision").textContent = mode === "progress"
    ? "Raw pass rates cover scored cases only. The official overall score uses category weights."
    : changes.length !== 4
      ? "The test requires four positive changes. Scores appear after each full run. Pending values are unknown."
      : (changes.every(x => x > 0) ? "All four observed changes are positive." :
           `The study required gains on all four measures. ${changes.filter(x => x > 0).length} of 4 improved.`) +
        " Changes are in percentage points.";
}
for (const tab of ["scores", "progress"]) el(tab).onclick = () => { mode = tab; compare(); };

function chart(points) {
  if (points.length < 2) {
    el("chart").textContent = points.length ? "A second update will start the loss curve." : "Loss curve pending the first training updates";
    return;
  }
  const last = Math.max(...points.map(p => p[0]), 1);
  const peak = Math.max(...points.map(p => p[1]), .001);
  const path = points.map(([x, y]) => [46 + 380 * x / last, 91 - 78 * y / peak].join(",")).join(" ");
  el("chart").innerHTML = `<svg role="img" aria-label="Training loss in nats by step" viewBox="0 0 442 118">
    <path d="M46 13V91H427" fill="none" stroke="#7787a7"/>
    <polyline points="${path}" fill="none" stroke="#204dcc" stroke-width="2.5"/>
    <g fill="#314364" font-size="12"><text x="1" y="16">${peak.toFixed(2)}</text><text x="24" y="94">0</text>
    <text x="44" y="110">0</text><text x="205" y="110">Step</text><text x="427" y="110" text-anchor="end">${number(last)}</text></g>
  </svg>`;
}
function list(id, pairs) {
  el(id).innerHTML = pairs.map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join("");
}
function render() {
  compare();
  const t = data.train, r = data.resources;
  el("step").textContent = numeric(t.step) ? "Step " + number(t.step) + " / " + number(t.steps) : "Pending";
  chart(t.curve);
  const validating = numeric(t.validation_step) && t.validation_steps > 0;
  el("validation-step").textContent = validating
    ? number(t.validation_step) + " / " + number(t.validation_steps) + " batches"
    : "Pending";
  el("validation-progress").max = validating ? t.validation_steps : 1;
  el("validation-progress").value = validating ? t.validation_step : 0;
  list("train", [
    ["Last training batch · nats", number(t.loss)],
    ["Learning rate", numeric(t.learning_rate) ? t.learning_rate.toExponential(3) : "Pending"],
    ["Last validation batch · nats", number(t.validation)],
    ["Mean validation loss · nats", number(t.validation_mean)],
    ["Validation examples", number(t.validation_datums)],
    ["Total tokens processed", number(t.tokens)], ...(data.small ? [] : [["Tinker compute estimate", money(t.compute_usd)]])
  ]);
  list("costs", [
    ["Estimate incl. holds", money(r.total_usd)], ["RunPod ceiling so far", money(r.runpod_usd)],
    ...(data.small ? [] : [["Tinker compute", money(r.tinker_usd)]]),
    ["Simulator", money(r.simulator_usd)], ["Open simulator holds", money(r.simulator_hold_usd)],
    ["GPU utilization", metric(r.gpu_pct)], ["GPU memory · GiB", number(r.vram_gib)],
    ["CPU utilization", metric(r.cpu_pct)], ["System RAM · GiB", number(r.ram_gib)]
  ]);
  el("access").textContent = data.local ? "Private monitor · 5 s refresh" : "Public study snapshot";
  el("updated").textContent = new Date(data.generated).toUTCString();
  el("reader").hidden = !data.local;
  el("teacher").hidden = !teacherEnabled();
  if (el("teacher").hidden) clearTeacher();
}

// Keep private values out of HTML markup. Never include these requests in periodic refresh.
const teacherEnabled = () => data?.local && data.teacher_enabled && location.hostname === "127.0.0.1";
let teacherRequest;
function clearTeacher() {
  teacherRequest?.abort();
  teacherRequest = undefined;
  el("teacher-prefix").value = "";
  el("teacher-target").value = "";
  el("teacher-status").textContent = "Private content loads on request. Close this panel to clear it.";
}
async function loadTeacher(event) {
  event.preventDefault();
  clearTeacher();
  if (!teacherEnabled() || !el("teacher").open) return;
  const phase = el("teacher-phase").value;
  const index = el("teacher-position").valueAsNumber - 1;
  const controller = new AbortController();
  teacherRequest = controller;
  el("teacher-status").textContent = "Reading this batch locally…";
  try {
    const response = await fetch("teacher/" + phase + "/" + index, {
      cache: "no-store", credentials: "omit", signal: controller.signal,
      headers: {"X-Study-Inspector": "1"}
    });
    if (!response.ok) throw Error();
    const entry = await response.json();
    if (teacherRequest !== controller || !teacherEnabled() || !el("teacher").open) return;
    if (entry.status === "pending") {
      el("teacher-status").textContent = "No completed batch for this selection yet.";
    } else if (entry.status === "range") {
      el("teacher-status").textContent = "Choose an example from 1 to " + number(entry.count) + ".";
    } else if (entry.status === "ok") {
      el("teacher-status").textContent = (entry.phase === "train" ? "Training" : "Validation") +
        " batch " + number(entry.step) + " · Example " + number(entry.position + 1) +
        " of " + number(entry.count) + " · Load again to refresh.";
      el("teacher-prefix").value = entry.prefix;
      el("teacher-target").value = entry.target;
    } else throw Error();
  } catch {
    if (!controller.signal.aborted) {
      el("teacher-status").textContent = "Example unavailable. Check the local tokenizer and frozen training files.";
    }
  }
}
el("teacher-form").onsubmit = loadTeacher;
el("teacher-form").oninput = clearTeacher;
el("teacher").ontoggle = () => { if (!el("teacher").open) clearTeacher(); };
window.addEventListener("pagehide", clearTeacher);

async function fetchJSON(url) {
  const response = await fetch(url, {cache: "no-store"});
  if (!response.ok) throw Error("Status unavailable");
  return response.json();
}
async function inspectAttempt() {
  if (!data?.local || !el("reader").open) return;
  const slot = el("slot").value;
  const attempt = await fetchJSON("latest/" + slot);
  if (slot !== el("slot").value) return;
  el("request").textContent = JSON.stringify(attempt.request, null, 2) || "Awaiting the first request.";
  el("response").textContent = JSON.stringify(attempt.response ?? attempt.error, null, 2)
    || (attempt.request ? "Request in progress." : "Awaiting the first response.");
}
el("reader").ontoggle = el("slot").onchange = inspectAttempt;
async function refresh() {
  try {
    data = await fetchJSON(document.body.dataset.snapshot || "status.json");
    render();
    await inspectAttempt();
  } catch {
    el("updated").textContent = "Update unavailable. Values may be stale.";
  }
  if (data?.local || !data) setTimeout(refresh, 5000);
}
refresh();
