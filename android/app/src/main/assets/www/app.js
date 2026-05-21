/**
 * Tap and Learn — reader (reader.html): σελίδες + διαδραστικά κουτιά.
 * ?lesson=lesson.json — ποιο βιβλίο (από homepage)
 * ?editor=1 — επεξεργασία κουτιών (κρυφό από παιδιά)
 * ?debug=1 — ορατά κουτιά
 */

/** Μετα-δεδομένα στο ίδιο αντικείμενο localStorage: υπογραφή baseline hotspots από lesson.json ανά page.id */
const HS_META_KEY = "__baselineSig";

const params = new URLSearchParams(window.location.search);
const editorMode = params.has("editor");
/** APK στο κινητό: μόνο lesson.json από assets, όχι παλιά localStorage του browser. */
const isNativeApp = /TapAndLearnApp/i.test(navigator.userAgent);

/** @type {string} */
let lessonPath = resolveLessonPath();

function resolveLessonPath() {
  const lesson = params.get("lesson")?.trim();
  if (lesson) return lesson;
  return "lesson.json";
}

function hsStorageKey() {
  const slug = lessonPath.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "") || "default";
  return `tap-and-learn-hotspots-v2:${slug}`;
}

function lsDigestKey() {
  const slug = lessonPath.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "") || "default";
  return `tap-and-learn-lesson-digest:${slug}`;
}

const READER_HINT = "Πάτα στην εικόνα!";

const ZOOM_MIN = 1;
const ZOOM_MAX = 3;
const ZOOM_STEP = 0.25;

let pageZoom = 1;
/** @type {Map<number, { x: number, y: number }>} */
const pinchPointers = new Map();
let pinchStartDist = 0;
let pinchStartZoom = 1;
let pinchActive = false;

const SWIPE_MIN_PX = 50;
const SWIPE_DOM_RATIO = 1.35;
/** @type {{ x: number; y: number; id: number } | null} */
let swipePtr = null;

const els = {
  pageImg: document.getElementById("page-img"),
  pageInner: document.getElementById("page-inner"),
  pageViewport: document.getElementById("page-viewport"),
  pageZoomHost: document.getElementById("page-zoom-host"),
  btnZoomIn: document.getElementById("zoom-in"),
  btnZoomOut: document.getElementById("zoom-out"),
  zoomLabel: document.getElementById("zoom-label"),
  hotspotLayer: document.getElementById("hotspot-layer"),
  drawLayer: document.getElementById("draw-layer"),
  pageProgress: document.getElementById("page-progress"),
  pageDots: document.getElementById("page-dots"),
  readerTitle: document.getElementById("reader-title"),
  btnPrev: document.getElementById("btn-prev"),
  btnNext: document.getElementById("btn-next"),
  readerScroll: document.getElementById("reader-scroll"),
  readerChrome: document.getElementById("reader-chrome"),
  pagerFab: document.getElementById("pager-fab"),
  pagerFabLabel: document.getElementById("pager-fab-label"),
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
  editLayer: document.getElementById("edit-layer"),
  editorSelected: document.getElementById("editor-selected"),
  editorSelId: document.getElementById("editor-sel-id"),
  editorSelLabel: document.getElementById("editor-sel-label"),
  editorSelMessage: document.getElementById("editor-sel-message"),
  editorSelX: document.getElementById("editor-sel-x"),
  editorSelY: document.getElementById("editor-sel-y"),
  editorSelW: document.getElementById("editor-sel-w"),
  editorSelH: document.getElementById("editor-sel-h"),
  editorSelSave: document.getElementById("editor-sel-save"),
  editorSelClear: document.getElementById("editor-sel-clear"),
};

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

/** @type {number | null} */
let selectedHotspotIndex = null;

/** @type {{ kind: string; handle: string; startPtr: { nx: number; ny: number }; startRect: { x: number; y: number; w: number; h: number }; previewRect: { x: number; y: number; w: number; h: number }; pointerId: number; captureEl: Element } | null} */
let activeEditDrag = null;

const MIN_HRECT = 0.012;

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadHotspotOverrides() {
  try {
    return JSON.parse(localStorage.getItem(hsStorageKey()) || "{}");
  } catch {
    return {};
  }
}

function saveHotspotOverrides(obj) {
  if (isNativeApp) return;
  localStorage.setItem(hsStorageKey(), JSON.stringify(obj));
}

function hasUnexportedOverrides() {
  if (isNativeApp) return false;
  const o = loadHotspotOverrides();
  return Object.keys(o).some((k) => k !== HS_META_KEY && Array.isArray(o[k]));
}

function refreshEditorExportWarning() {
  const el = document.getElementById("editor-pending-export");
  if (!el) return;
  el.hidden = !hasUnexportedOverrides();
}

/** Σταθερή υπογραφή των hotspots όπως στο αρχείο lesson.json (όχι overrides). Αν αλλάξει το αρχείο, τα overrides για τη σελίδα ακυρώνονται. */
function hotspotBaselineSignature(hotspots) {
  const rows = (hotspots || []).map((h) => ({
    id: h.id,
    x: h.x,
    y: h.y,
    w: h.w,
    h: h.h,
    label: h.label,
    message: h.message,
    sound: h.sound ?? "",
  }));
  rows.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return JSON.stringify(rows);
}

