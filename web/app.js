/**
 * Tap and Learn — σελίδες εγγράφου + hotspots.
 * ?debug=1 — ορατά κουτιά
 * ?editor=1 — χειροκίνητη σχεδίαση κουτιών, αποθήκευση στον browser, λήψη lesson.json
 */

const HS_STORAGE_KEY = "tap-and-learn-hotspots-v2";

const els = {
  pageImg: document.getElementById("page-img"),
  pageInner: document.getElementById("page-inner"),
  hotspotLayer: document.getElementById("hotspot-layer"),
  drawLayer: document.getElementById("draw-layer"),
  pageLabel: document.getElementById("page-label"),
  btnPrev: document.getElementById("btn-prev"),
  btnNext: document.getElementById("btn-next"),
  toastLabel: document.getElementById("toast-label"),
  editorPanel: document.getElementById("editor-panel"),
  editorDrawToggle: document.getElementById("editor-draw-toggle"),
  editorExport: document.getElementById("editor-export"),
  editorResetPage: document.getElementById("editor-reset-page"),
  editorResetAll: document.getElementById("editor-reset-all"),
  editorList: document.getElementById("editor-list"),
  editorHint: document.getElementById("editor-hint"),
  editorNew: document.getElementById("editor-new"),
  editorNewId: document.getElementById("editor-new-id"),
  editorNewLabel: document.getElementById("editor-new-label"),
  editorNewMessage: document.getElementById("editor-new-message"),
  editorNewSave: document.getElementById("editor-new-save"),
  editorNewCancel: document.getElementById("editor-new-cancel"),
};

const params = new URLSearchParams(window.location.search);
const editorMode = params.has("editor");

/** @type {object | null} */
let lessonFile = null;
/** @type {object} */
let lesson = { version: 1, title: "", pages: [] };
let pageIndex = 0;

