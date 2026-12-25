import "./school-ui.css";
import { layoutTabletScreen } from './tablet-screen-ui.js';

const VIEWS = new Set(["entry", "desk", "tablet"]);
const DOCS = new Set(["program", "contacts", "notebook"]);
const SPATIAL_ACTIONS = new Set(["tablet", "program", "contacts"]);
const DRAWING_TOOLS = [
  ['pencil', 'Карандаш', 'Каран.', 'm5 17 2 2 12-12-2-2ZM5 17l-1 4 4-1M14 8l3 3'],
  ['pen', 'Перо', 'Перо', 'm4 20 4-12 8-4 4 4-4 8ZM4 20l8-8M12 12h.01'],
  ['brush', 'Кисть', 'Кисть', 'M14 13 21 3l-2-1-9 10M10 12c-5-2-2 7-7 7 8 4 13-2 7-7Z'],
  ['eraser', 'Ластик', 'Ластик', 'm4 14 9-10a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-8 9H9ZM9 9l8 8M13 21h8'],
];
const CTA_MARK = `
  <svg class="school-ui__mark-svg" viewBox="0 0 28 12" width="28" height="12" aria-hidden="true" focusable="false">
    <path d="M1 6h20.2" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/>
    <path d="M17.4 1.6 25.6 6l-8.2 4.4" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
`;

function call(fn) {
  if (typeof fn === "function") fn();
}

let activeRoot = null;
let activeKeyHandler = null;
let activeMediaHandler = null;
let pointerQuery = null;

function atelierMain() {
  return document.querySelector("main#atelier") || document.querySelector("main");
}

function setMainInert(on) {
  const main = atelierMain();
  if (!main) return;
  if (on) main.setAttribute("inert", "");
  else main.removeAttribute("inert");
}

function coarsePointer() {
  pointerQuery ??= window.matchMedia("(pointer: coarse)");
  return pointerQuery.matches;
}