/** Σταθερή υπογραφή όλων των σελίδων/hotspots όπως στο τρέχον lesson.json (μόνο για σύγκριση digest). */
function digestLessonHotspots(lf) {
  if (!lf?.pages) return "";
  return lf.pages
    .map((p) => {
      const hs = [...(p.hotspots || [])].sort((a, b) => String(a.id).localeCompare(String(b.id)));
      return `${p.id}:${JSON.stringify(hs)}`;
    })
    .join("|");
}

/** @param {Record<string, unknown>} o @param {string} pageId */
function setPageBaselineMeta(o, pageId) {
  if (!lessonFile) return;
  if (!o[HS_META_KEY] || typeof o[HS_META_KEY] !== "object") o[HS_META_KEY] = {};
  const fp = lessonFile.pages.find((x) => x.id === pageId);
  /** @type {Record<string, string>} */
  const meta = /** @type {Record<string, string>} */ (o[HS_META_KEY]);
  meta[pageId] = hotspotBaselineSignature(fp?.hotspots || []);
}

function mergeLessonFromFileAndStorage() {
  if (!lessonFile) return;
  lesson = deepClone(lessonFile);
  if (isNativeApp) return;
  const o = loadHotspotOverrides();
  /** @type {Record<string, string>} */
  const meta =
    o[HS_META_KEY] && typeof o[HS_META_KEY] === "object"
      ? { .../** @type {Record<string, string>} */ (o[HS_META_KEY]) }
      : {};
  let dirty = false;

  for (const p of lesson.pages) {
    const fp = lessonFile.pages.find((x) => x.id === p.id);
    const sig = hotspotBaselineSignature(fp?.hotspots || []);
    if (Array.isArray(o[p.id])) {
      if (meta[p.id] !== sig) {
        delete o[p.id];
        delete meta[p.id];
        dirty = true;
      } else {
        p.hotspots = deepClone(o[p.id]);
      }
    }
  }
  for (const key of Object.keys(meta)) {
    if (key === HS_META_KEY) continue;
    if (!lesson.pages.some((pg) => pg.id === key)) {
      delete meta[key];
      dirty = true;
    }
  }
  o[HS_META_KEY] = meta;
  if (dirty) saveHotspotOverrides(o);
}

function getFileHotspotsForPageId(pageId) {
  const p = lessonFile?.pages?.find((x) => x.id === pageId);
  return p ? deepClone(p.hotspots) : [];
}

function showToast(text) {
  els.toastLabel.textContent = text;
}

function updateZoomUi() {
  if (els.zoomLabel) els.zoomLabel.textContent = `${Math.round(pageZoom * 100)}%`;
  if (els.btnZoomOut) els.btnZoomOut.disabled = pageZoom <= ZOOM_MIN + 0.001;
  if (els.btnZoomIn) els.btnZoomIn.disabled = pageZoom >= ZOOM_MAX - 0.001;
}

function isLandscape() {
  return window.matchMedia("(orientation: landscape)").matches;
}

/** Βάση μεγέθους σελίδας πριν το zoom (portrait: πλήρες πλάτος, landscape: γέμισμα οθόνης). */
function getPageLayoutBase() {
  const vw = els.pageViewport?.clientWidth ?? 0;
  const vh = els.pageViewport?.clientHeight ?? 0;
  const natW = els.pageImg?.naturalWidth ?? 0;
  const natH = els.pageImg?.naturalHeight ?? 0;
  if (vw <= 0) return null;
  if (!natW || !natH) {
    const oh = els.pageImg?.offsetHeight || 1;
    return { baseW: vw, baseH: oh };
  }
  if (isLandscape() && vh > 0) {
    const fit = Math.min(vw / natW, vh / natH);
    return { baseW: natW * fit, baseH: natH * fit };
  }
  const baseW = vw;
  return { baseW, baseH: (vw * natH) / natW };
}

function centerPageInViewport() {
  if (!isLandscape() || !els.pageViewport) return;
  const vp = els.pageViewport;
  vp.scrollLeft = Math.max(0, (vp.scrollWidth - vp.clientWidth) / 2);
  vp.scrollTop = Math.max(0, (vp.scrollHeight - vp.clientHeight) / 2);
}

function layoutPageZoom() {
  if (!els.pageViewport || !els.pageZoomHost || !els.pageInner) return;
  const base = getPageLayoutBase();
  if (!base) return;
  const z = pageZoom;
  const landscape = isLandscape();
  els.pageInner.style.width = `${base.baseW}px`;
  els.pageInner.style.transform = `scale(${z})`;
  els.pageInner.style.transformOrigin = "top center";
  els.pageZoomHost.style.width = `${base.baseW * z}px`;
  els.pageZoomHost.style.height = `${Math.max(1, base.baseH * z)}px`;
  updateZoomUi();
  syncViewportOverflow();
  if (landscape && z <= 1) {
    requestAnimationFrame(() => {
      centerPageInViewport();
      syncViewportOverflow();
    });
  }
}