let drawMode = false;
/** @type {{ x: number, y: number, w: number, h: number } | null} */
let pendingRect = null;
let drawPointerId = null;
/** @type {{ nx: number, ny: number } | null} */
let drawStart = null;
/** @type {HTMLDivElement | null} */
let drawPreviewEl = null;

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadHotspotOverrides() {
  try {
    return JSON.parse(localStorage.getItem(HS_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveHotspotOverrides(obj) {
  localStorage.setItem(HS_STORAGE_KEY, JSON.stringify(obj));
}

function mergeLessonFromFileAndStorage() {
  if (!lessonFile) return;
  lesson = deepClone(lessonFile);
  const o = loadHotspotOverrides();
  for (const p of lesson.pages) {
    if (Array.isArray(o[p.id])) p.hotspots = deepClone(o[p.id]);
  }
}

function getFileHotspotsForPageId(pageId) {
  const p = lessonFile?.pages?.find((x) => x.id === pageId);
  return p ? deepClone(p.hotspots) : [];
}

function showToast(text) {
  els.toastLabel.textContent = text;
}

function vibrateShort() {
  if (typeof navigator !== "undefined" && navigator.vibrate) {
    navigator.vibrate(12);
  }
}

function normFromClient(clientX, clientY) {
  const r = els.pageInner.getBoundingClientRect();
  const nx = (clientX - r.left) / r.width;
  const ny = (clientY - r.top) / r.height;
  return {
    nx: Math.min(1, Math.max(0, nx)),
    ny: Math.min(1, Math.max(0, ny)),
  };
}

function rectFromTwoPoints(a, b) {
  const x = Math.min(a.nx, b.nx);
  const y = Math.min(a.ny, b.ny);
  const w = Math.abs(b.nx - a.nx);
  const h = Math.abs(b.ny - a.ny);
  return { x, y, w, h };
}

function renderHotspots(page) {
  els.hotspotLayer.replaceChildren();
  els.hotspotLayer.hidden = false;

  for (const h of page.hotspots) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hotspot";
    btn.style.left = `${h.x * 100}%`;
    btn.style.top = `${h.y * 100}%`;
    btn.style.width = `${h.w * 100}%`;
    btn.style.height = `${h.h * 100}%`;
    btn.title = h.label;
    btn.setAttribute("aria-label", h.label);

    btn.addEventListener("click", (e) => {
      if (drawMode) return;
      e.preventDefault();
      vibrateShort();
      showToast(h.message);
      btn.classList.add("is-flash");
      window.setTimeout(() => btn.classList.remove("is-flash"), 280);
    });

    els.hotspotLayer.appendChild(btn);
  }
}

function updatePager() {
  const n = lesson.pages.length;
  els.btnPrev.disabled = pageIndex <= 0;
  els.btnNext.disabled = pageIndex >= n - 1;
  const p = lesson.pages[pageIndex];
  els.pageLabel.textContent = p ? `${pageIndex + 1} / ${n} — ${p.title}` : "—";
}

function clearDrawPreview() {
  if (drawPreviewEl?.parentNode) drawPreviewEl.remove();
  drawPreviewEl = null;
}

function updateDrawPreview(a, b) {
  const { x, y, w, h } = rectFromTwoPoints(a, b);
  if (!drawPreviewEl) {
    drawPreviewEl = document.createElement("div");
    drawPreviewEl.className = "draw-preview";
    els.drawLayer.appendChild(drawPreviewEl);
  }
  drawPreviewEl.style.left = `${x * 100}%`;
  drawPreviewEl.style.top = `${y * 100}%`;
  drawPreviewEl.style.width = `${w * 100}%`;
  drawPreviewEl.style.height = `${h * 100}%`;
}

function setDrawMode(on) {
  drawMode = on;
  els.pageInner.classList.toggle("is-draw-mode", on);
  els.editorDrawToggle.textContent = on ? "Σχεδίαση: ON" : "Σχεδίαση: OFF";
  els.editorDrawToggle.setAttribute("aria-pressed", on ? "true" : "false");
  els.drawLayer.hidden = !on;
  if (!on) {
    clearDrawPreview();
    drawStart = null;
    drawPointerId = null;
    pendingRect = null;
    els.editorNew.hidden = true;
  }
  setEditorHint(on ? "Σύρε πάνω στη σελίδα για νέο κουτί." : "");
}

function setEditorHint(t) {
  els.editorHint.textContent = t;
}

function openNewHotspotForm(rect) {
  pendingRect = rect;
  const id = `hotspot-${Date.now()}`;
  els.editorNewId.value = id;
  els.editorNewLabel.value = "";
  els.editorNewMessage.value = "Μήνυμα όταν πατηθεί.";
  els.editorNew.hidden = false;
  els.editorNewLabel.focus();
}

function appendHotspotToStorage(pageId, hotspot) {
  const o = loadHotspotOverrides();
  if (!o[pageId]) o[pageId] = getFileHotspotsForPageId(pageId);
  o[pageId].push(hotspot);
  saveHotspotOverrides(o);
  mergeLessonFromFileAndStorage();
}

function deleteHotspotAt(pageId, index) {
  const o = loadHotspotOverrides();
  const base = getFileHotspotsForPageId(pageId);
  const list = [...(o[pageId] ?? base)];
  if (index < 0 || index >= list.length) return;
  list.splice(index, 1);
  if (list.length === 0) delete o[pageId];
  else o[pageId] = list;
  saveHotspotOverrides(o);
  mergeLessonFromFileAndStorage();
}

function resetHotspotsPage(pageId) {
  const o = loadHotspotOverrides();
  delete o[pageId];
  saveHotspotOverrides(o);
  mergeLessonFromFileAndStorage();
}

function resetHotspotsAll() {
  localStorage.removeItem(HS_STORAGE_KEY);
  mergeLessonFromFileAndStorage();
}

function refreshEditorList() {
  els.editorList.replaceChildren();
  if (!editorMode) return;
  const page = lesson.pages[pageIndex];
  if (!page) return;

  page.hotspots.forEach((h, index) => {
    const li = document.createElement("li");
    li.className = "editor-hotspot-item";
    const meta = document.createElement("div");
    meta.innerHTML = `<strong>${escapeHtml(h.label || h.id)}</strong><br /><span class="editor-hotspot-meta">${escapeHtml(h.id)} · x=${round4(h.x)} y=${round4(h.y)} w=${round4(h.w)} h=${round4(h.h)}</span>`;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "editor-hotspot-del";
    del.textContent = "Διαγραφή";
    del.addEventListener("click", () => {
      deleteHotspotAt(page.id, index);
      showPage(pageIndex);
      setEditorHint("Διαγράφηκε.");
    });
    li.appendChild(meta);
    li.appendChild(del);
    els.editorList.appendChild(li);
  });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function round4(n) {
  return (Math.round(n * 10000) / 10000).toFixed(4);
}

function showPage(i) {
  pageIndex = Math.max(0, Math.min(i, lesson.pages.length - 1));
  const page = lesson.pages[pageIndex];
  if (!page) return;

  const pageId = page.id;
  els.pageImg.alt = page.title;

  const applyWhenReady = () => {
    if (lesson.pages[pageIndex]?.id !== pageId) return;
    const cur = lesson.pages[pageIndex];
    renderHotspots(cur);
    refreshEditorList();
  };

  els.pageImg.onload = applyWhenReady;
  els.pageImg.src = page.image;
  if (els.pageImg.complete) applyWhenReady();

  updatePager();
  clearDrawPreview();
  if (!editorMode) showToast("Πάτα μια περιοχή στην εικόνα.");
}

function exportLessonJson() {
  mergeLessonFromFileAndStorage();
  const blob = new Blob([JSON.stringify(lesson, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "lesson.json";
  a.click();
  URL.revokeObjectURL(a.href);
  setEditorHint("Κατέβηκε lesson.json — αντικατέστησε το web/lesson.json στο project.");
}

function bindDrawLayer() {
  els.drawLayer.addEventListener("pointerdown", (e) => {
    if (!drawMode || e.button !== 0) return;
    e.preventDefault();
    drawPointerId = e.pointerId;
    drawStart = normFromClient(e.clientX, e.clientY);
    try {
      els.drawLayer.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  });

  els.drawLayer.addEventListener("pointermove", (e) => {
    if (!drawMode || e.pointerId !== drawPointerId || !drawStart) return;
    const cur = normFromClient(e.clientX, e.clientY);
    updateDrawPreview(drawStart, cur);
  });

  const finishDraw = (e) => {
    if (e.pointerId !== drawPointerId || !drawStart) return;
    const cur = normFromClient(e.clientX, e.clientY);
    const r = rectFromTwoPoints(drawStart, cur);
    drawStart = null;
    drawPointerId = null;
    try {
      els.drawLayer.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    clearDrawPreview();
    const minW = 0.012;
    const minH = 0.012;
    if (r.w < minW || r.h < minH) {
      setEditorHint("Πολύ μικρό κουτί — δοκίμασε μεγαλύτερο σύρσιμο.");
      return;
    }
    openNewHotspotForm(r);
    setEditorHint("Συμπλήρωσε id / label / message και αποθήκευση.");
  };

  els.drawLayer.addEventListener("pointerup", finishDraw);
  els.drawLayer.addEventListener("pointercancel", finishDraw);
}

function initEditor() {
  els.editorPanel.hidden = false;
  document.body.classList.add("debug-hotspots");

  els.editorDrawToggle.addEventListener("click", () => setDrawMode(!drawMode));

  els.editorExport.addEventListener("click", () => exportLessonJson());

  els.editorResetPage.addEventListener("click", () => {
    const pid = lesson.pages[pageIndex]?.id;
    if (!pid) return;
    resetHotspotsPage(pid);
    showPage(pageIndex);
    setEditorHint("Επαναφορά σελίδας από το lesson.json του project.");
  });

  els.editorResetAll.addEventListener("click", () => {
    resetHotspotsAll();
    showPage(pageIndex);
    setEditorHint("Όλα τα overrides διαγράφηκαν.");
  });

  els.editorNewCancel.addEventListener("click", () => {
    pendingRect = null;
    els.editorNew.hidden = true;
    setEditorHint("");
  });

  els.editorNewSave.addEventListener("click", () => {
    if (!pendingRect) return;
    const page = lesson.pages[pageIndex];
    if (!page) return;
    const id = els.editorNewId.value.trim() || `hotspot-${Date.now()}`;
    const label = els.editorNewLabel.value.trim() || id;
    const message = els.editorNewMessage.value.trim() || "…";
    const hotspot = {
      id,
      label,
      message,
      x: pendingRect.x,
      y: pendingRect.y,
      w: pendingRect.w,
      h: pendingRect.h,
    };
    appendHotspotToStorage(page.id, hotspot);
    pendingRect = null;
    els.editorNew.hidden = true;
    showPage(pageIndex);
    setEditorHint("Αποθηκεύτηκε στον browser (localStorage). Κάνε «Λήψη lesson.json» για μόνιμο αρχείο.");
  });

  bindDrawLayer();
  setDrawMode(false);
}

async function loadLesson() {
  const res = await fetch("lesson.json", { cache: "no-store" });
  if (!res.ok) throw new Error(`lesson.json: ${res.status}`);
  lessonFile = await res.json();
  if (!lessonFile.pages?.length) throw new Error("Άδειο lesson.pages");
  mergeLessonFromFileAndStorage();
  showPage(0);
  if (editorMode) initEditor();
}

els.btnPrev.addEventListener("click", () => showPage(pageIndex - 1));
els.btnNext.addEventListener("click", () => showPage(pageIndex + 1));

window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") showPage(pageIndex - 1);
  if (e.key === "ArrowRight") showPage(pageIndex + 1);
});

if (params.has("debug")) {
  document.body.classList.add("debug-hotspots");
}

loadLesson().catch((err) => {
  console.error(err);
  showToast(`Σφάλμα φόρτωσης: ${err.message}`);
});