export function mountSchoolUI(handlers = {}) {
  if (activeRoot) {
    if (activeKeyHandler) document.removeEventListener("keydown", activeKeyHandler);
    if (activeMediaHandler) {
      pointerQuery?.removeEventListener("change", activeMediaHandler);
    }
    activeRoot.remove();
    activeRoot = null;
    activeKeyHandler = null;
    activeMediaHandler = null;
    setMainInert(false);
  }

  const root = document.createElement("div");
  root.className = "school-ui";
  root.dataset.view = "entry";
  root.innerHTML = `
    <div class="school-ui__entry">
      <div class="school-ui__credit">
        <p class="school-ui__slate">
          <span class="school-ui__slate-no">КАДР 01</span>
          <span class="school-ui__slate-rule" aria-hidden="true"></span>
          <span class="school-ui__slate-chapter">МАСТЕРСКАЯ</span>
        </p>
        <h1 class="school-ui__wordmark">Линия</h1>
        <p class="school-ui__niche">Школа рисунка и анимации</p>
      </div>
      <button type="button" class="school-ui__cta" data-action="enter" aria-label="Войти в мастерскую">
        <span>Войти в мастерскую</span>
        ${CTA_MARK}
      </button>
    </div>
    <p class="school-ui__transition" role="status" hidden></p>
    <header class="school-ui__chrome" hidden>
      <div class="school-ui__identity">
        <p class="school-ui__slate">
          <span class="school-ui__slate-no">КАДР 02</span>
          <span class="school-ui__slate-rule" aria-hidden="true"></span>
          <span class="school-ui__slate-chapter">РАБОЧИЙ СТОЛ</span>
        </p>
        <p class="school-ui__mark">Линия</p>
      </div>
      <nav class="school-ui__nav" aria-label="Навигация мастерской">
        <button type="button" class="school-ui__ctrl school-ui__ctrl--path" data-action="lookDown">Рисовать</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--path" data-action="lookUp" hidden>К столу</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--doc" data-action="openProgram" aria-expanded="false" aria-controls="school-ui-program">Программа</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--doc" data-action="openContacts" aria-expanded="false" aria-controls="school-ui-contacts">Контакты</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--quiet" data-action="reset" aria-label="Ко входу">Ко входу</button>
      </nav>
    </header>
    <p class="school-ui__hint school-ui__hint--room" hidden>Потяните, чтобы осмотреться</p>
    <div class="school-ui__tool" role="group" aria-label="Рисование" aria-describedby="school-ui-draw-hint" hidden>
      <div class="school-ui__drawing-settings">
        <div class="school-ui__drawing-tools" role="group" aria-label="Инструмент">
          ${DRAWING_TOOLS.map(([value, name, label, path]) => `
            <button type="button" class="school-ui__ctrl--sheet" data-drawing="tool" data-tool="${value}" aria-label="${name}" aria-pressed="false" title="${name}" disabled>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="${path}"/></svg>
              <span class="school-ui__label-full">${name}</span><span class="school-ui__label-compact">${label}</span>
            </button>`).join('')}
        </div>
        <label class="school-ui__drawing-field school-ui__drawing-field--color">
          <span>Цвет</span>
          <input type="color" data-drawing="color" disabled>
        </label>
        <label class="school-ui__drawing-field school-ui__drawing-field--size">
          <span>Размер</span>
          <output id="school-ui-drawing-size" for="school-ui-size">—</output>
          <input id="school-ui-size" type="range" min="1" max="64" step="0.1" data-drawing="size" disabled>
        </label>
      </div>
      <p class="school-ui__drawing-hint" id="school-ui-draw-hint">Рисуйте на листе планшета.</p>
      <div class="school-ui__tool-actions">
        <button type="button" class="school-ui__ctrl school-ui__ctrl--sheet" data-action="undoDrawing" aria-label="Отмена" title="Отмена" disabled>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12" transform="translate(0 -2)"/></svg>
          <span>Отмена</span>
        </button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--sheet" data-action="redoDrawing" aria-label="Повтор" title="Повтор" disabled>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="m15 5 5 5-5 5m5-5H10a6 6 0 0 0 0 12" transform="translate(0 -2)"/></svg>
          <span>Повтор</span>
        </button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--sheet" data-action="clearDrawing" aria-label="Очистить лист" title="Очистить лист · можно отменить" disabled>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6"/></svg><span>Очистить</span>
        </button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--sheet" data-action="exportDrawing" aria-label="Скачать PNG" title="Скачать PNG" disabled>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/></svg><span class="school-ui__label-full">Скачать PNG</span><span class="school-ui__label-compact">PNG</span>
        </button>
      </div>
      <p class="school-ui__status" id="school-ui-tablet-status" role="status" aria-live="polite"></p>
    </div>
    <div class="school-ui__shade" data-action="closeDoc"></div>
    <article class="school-ui__doc school-ui__doc--program" id="school-ui-program" hidden role="dialog" aria-modal="true" aria-labelledby="school-ui-program-title" tabindex="-1">
      <div class="school-ui__doc-body" id="school-ui-program-content" tabindex="0" role="region" aria-label="Содержание программы">
      <p class="school-ui__doc-kicker"><span class="school-ui__doc-no">01</span> На столе</p>
      <h2 id="school-ui-program-title">Программа школы</h2>
      <p class="school-ui__doc-lead">От линии до короткой сцены.</p>
      <ol class="school-ui__steps">
        <li>
          <strong>Наблюдение и линия</strong>
          <span>Наблюдаем форму. Меняем нажим, толщину и ритм штрихов.</span>
        </li>
        <li>
          <strong>Конструкция фигуры</strong>
          <span>Собираем фигуру из простых объёмов, сверяем пропорции.</span>
        </li>
        <li>
          <strong>Поза и жест</strong>
          <span>Передаём вес и характер через силуэт и направление взгляда.</span>
        </li>
        <li>
          <strong>Движение</strong>
          <span>Намечаем ключевые позы, добавляем промежуточные кадры, настраиваем темп.</span>
        </li>
        <li>
          <strong>Раскадровка</strong>
          <span>Строим сцену по кадрам: что видит зритель и где нужна пауза.</span>
        </li>
        <li>
          <strong>Короткая сцена</strong>
          <span>Соединяем рисунок и движение. Смотрим готовую сцену за столом.</span>
        </li>
      </ol>
      </div>
      <footer class="school-ui__doc-footer">
        <button type="button" class="school-ui__close" data-action="closeDoc">Закрыть</button>
        <button type="button" class="school-ui__doc-next" data-action="scrollProgram" aria-controls="school-ui-program-content" hidden>Дальше по программе</button>
      </footer>
    </article>
    <article class="school-ui__doc school-ui__doc--contacts" id="school-ui-contacts" hidden role="dialog" aria-modal="true" aria-labelledby="school-ui-contacts-title" tabindex="-1">
      <div class="school-ui__doc-body">
      <p class="school-ui__doc-kicker"><span class="school-ui__doc-no">02</span> Карточка школы</p>
      <h2 id="school-ui-contacts-title">Контакты</h2>
      <p class="school-ui__note">Контакты школы пока не опубликованы.</p>
      </div>
      <footer class="school-ui__doc-footer">
        <button type="button" class="school-ui__close" data-action="closeDoc">Закрыть</button>
      </footer>
    </article>
    <article class="school-ui__doc school-ui__doc--notebook" id="school-ui-notebook" hidden role="dialog" aria-modal="true" aria-labelledby="school-ui-notebook-title" tabindex="-1">
      <div class="school-ui__doc-body">
      <p class="school-ui__doc-kicker"><span class="school-ui__doc-no">07</span> CUT 07 · Рабочая заметка</p>
      <h2 id="school-ui-notebook-title">Записная книжка</h2>
      <p class="school-ui__note">Провести линию жеста. Проверить силуэт в ключевых позах. Свести цвет после контура.</p>
      </div>
      <footer class="school-ui__doc-footer">
        <button type="button" class="school-ui__close" data-action="closeDoc">Закрыть</button>
      </footer>
    </article>
  `;

  document.body.append(root);

  const drawingTools = [...root.querySelectorAll('[data-drawing="tool"]')];
  const drawingColor = root.querySelector('[data-drawing="color"]');
  const drawingSize = root.querySelector('[data-drawing="size"]');
  const drawingSizeValue = root.querySelector('#school-ui-drawing-size');
  const tool = root.querySelector(".school-ui__tool");
  const chrome = root.querySelector(".school-ui__chrome");
  const entry = root.querySelector(".school-ui__entry");
  const roomHint = root.querySelector(".school-ui__hint--room");
  const tabletStatus = root.querySelector("#school-ui-tablet-status");
  const nav = root.querySelector(".school-ui__nav");
  const toolActions = root.querySelector(".school-ui__tool-actions");
  const transitionText = root.querySelector(".school-ui__transition");
  const programContent = root.querySelector("#school-ui-program-content");
  const programNext = root.querySelector('[data-action="scrollProgram"]');
  const buttons = {
    enter: root.querySelector('[data-action="enter"]'),
    lookDown: root.querySelector('[data-action="lookDown"]'),
    lookUp: root.querySelector('[data-action="lookUp"]'),
    openProgram: root.querySelector('[data-action="openProgram"]'),
    openContacts: root.querySelector('[data-action="openContacts"]'),
    reset: root.querySelector('[data-action="reset"]'),
    undoDrawing: root.querySelector('[data-action="undoDrawing"]'),
    redoDrawing: root.querySelector('[data-action="redoDrawing"]'),
    clearDrawing: root.querySelector('[data-action="clearDrawing"]'),
    exportDrawing: root.querySelector('[data-action="exportDrawing"]'),
  };
  const docs = {
    program: root.querySelector(".school-ui__doc--program"),
    contacts: root.querySelector(".school-ui__doc--contacts"),
    notebook: root.querySelector(".school-ui__doc--notebook"),
  };

  let view = "entry";
  let documentKind = null;
  let spatialVisible = new Set();
  let focusReturnId = 0;
  let transitionTarget = null;
  let lastFocus = null;
  let exporting = false;
  let drawingReady = false;
  let arrivedInWorkshop = false;
  let tabletProjection = null;
  let lcdLayout = null;

  function setTabletProjection(projection) {
    tabletProjection = projection;
    lcdLayout = projection ? layoutTabletScreen(projection, nav.getBoundingClientRect().bottom) : null;
    if (lcdLayout) {
      for (const [element, rect] of [[root.querySelector('.school-ui__drawing-settings'), lcdLayout.left], [toolActions, lcdLayout.right]]) {
        Object.assign(element.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: 'auto', maxHeight: `${rect.height}px` });
      }
      tool.dataset.compact = String(lcdLayout.compact);
      tool.dataset.short = String(lcdLayout.short);
    }
    syncChrome();
  }

  function placeLookUp() {
    const atTablet = !transitionTarget && view === "tablet";
    buttons.lookUp.innerHTML = atTablet
      ? '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M20 12H4m6-6-6 6 6 6"/></svg><span>К столу</span>'
      : 'К столу';
    buttons.lookUp.classList.toggle("school-ui__ctrl--sheet", atTablet);
    buttons.lookUp.classList.toggle("school-ui__ctrl--path", !atTablet);
    if (atTablet) {
      if (buttons.lookUp.parentElement !== toolActions) toolActions.append(buttons.lookUp);
      buttons.lookUp.hidden = false;
      return;
    }
    if (buttons.lookUp.parentElement !== nav) nav.insertBefore(buttons.lookUp, buttons.openProgram);
    buttons.lookUp.hidden = true;
  }

  function syncRoomHint() {
    roomHint.textContent = coarsePointer()
      ? "Проведите, чтобы осмотреться"
      : "Потяните, чтобы осмотреться";
  }

  function syncTopNav() {
    const atDesk = !transitionTarget && view === "desk";
    const atTablet = !transitionTarget && view === "tablet";
    const locked = Boolean(transitionTarget) || view === "entry" || Boolean(documentKind);
    buttons.lookDown.hidden = false;
    buttons.openProgram.hidden = false;
    buttons.openContacts.hidden = false;
    buttons.reset.hidden = false;
    buttons.lookDown.disabled = locked || atTablet;
    buttons.openProgram.disabled = locked;
    buttons.openContacts.disabled = locked;
    buttons.reset.disabled = locked;
    buttons.reset.removeAttribute("title");
    nav.toggleAttribute("inert", Boolean(documentKind));
  }

  function setSpatialActions(actions) {
    // Compatibility API for scene beacon reports. The top strip stays
    // independent of spatial visibility and is not rebuilt from this list.
    if (documentKind) return;
    const next = new Set();
    for (const action of actions ?? []) {
      if (SPATIAL_ACTIONS.has(action)) next.add(action);
    }
    if (next.size === spatialVisible.size && [...next].every(action => spatialVisible.has(action))) return;
    spatialVisible = next;
  }

  function syncChrome() {
    const atEntry = !transitionTarget && view === "entry";
    const atDesk = !transitionTarget && view === "desk";
    const atTablet = !transitionTarget && view === "tablet";
    const docOpen = Boolean(documentKind);
    transitionText.hidden = !transitionTarget;
    entry.hidden = !atEntry;
    buttons.enter.hidden = !atEntry;
    chrome.hidden = !arrivedInWorkshop;
    nav.hidden = false;
    syncTopNav();
    placeLookUp();
    tool.hidden = !atTablet || docOpen || !lcdLayout;
    roomHint.hidden = !atDesk || docOpen;
    if (atDesk) syncRoomHint();
    chrome.toggleAttribute("inert", docOpen);
    entry.toggleAttribute("inert", docOpen);
    tool.toggleAttribute("inert", tool.hidden);
    roomHint.toggleAttribute("inert", docOpen);
    setMainInert(docOpen);
    buttons.openProgram.setAttribute("aria-expanded", documentKind === "program" ? "true" : "false");
    buttons.openContacts.setAttribute("aria-expanded", documentKind === "contacts" ? "true" : "false");
  }

  function setTransition(next) {
    if (!VIEWS.has(next)) return;
    transitionTarget = next;
    spatialVisible = new Set();
    root.dataset.transition = next;
    transitionText.textContent = {
      entry: "К порогу", desk: "К рабочему столу", tablet: "К планшету",
    }[next];
    syncChrome();
  }

  function setView(next) {
    if (!VIEWS.has(next)) return;
    transitionTarget = null;
    delete root.dataset.transition;
    view = next;
    root.dataset.view = view;
    if (next === "desk") arrivedInWorkshop = true;
    else if (next === "entry") arrivedInWorkshop = false;
    syncChrome();
  }

  // The scene owns selections and history; reflecting it must not reset either.
  function setDrawingState(state) {
    if (!state) return;
    drawingReady = true;
    for (const button of drawingTools) button.setAttribute('aria-pressed', String(button.dataset.tool === state.tool));
    if (drawingColor.value !== state.color) drawingColor.value = state.color;
    const size = String(state.size);
    if (drawingSize.value !== size) drawingSize.value = size;
    if (drawingSizeValue.value !== `${size} px`) drawingSizeValue.value = `${size} px`;
    drawingSize.setAttribute('aria-valuetext', `${size} пикселей`);
    drawingColor.title = `Цвет ${state.color.toUpperCase()}`;
    for (const control of [...drawingTools, drawingColor, drawingSize]) control.disabled = false;
    buttons.undoDrawing.disabled = !state.canUndo;
    buttons.redoDrawing.disabled = !state.canRedo;
    buttons.clearDrawing.disabled = !state.hasInk;
    buttons.exportDrawing.disabled = exporting;
  }

  function changeDrawing(handler, value) {
    if (!drawingReady || view !== "tablet" || transitionTarget || documentKind) return;
    handlers[handler]?.(value);
    setDrawingState(handlers.getDrawingState?.());
  }

  for (const button of drawingTools) button.addEventListener('click', () => changeDrawing('setDrawingTool', button.dataset.tool));
  drawingColor.addEventListener("input", () => changeDrawing("setDrawingColor", drawingColor.value));
  drawingSize.addEventListener("input", () => changeDrawing("setDrawingSize", Number(drawingSize.value)));

  async function downloadDrawing() {
    if (exporting) return;
    exporting = true;
    buttons.exportDrawing.disabled = true;
    tabletStatus.textContent = "Готовим PNG…";
    let url;
    let anchor;
    try {
      const blob = await handlers.exportDrawing();
      if (!(blob instanceof Blob) || blob.type !== "image/png") throw new Error("Expected PNG Blob");
      url = URL.createObjectURL(blob);
      anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "atelier-drawing.png";
      document.body.append(anchor);
      anchor.click();
      tabletStatus.textContent = "PNG передан браузеру для скачивания.";
    } catch (error) {
      console.error("Drawing export failed", error);
      tabletStatus.textContent = "Не удалось скачать PNG. Попробуйте ещё раз.";
    } finally {
      anchor?.remove();
      // Give the browser time to consume the download before releasing the URL.
      if (url) setTimeout(() => URL.revokeObjectURL(url), 60000);
      exporting = false;
      buttons.exportDrawing.disabled = !drawingReady;
    }
  }

  function canRestoreFocus(target) {
    return target instanceof HTMLElement &&
      target !== document.body && target !== document.documentElement &&
      target.isConnected && !target.matches(":disabled") &&
      !target.closest("[hidden],[inert]") && target.getClientRects().length > 0;
  }

  function restoreFocus(kind) {
    const target = lastFocus;
    lastFocus = null;
    const fallback = () => {
      const byView = view === "entry" ? [buttons.enter] :
        view === "tablet" ? [buttons.lookUp] :
        [kind === "contacts" ? buttons.openContacts : kind === "notebook" ? null : buttons.openProgram,
          atelierMain()?.querySelector("canvas[tabindex]"),
          kind === "notebook" ? buttons.openProgram : null,
          buttons.reset].filter(Boolean);
      return byView.find(canRestoreFocus);
    };
    if (canRestoreFocus(target)) {
      target.focus({ preventScroll: true });
      return;
    }
    // A renderer may reveal the original cue again in its next frame.
    // Re-check once and don't steal focus from an intervening user action.
    const requestId = ++focusReturnId;
    fallback()?.focus({ preventScroll: true });
    const interim = document.activeElement;
    requestAnimationFrame(() => {
      if (requestId !== focusReturnId || documentKind || transitionTarget ||
          document.activeElement !== interim || !canRestoreFocus(target)) return;
      target.focus({ preventScroll: true });
    });
  }

  function focusableIn(doc) {
    return [...doc.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
      (el) => !el.hidden && !el.disabled && el.getClientRects().length > 0
    );
  }

  function syncProgramScroll() {
    if (documentKind !== "program") return;
    const remaining = programContent.scrollHeight - programContent.clientHeight;
    programNext.hidden = remaining <= 1;
    const atEnd = programContent.scrollTop >= remaining - 2;
    programNext.textContent = atEnd ? "К началу программы" : "Дальше по программе";
  }

  programContent.addEventListener("scroll", syncProgramScroll, { passive: true });

  function showDocument(kind, { source } = {}) {
    const next = DOCS.has(kind) ? kind : null;
    const previous = documentKind;
    focusReturnId++;
    if (next && !previous) lastFocus = source ?? document.activeElement;
    documentKind = next;
    if (next) root.dataset.doc = next;
    else delete root.dataset.doc;
    docs.program.hidden = next !== "program";
    docs.contacts.hidden = next !== "contacts";
    docs.notebook.hidden = next !== "notebook";
    syncChrome();
    if (!next && tabletProjection) setTabletProjection(tabletProjection);
    if (next) {
      if (next === "program") {
        programContent.scrollTop = 0;
        syncProgramScroll();
      }
      docs[next].focus({ preventScroll: true });
      return;
    }
    if (previous) restoreFocus(previous);
  }

  function onAction(action, event) {
    if (action === "closeDoc") {
      showDocument(null);
      return;
    }
    if (action === "scrollProgram") {
      const remaining = programContent.scrollHeight - programContent.clientHeight;
      const atEnd = programContent.scrollTop >= remaining - 2;
      const top = atEnd ? 0 : Math.min(remaining, programContent.scrollTop + programContent.clientHeight * 0.75);
      programContent.scrollTo({ top, behavior: "auto" });
      return;
    }
    if (transitionTarget) return;
    if (action === "enter" && typeof handlers.enter === "function") handlers.enter(event?.isTrusted === true);
    if (action === "lookDown" && view === "desk") call(handlers.lookDown);
    if (action === "lookUp") call(handlers.lookUp);
    if (action === "openProgram") call(handlers.openProgram);
    if (action === "openContacts") call(handlers.openContacts);
    if (action === "reset" && (view === "desk" || view === "tablet")) call(handlers.reset);
    if (view === "tablet" && !documentKind && drawingReady) {
      if (["undoDrawing", "redoDrawing", "clearDrawing"].includes(action)) {
        changeDrawing(action);
      }
      if (action === "exportDrawing") void downloadDrawing();
    }
  }

  root.addEventListener("click", (event) => {
    const target = event.target.closest("[data-action]");
    if (!target || !root.contains(target) || target.disabled) return;
    onAction(target.dataset.action, event);
  });

  function onKey(event) {
    if (!documentKind) return;
    if (event.key === "Escape") {
      event.preventDefault();
      showDocument(null);
      return;
    }
    if (event.key !== "Tab") return;
    const doc = docs[documentKind];
    const focusable = focusableIn(doc);
    if (!focusable.length) {
      event.preventDefault();
      doc.focus({ preventScroll: true });
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === doc)) {
      event.preventDefault();
      last.focus({ preventScroll: true });
      return;
    }
    if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus({ preventScroll: true });
    }
  }

  function onPointerMedia() {
    if (view === "desk") syncRoomHint();
  }

  document.addEventListener("keydown", onKey);
  pointerQuery ??= window.matchMedia("(pointer: coarse)");
  pointerQuery.addEventListener("change", onPointerMedia);
  activeRoot = root;
  activeKeyHandler = onKey;
  activeMediaHandler = onPointerMedia;

  setView("entry");
  showDocument(null);

  return { setView, setTransition, setDrawingState, showDocument, setSpatialActions, setTabletProjection };
}