function syncViewportOverflow() {
  if (!els.pageViewport) return;
  const allowPan =
    pageZoom > 1 ||
    (isLandscape() &&
      (els.pageViewport.scrollWidth > els.pageViewport.clientWidth + 2 ||
        els.pageViewport.scrollHeight > els.pageViewport.clientHeight + 2));
  els.pageViewport.style.overflow = allowPan ? "auto" : "hidden";
}

function setPageZoom(z) {
  pageZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
  layoutPageZoom();
}

function resetPageZoom() {
  setPageZoom(1);
  if (els.pageViewport) {
    if (isLandscape()) {
      requestAnimationFrame(centerPageInViewport);
    } else {
      els.pageViewport.scrollLeft = 0;
      els.pageViewport.scrollTop = 0;
    }
  }
}

function pinchDistance() {
  const pts = [...pinchPointers.values()];
  if (pts.length < 2) return 0;
  const dx = pts[1].x - pts[0].x;
  const dy = pts[1].y - pts[0].y;
  return Math.hypot(dx, dy);
}

function bindPageZoom() {
  if (!els.pageViewport) return;

  els.btnZoomIn?.addEventListener("click", () => setPageZoom(pageZoom + ZOOM_STEP));
  els.btnZoomOut?.addEventListener("click", () => setPageZoom(pageZoom - ZOOM_STEP));

  const onResize = () => layoutPageZoom();
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", () => {
    setTimeout(layoutPageZoom, 100);
  });

  els.pageViewport.addEventListener(
    "pointerdown",
    (e) => {
      if (drawMode || e.pointerType === "mouse") return;
      pinchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinchPointers.size === 2) {
        swipePtr = null;
        pinchActive = true;
        pinchStartDist = pinchDistance();
        pinchStartZoom = pageZoom;
      }
    },
    { passive: true }
  );

  els.pageViewport.addEventListener(
    "pointermove",
    (e) => {
      if (!pinchPointers.has(e.pointerId)) return;
      pinchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!pinchActive || pinchPointers.size < 2 || pinchStartDist < 8) return;
      const dist = pinchDistance();
      const ratio = dist / pinchStartDist;
      setPageZoom(pinchStartZoom * ratio);
    },
    { passive: true }
  );

  const endPinch = (e) => {
    pinchPointers.delete(e.pointerId);
    if (pinchPointers.size < 2) {
      pinchActive = false;
      pinchStartDist = 0;
    }
  };

  els.pageViewport.addEventListener("pointerup", endPinch, { passive: true });
  els.pageViewport.addEventListener("pointercancel", endPinch, { passive: true });

  layoutPageZoom();
}

function trySwipePageChange(dx, dy) {
  if (Math.abs(dx) < SWIPE_MIN_PX) return;
  if (Math.abs(dx) < Math.abs(dy) * SWIPE_DOM_RATIO) return;
  if (dx < 0) showPage(pageIndex + 1);
  else showPage(pageIndex - 1);
}

function bindPageSwipe() {
  const el = document.getElementById("page-frame") || els.pageViewport;
  if (!el) return;

  /** @param {number} x @param {number} y @param {number | string} id */
  const onSwipeStart = (x, y, id) => {
    if (drawMode || activeEditDrag) return;
    swipePtr = { x, y, id };
  };

  /** @param {number} x @param {number} y @param {number | string} id */
  const onSwipeEnd = (x, y, id) => {
    if (!swipePtr || swipePtr.id !== id) return;
    if (pinchActive) {
      swipePtr = null;
      return;
    }
    const dx = x - swipePtr.x;
    const dy = y - swipePtr.y;
    swipePtr = null;
    trySwipePageChange(dx, dy);
  };

  el.addEventListener(
    "touchstart",
    (e) => {
      if (drawMode || activeEditDrag) return;
      if (e.touches.length !== 1) {
        swipePtr = null;
        return;
      }
      const t = e.touches[0];
      onSwipeStart(t.clientX, t.clientY, `t-${t.identifier}`);
    },
    { passive: true }
  );

  el.addEventListener(
    "touchend",
    (e) => {
      if (!swipePtr) return;
      const t = e.changedTouches[0];
      if (!t || `t-${t.identifier}` !== swipePtr.id) return;
      onSwipeEnd(t.clientX, t.clientY, swipePtr.id);
    },
    { passive: true }
  );

  el.addEventListener(
    "touchcancel",
    () => {
      swipePtr = null;
    },
    { passive: true }
  );

  el.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType === "touch") return;
      if (e.button !== 0 || drawMode || activeEditDrag) return;
      onSwipeStart(e.clientX, e.clientY, e.pointerId);
    },
    { passive: true }
  );

  el.addEventListener(
    "pointerup",
    (e) => {
      if (e.pointerType === "touch") return;
      onSwipeEnd(e.clientX, e.clientY, e.pointerId);
    },
    { passive: true }
  );

  el.addEventListener(
    "pointercancel",
    (e) => {
      if (swipePtr?.id === e.pointerId) swipePtr = null;
    },
    { passive: true }
  );
}

function vibrateShort() {
  if (typeof navigator !== "undefined" && navigator.vibrate) {
    navigator.vibrate(12);
  }
}

/** @type {HTMLAudioElement | null} */
let activeHotspotAudio = null;

/** @param {{ sound?: string }} hotspot */
function playHotspotSound(hotspot) {
  const src = hotspot?.sound?.trim();
  if (!src) return;
  try {
    if (activeHotspotAudio) {
      activeHotspotAudio.pause();
      activeHotspotAudio.currentTime = 0;
    }
    activeHotspotAudio = new Audio(src);
    activeHotspotAudio.play().catch(() => {});
  } catch {
    /* ignore */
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

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}

/** @param {HTMLElement} btn */
function spawnHotspotRipple(btn, ev) {
  const rect = btn.getBoundingClientRect();
  const x = Number.isFinite(ev.clientX) ? ev.clientX - rect.left : rect.width / 2;
  const y = Number.isFinite(ev.clientY) ? ev.clientY - rect.top : rect.height / 2;
  const el = document.createElement("span");
  el.className = "hotspot-ripple";
  el.style.left = `${Math.max(0, Math.min(rect.width, x))}px`;
  el.style.top = `${Math.max(0, Math.min(rect.height, y))}px`;
  btn.appendChild(el);
  el.addEventListener("animationend", () => el.remove(), { once: true });
}

/** @param {HTMLElement} btn @param {MouseEvent | PointerEvent} ev */
function playHotspotTapEffects(btn, ev) {
  btn.classList.remove("is-tap-pop");
  requestAnimationFrame(() => {
    btn.classList.add("is-tap-pop");
  });
  const onAnimEnd = (/** @type {AnimationEvent} */ e) => {
    if (e.animationName !== "hotspot-tap-celebrate" && e.animationName !== "hotspot-tap-accessible") return;
    btn.removeEventListener("animationend", onAnimEnd);
    btn.classList.remove("is-tap-pop");
  };
  btn.addEventListener("animationend", onAnimEnd);

  if (!prefersReducedMotion()) {
    spawnHotspotRipple(btn, ev);
  }
}

function renderHotspots(page) {
  els.hotspotLayer.replaceChildren();
  els.hotspotLayer.hidden = false;

  page.hotspots.forEach((h, index) => {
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
      if (editorMode) {
        e.preventDefault();
        e.stopPropagation();
        selectHotspotForEdit(index);
        return;
      }
      e.preventDefault();
      vibrateShort();
      showToast(h.message);
      playHotspotSound(h);
      playHotspotTapEffects(btn, e);
    });

    els.hotspotLayer.appendChild(btn);
  });
}

function updatePagerFabLabel() {
  const n = lesson.pages.length;
  if (els.pagerFabLabel && n) {
    els.pagerFabLabel.textContent = `Σελ. ${pageIndex + 1}/${n}`;
  }
}

function updateLandscapeChromeUi() {
  const landscape = isLandscape();
  if (els.pagerFab) els.pagerFab.hidden = !landscape;
  const homeFab = document.getElementById("home-fab");
  if (homeFab) homeFab.hidden = !landscape;
}

function hideLandscapeChrome() {
  if (!isLandscape()) return;
  document.body.classList.remove("pager-open");
  document.body.classList.add("chrome-collapsed");
  if (els.readerScroll) els.readerScroll.scrollTop = 0;
  updateLandscapeChromeUi();
  requestAnimationFrame(() => layoutPageZoom());
}

function showLandscapeChrome() {
  if (isLandscape()) {
    document.body.classList.add("pager-open");
    document.body.classList.remove("chrome-collapsed");
  } else {
    document.body.classList.remove("chrome-collapsed");
    els.readerScroll?.scrollTo({ top: 0, behavior: "smooth" });
  }
  updateLandscapeChromeUi();
  requestAnimationFrame(() => layoutPageZoom());
}

function toggleLandscapePager() {
  if (document.body.classList.contains("pager-open")) {
    hideLandscapeChrome();
  } else {
    showLandscapeChrome();
  }
}

function applyLandscapeChromeLayout() {
  if (!els.readerScroll) return;
  if (isLandscape()) {
    document.body.classList.remove("pager-open");
    requestAnimationFrame(() => hideLandscapeChrome());
  } else {
    document.body.classList.remove("chrome-collapsed", "pager-open");
    els.readerScroll.scrollTop = 0;
    updateLandscapeChromeUi();
    syncViewportOverflow();
    requestAnimationFrame(() => layoutPageZoom());
  }
}

function onReaderScroll() {
  if (isLandscape() || !els.readerScroll || !els.readerChrome) return;
  const h = els.readerChrome.offsetHeight;
  const st = els.readerScroll.scrollTop;
  const collapsed = st >= Math.max(0, h - 16);
  document.body.classList.toggle("chrome-collapsed", collapsed);
  updateLandscapeChromeUi();
  syncViewportOverflow();
}

function bindLandscapeChrome() {
  if (!els.readerScroll) return;

  els.pagerFab?.addEventListener("click", () => {
    if (isLandscape()) toggleLandscapePager();
    else showLandscapeChrome();
  });

  els.readerScroll.addEventListener("scroll", onReaderScroll, { passive: true });

  const onOrient = () => {
    setTimeout(() => {
      layoutPageZoom();
      applyLandscapeChromeLayout();
    }, 120);
  };
  window.addEventListener("orientationchange", onOrient);
  window.addEventListener("resize", onOrient);

  applyLandscapeChromeLayout();
  updateLandscapeChromeUi();
}

function updatePager() {
  const n = lesson.pages.length;
  if (els.btnPrev) els.btnPrev.disabled = pageIndex <= 0;
  if (els.btnNext) els.btnNext.disabled = pageIndex >= n - 1;
  if (els.pageProgress) {
    els.pageProgress.textContent = n ? `Σελίδα ${pageIndex + 1} από ${n}` : "—";
  }
  updatePagerFabLabel();
  if (els.pageDots) {
    els.pageDots.replaceChildren();
    for (let i = 0; i < n; i++) {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "page-dot" + (i === pageIndex ? " is-active" : "");
      dot.setAttribute("role", "tab");
      dot.setAttribute("aria-selected", i === pageIndex ? "true" : "false");
      dot.setAttribute("aria-label", `Σελίδα ${i + 1}`);
      dot.addEventListener("click", () => showPage(i));
      els.pageDots.appendChild(dot);
    }
  }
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
    renderEditOverlay();
  } else {
    if (els.editLayer) {
      els.editLayer.replaceChildren();
      els.editLayer.hidden = true;
      els.editLayer.setAttribute("aria-hidden", "true");
    }
  }
  setEditorHint(
    on
      ? "Σύρε πάνω στη σελίδα για νέο κουτί."
      : "Πάτα κουτί στην εικόνα ή στη λίστα· σύρε εσωτερικά ή τις λαβές για θέση/μέγεθος."
  );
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
  if (!o[pageId]) o[pageId] = deepClone(getFileHotspotsForPageId(pageId));
  o[pageId].push(hotspot);
  setPageBaselineMeta(o, pageId);
  saveHotspotOverrides(o);
  mergeLessonFromFileAndStorage();
}

function deleteHotspotAt(pageId, index) {
  const curPid = lesson.pages[pageIndex]?.id;
  if (pageId === curPid) {
    if (selectedHotspotIndex === index) selectedHotspotIndex = null;
    else if (selectedHotspotIndex != null && index < selectedHotspotIndex) selectedHotspotIndex--;
  }
  const o = loadHotspotOverrides();
  const base = getFileHotspotsForPageId(pageId);
  const list = [...(o[pageId] ?? deepClone(base))];
  if (index < 0 || index >= list.length) return;
  list.splice(index, 1);
  if (list.length === 0) {
    delete o[pageId];
    if (o[HS_META_KEY] && typeof o[HS_META_KEY] === "object") {
      delete /** @type {Record<string, string>} */ (o[HS_META_KEY])[pageId];
    }
  } else {
    o[pageId] = list;
    setPageBaselineMeta(o, pageId);
  }
  saveHotspotOverrides(o);
  mergeLessonFromFileAndStorage();
}

function resetHotspotsPage(pageId) {
  const o = loadHotspotOverrides();
  delete o[pageId];
  if (o[HS_META_KEY] && typeof o[HS_META_KEY] === "object") {
    delete /** @type {Record<string, string>} */ (o[HS_META_KEY])[pageId];
  }
  saveHotspotOverrides(o);
  mergeLessonFromFileAndStorage();
}

function resetHotspotsAll() {
  localStorage.removeItem(hsStorageKey());
  mergeLessonFromFileAndStorage();
}

function clampNormRect(r) {
  let { x, y, w, h } = r;
  w = Math.max(MIN_HRECT, w);
  h = Math.max(MIN_HRECT, h);
  x = Math.max(0, Math.min(x, 1 - w));
  y = Math.max(0, Math.min(y, 1 - h));
  w = Math.min(w, 1 - x);
  h = Math.min(h, 1 - y);
  return { x, y, w, h };
}

/** @param {string} handle n|s|e|w|nw|ne|sw|se|move */
function applyHandleDelta(handle, rect, dnx, dny) {
  const { x, y, w, h } = rect;
  switch (handle) {
    case "move":
      return clampNormRect({ x: x + dnx, y: y + dny, w, h });
    case "e":
      return clampNormRect({ x, y, w: w + dnx, h });
    case "w":
      return clampNormRect({ x: x + dnx, y, w: w - dnx, h });
    case "s":
      return clampNormRect({ x, y, w, h: h + dny });
    case "n":
      return clampNormRect({ x, y: y + dny, w, h: h - dny });
    case "se":
      return clampNormRect({ x, y, w: w + dnx, h: h + dny });
    case "nw":
      return clampNormRect({ x: x + dnx, y: y + dny, w: w - dnx, h: h - dny });
    case "ne":
      return clampNormRect({ x, y: y + dny, w: w + dnx, h: h - dny });
    case "sw":
      return clampNormRect({ x: x + dnx, y, w: w - dnx, h: h + dny });
    default:
      return clampNormRect({ ...rect });
  }
}

function replaceHotspotAt(pageId, index, hotspot) {
  const o = loadHotspotOverrides();
  const base = getFileHotspotsForPageId(pageId);
  const list = [...(o[pageId] ?? deepClone(base))];
  if (index < 0 || index >= list.length) return;
  list[index] = hotspot;
  o[pageId] = list;
  setPageBaselineMeta(o, pageId);
  saveHotspotOverrides(o);
  mergeLessonFromFileAndStorage();
}

function refreshCurrentPageView() {
  const cur = lesson.pages[pageIndex];
  if (!cur) return;
  renderHotspots(cur);
  refreshEditorList();
  if (selectedHotspotIndex == null) {
    if (els.editLayer) {
      els.editLayer.replaceChildren();
      els.editLayer.hidden = true;
      els.editLayer.setAttribute("aria-hidden", "true");
    }
    if (els.editorSelected) els.editorSelected.hidden = true;
    return;
  }
  if (selectedHotspotIndex >= cur.hotspots.length) {
    clearHotspotEditSelection();
    return;
  }
  syncSelectedPanelFromLesson();
  renderEditOverlay();
  if (editorMode) refreshEditorExportWarning();
}

function clearHotspotEditSelection() {
  if (activeEditDrag?.captureEl) {
    try {
      activeEditDrag.captureEl.releasePointerCapture(activeEditDrag.pointerId);
    } catch {
      /* ignore */
    }
  }
  selectedHotspotIndex = null;
  activeEditDrag = null;
  window.removeEventListener("pointermove", onEditDragMove);
  window.removeEventListener("pointerup", onEditDragEnd);
  window.removeEventListener("pointercancel", onEditDragEnd);
  if (els.editLayer) {
    els.editLayer.replaceChildren();
    els.editLayer.hidden = true;
    els.editLayer.setAttribute("aria-hidden", "true");
  }
  if (els.editorSelected) els.editorSelected.hidden = true;
}

function syncSelectedPanelFromLesson() {
  const page = lesson.pages[pageIndex];
  const h = page?.hotspots?.[selectedHotspotIndex ?? -1];
  if (!h || !els.editorSelected) return;
  els.editorSelId.value = h.id;
  els.editorSelLabel.value = h.label ?? "";
  els.editorSelMessage.value = h.message ?? "";
  els.editorSelX.value = String(round4n(h.x));
  els.editorSelY.value = String(round4n(h.y));
  els.editorSelW.value = String(round4n(h.w));
  els.editorSelH.value = String(round4n(h.h));
}

function round4n(n) {
  return Math.round(n * 10000) / 10000;
}

function selectHotspotForEdit(index) {
  const page = lesson.pages[pageIndex];
  if (!page || index < 0 || index >= page.hotspots.length) return;
  selectedHotspotIndex = index;
  pendingRect = null;
  els.editorNew.hidden = true;
  els.editorSelected.hidden = false;
  syncSelectedPanelFromLesson();
  renderEditOverlay();
  refreshEditorList();
}

function positionEditFrame(frameEl, r) {
  frameEl.style.left = `${r.x * 100}%`;
  frameEl.style.top = `${r.y * 100}%`;
  frameEl.style.width = `${r.w * 100}%`;
  frameEl.style.height = `${r.h * 100}%`;
}

function renderEditOverlay() {
  if (!editorMode || !els.editLayer) return;
  if (drawMode || selectedHotspotIndex == null) {
    els.editLayer.replaceChildren();
    els.editLayer.hidden = true;
    els.editLayer.setAttribute("aria-hidden", "true");
    return;
  }
  const page = lesson.pages[pageIndex];
  const h = page?.hotspots?.[selectedHotspotIndex];
  if (!h) {
    clearHotspotEditSelection();
    return;
  }
  const r = { x: h.x, y: h.y, w: h.w, h: h.h };

  els.editLayer.replaceChildren();
  els.editLayer.hidden = false;
  els.editLayer.removeAttribute("aria-hidden");

  const backdrop = document.createElement("div");
  backdrop.className = "edit-backdrop";
  backdrop.addEventListener("pointerdown", (e) => {
    if (e.target === backdrop) clearHotspotEditSelection();
  });

  const frame = document.createElement("div");
  frame.className = "edit-frame";
  positionEditFrame(frame, r);

  const move = document.createElement("div");
  move.className = "edit-frame-move";
  move.tabIndex = -1;
  move.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const hh = lesson.pages[pageIndex]?.hotspots?.[selectedHotspotIndex ?? -1];
    if (!hh) return;
    beginEditDrag("move", "move", e, { x: hh.x, y: hh.y, w: hh.w, h: hh.h });
  });

  const handles = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
  for (const hd of handles) {
    const he = document.createElement("div");
    he.className = "edit-handle";
    he.dataset.h = hd;
    he.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const hh = lesson.pages[pageIndex]?.hotspots?.[selectedHotspotIndex ?? -1];
      if (!hh) return;
      beginEditDrag("resize", hd, e, { x: hh.x, y: hh.y, w: hh.w, h: hh.h });
    });
    frame.appendChild(he);
  }

  frame.appendChild(move);
  els.editLayer.appendChild(backdrop);
  els.editLayer.appendChild(frame);
}

function beginEditDrag(kind, handle, e, rectFromLesson) {
  const startPtr = normFromClient(e.clientX, e.clientY);
  const startRect = { ...rectFromLesson };
  const captureEl = e.currentTarget;
  activeEditDrag = {
    kind,
    handle,
    startPtr,
    startRect,
    previewRect: { ...startRect },
    pointerId: e.pointerId,
    captureEl,
  };
  window.addEventListener("pointermove", onEditDragMove);
  window.addEventListener("pointerup", onEditDragEnd);
  window.addEventListener("pointercancel", onEditDragEnd);
  try {
    captureEl.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
}

function onEditDragMove(e) {
  if (!activeEditDrag) return;
  const cur = normFromClient(e.clientX, e.clientY);
  const dnx = cur.nx - activeEditDrag.startPtr.nx;
  const dny = cur.ny - activeEditDrag.startPtr.ny;
  const next =
    activeEditDrag.kind === "move"
      ? applyHandleDelta("move", activeEditDrag.startRect, dnx, dny)
      : applyHandleDelta(activeEditDrag.handle, activeEditDrag.startRect, dnx, dny);
  activeEditDrag.previewRect = next;
  const frame = els.editLayer?.querySelector(".edit-frame");
  if (frame) positionEditFrame(frame, next);
}

function onEditDragEnd(e) {
  const drag = activeEditDrag;
  if (!drag) return;
  const idx = selectedHotspotIndex;
  const fin = drag.previewRect;
  window.removeEventListener("pointermove", onEditDragMove);
  window.removeEventListener("pointerup", onEditDragEnd);
  window.removeEventListener("pointercancel", onEditDragEnd);
  try {
    drag.captureEl.releasePointerCapture(drag.pointerId);
  } catch {
    /* ignore */
  }
  activeEditDrag = null;
  if (idx == null || fin == null) return;
  const page = lesson.pages[pageIndex];
  const prev = page?.hotspots?.[idx];
  if (!prev) return;
  const merged = { ...prev, ...fin };
  replaceHotspotAt(page.id, idx, merged);
  refreshCurrentPageView();
  setEditorHint("Θέση/μέγεθος ενημερώθηκαν (localStorage).");
}

function readHotspotFromSelectedForm() {
  const page = lesson.pages[pageIndex];
  const prev = page?.hotspots?.[selectedHotspotIndex ?? -1];
  if (!prev) return null;
  const id = els.editorSelId.value.trim() || prev.id;
  const label = els.editorSelLabel.value.trim() || id;
  const message = els.editorSelMessage.value.trim() || "…";
  const x = Number(els.editorSelX.value);
  const y = Number(els.editorSelY.value);
  const w = Number(els.editorSelW.value);
  const h = Number(els.editorSelH.value);
  if (![x, y, w, h].every((n) => Number.isFinite(n))) return null;
  const geom = clampNormRect({ x, y, w, h });
  return { id, label, message, ...geom };
}

function refreshEditorList() {
  els.editorList.replaceChildren();
  if (!editorMode) return;
  const page = lesson.pages[pageIndex];
  if (!page) return;

  page.hotspots.forEach((h, index) => {
    const li = document.createElement("li");
    li.className = "editor-hotspot-item";
    if (index === selectedHotspotIndex) li.classList.add("is-selected");
    li.addEventListener("click", (e) => {
      if (e.target.closest(".editor-hotspot-del")) return;
      selectHotspotForEdit(index);
    });
    const meta = document.createElement("div");
    meta.innerHTML = `<strong>${escapeHtml(h.label || h.id)}</strong><br /><span class="editor-hotspot-meta">${escapeHtml(h.id)} · x=${round4(h.x)} y=${round4(h.y)} w=${round4(h.w)} h=${round4(h.h)}</span>`;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "editor-hotspot-del";
    del.textContent = "Διαγραφή";
    del.addEventListener("click", (e) => {
      e.stopPropagation();
      deleteHotspotAt(page.id, index);
      refreshCurrentPageView();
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
  const target = Math.max(0, Math.min(i, lesson.pages.length - 1));
  if (target !== pageIndex) clearHotspotEditSelection();
  pageIndex = target;
  const page = lesson.pages[pageIndex];
  if (!page) return;

  const pageId = page.id;
  els.pageImg.alt = page.title;

  const applyWhenReady = () => {
    if (lesson.pages[pageIndex]?.id !== pageId) return;
    const cur = lesson.pages[pageIndex];
    renderHotspots(cur);
    refreshEditorList();
    requestAnimationFrame(() => {
      layoutPageZoom();
      if (isLandscape()) hideLandscapeChrome();
    });
  };

  resetPageZoom();
  els.pageImg.onload = applyWhenReady;
  els.pageImg.src = page.image;
  if (els.pageImg.complete) applyWhenReady();

  updatePager();
  clearDrawPreview();
  if (!editorMode && pageIndex === 0 && !isLandscape()) showReaderHint();
}

function showReaderHint() {
  showToast(READER_HINT);
}

function exportLessonJson() {
  mergeLessonFromFileAndStorage();
  const blob = new Blob([JSON.stringify(lesson, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "lesson.json";
  a.click();
  URL.revokeObjectURL(a.href);
  setEditorHint(
    "Κατέβηκε lesson.json → αντικατάστησε το web/lesson.json στο project → npm run android:deploy"
  );
  refreshEditorExportWarning();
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

function readerUrlWithoutEditor() {
  const q = new URLSearchParams();
  q.set("lesson", lessonPath);
  return `reader.html?${q.toString()}`;
}

function initEditor() {
  els.editorPanel.hidden = false;
  document.body.classList.add("debug-hotspots");
  const exit = document.getElementById("editor-exit");
  if (exit) exit.href = readerUrlWithoutEditor();

  els.editorDrawToggle.addEventListener("click", () => setDrawMode(!drawMode));

  els.editorExport.addEventListener("click", () => exportLessonJson());

  els.editorResetPage.addEventListener("click", () => {
    const pid = lesson.pages[pageIndex]?.id;
    if (!pid) return;
    clearHotspotEditSelection();
    resetHotspotsPage(pid);
    showPage(pageIndex);
    setEditorHint("Επαναφορά σελίδας από το lesson.json του project.");
  });

  els.editorResetAll.addEventListener("click", () => {
    clearHotspotEditSelection();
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
    refreshCurrentPageView();
    setEditorHint("Αποθηκεύτηκε στον browser (localStorage). Κάνε «Λήψη lesson.json» για μόνιμο αρχείο.");
  });

  els.editorSelSave.addEventListener("click", () => {
    const page = lesson.pages[pageIndex];
    if (!page || selectedHotspotIndex == null) return;
    const next = readHotspotFromSelectedForm();
    if (!next) {
      setEditorHint("Έλεγξε τα νούμερα x, y, w, h (έγκυροι αριθμοί 0–1).");
      return;
    }
    replaceHotspotAt(page.id, selectedHotspotIndex, next);
    refreshCurrentPageView();
    setEditorHint("Αποθηκεύτηκε (localStorage).");
  });

  els.editorSelClear.addEventListener("click", () => {
    clearHotspotEditSelection();
    refreshEditorList();
    setEditorHint("");
  });

  bindDrawLayer();
  setDrawMode(false);
  refreshEditorExportWarning();
}

async function loadLesson() {
  const q = new URLSearchParams(window.location.search);
  if (q.has("clearLs")) {
    localStorage.removeItem(hsStorageKey());
    localStorage.removeItem(lsDigestKey());
    q.delete("clearLs");
    const qs = q.toString();
    window.location.replace(`${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`);
    return;
  }

  const url = `${lessonPath}${lessonPath.includes("?") ? "&" : "?"}cb=${Date.now()}`;
  const res = await fetch(url, {
    cache: "no-store",
    headers: {
      "Cache-Control": "no-cache",
      Pragma: "no-cache",
    },
  });
  if (!res.ok) throw new Error(`${lessonPath}: ${res.status}`);
  lessonFile = await res.json();
  if (!lessonFile.pages?.length) throw new Error("Άδειο lesson.pages");

  if (els.readerTitle && lessonFile.title) {
    els.readerTitle.textContent = lessonFile.title.replace(/^Tap and Learn\s*—\s*/i, "").trim() || lessonFile.title;
  }

  const digest = digestLessonHotspots(lessonFile);
  const prevDigest = localStorage.getItem(lsDigestKey());
  if (prevDigest !== null && prevDigest !== digest) {
    localStorage.removeItem(hsStorageKey());
  }
  localStorage.setItem(lsDigestKey(), digest);

  mergeLessonFromFileAndStorage();
  showPage(0);
  if (editorMode) initEditor();
}

els.btnPrev.addEventListener("click", () => showPage(pageIndex - 1));
els.btnNext.addEventListener("click", () => showPage(pageIndex + 1));

window.addEventListener("keydown", (e) => {
  if (editorMode) {
    if (e.key === "Escape") {
      clearHotspotEditSelection();
      refreshEditorList();
      return;
    }
    const t = document.activeElement;
    if (t && (t.closest("#editor-selected") || t.closest("#editor-new"))) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") return;
    }
  }
  if (e.key === "ArrowLeft") showPage(pageIndex - 1);
  if (e.key === "ArrowRight") showPage(pageIndex + 1);
});

if (params.has("debug")) {
  document.body.classList.add("debug-hotspots");
}

if (!els.pageImg) {
  console.warn("app.js: όχι σελίδα reader — χρησιμοποίησε reader.html");
} else {
  bindPageZoom();
  bindPageSwipe();
  bindLandscapeChrome();
  loadLesson().catch((err) => {
    console.error(err);
    showToast(`Σφάλμα: ${err.message}`);
  });
}
