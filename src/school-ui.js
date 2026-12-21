import "./school-ui.css";

const VIEWS = new Set(["entry", "desk", "tablet"]);
const DOCS = new Set(["program", "contacts", "notebook"]);
const SPATIAL_ACTIONS = new Set(["tablet", "program", "contacts"]);
const STAGES = new Set(["outline", "color", "ready"]);
const STAGE_LABEL = {
  outline: "01 Контур",
  color: "02 Раскраска",
  ready: "Готово",
};
const STAGE_HINT = {
  outline: "Ведите по штриховке",
  color: "Закрасьте штриховку",
  ready: "Рисунок завершён",
};
const CTA_MARK = `
  <svg class="school-ui__mark-svg" viewBox="0 0 28 12" width="28" height="12" aria-hidden="true" focusable="false">
    <path d="M1 6h20.2" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/>
    <path d="M17.4 1.6 25.6 6l-8.2 4.4" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
`;

function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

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
    <header class="school-ui__chrome">
      <div class="school-ui__identity">
        <p class="school-ui__slate">
          <span class="school-ui__slate-no">КАДР 02</span>
          <span class="school-ui__slate-rule" aria-hidden="true"></span>
          <span class="school-ui__slate-chapter">РАБОЧИЙ СТОЛ</span>
        </p>
        <p class="school-ui__mark">Линия</p>
      </div>
      <nav class="school-ui__nav" aria-label="Навигация мастерской">
        <button type="button" class="school-ui__ctrl school-ui__ctrl--path" data-action="lookDown" hidden>Рисовать</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--path" data-action="lookUp" hidden>К столу</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--doc" data-action="openProgram" hidden aria-expanded="false" aria-controls="school-ui-program">Программа</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--doc" data-action="openContacts" hidden aria-expanded="false" aria-controls="school-ui-contacts">Контакты</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--quiet" data-action="reset" hidden aria-label="Ко входу">Ко входу</button>
      </nav>
    </header>
    <p class="school-ui__hint school-ui__hint--room" hidden>Потяните, чтобы осмотреться</p>
    <div class="school-ui__tool" hidden>
      <div class="school-ui__progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-labelledby="school-ui-progress-label" aria-describedby="school-ui-draw-hint">
        <span class="school-ui__progress-head">
          <span class="school-ui__progress-label" id="school-ui-progress-label">01 Контур</span>
          <span class="school-ui__progress-value">0%</span>
        </span>
        <span class="school-ui__progress-track" aria-hidden="true">
          <span class="school-ui__progress-fill"></span>
        </span>
        <ol class="school-ui__stages" aria-hidden="true">
          <li data-stage-mark="outline">01 Контур</li>
          <li data-stage-mark="color">02 Раскраска</li>
          <li data-stage-mark="ready">Готово</li>
        </ol>
      </div>
      <p class="school-ui__hint school-ui__hint--draw" id="school-ui-draw-hint">Ведите по штриховке</p>
      <div class="school-ui__tool-actions">
        <button type="button" class="school-ui__ctrl school-ui__ctrl--sheet" data-action="assist" aria-label="Где осталось рисовать">Где осталось</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--sheet" data-action="resetDrawing" aria-label="Очистить рисунок">Очистить</button>
      </div>
      <p class="school-ui__status" id="school-ui-tablet-status" aria-live="polite"></p>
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

  const fill = root.querySelector(".school-ui__progress-fill");
  const value = root.querySelector(".school-ui__progress-value");
  const progress = root.querySelector(".school-ui__progress");
  const progressLabel = root.querySelector("#school-ui-progress-label");
  const stageMarks = [...root.querySelectorAll("[data-stage-mark]")];
  const drawHint = root.querySelector("#school-ui-draw-hint");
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
    resetDrawing: root.querySelector('[data-action="resetDrawing"]'),
    assist: root.querySelector('[data-action="assist"]'),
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
  let stage = "outline";
  let progressFrac = 0;

  function placeLookUp() {
    const atTablet = !transitionTarget && view === "tablet";
    buttons.lookUp.textContent = "К столу";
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

  function syncDrawHint() {
    const closeToFinish = stage !== "ready" && progressFrac >= 0.90;
    const message = closeToFinish ? "Проведите по метке" : STAGE_HINT[stage];
    drawHint.hidden = false;
    if (drawHint.textContent !== message) drawHint.textContent = message;
    progress.setAttribute("aria-describedby", "school-ui-draw-hint");
  }

  function syncStageMarks() {
    for (const mark of stageMarks) {
      mark.classList.toggle("is-current", mark.dataset.stageMark === stage);
      mark.classList.toggle(
        "is-done",
        (stage === "color" && mark.dataset.stageMark === "outline") ||
          (stage === "ready" && mark.dataset.stageMark !== "ready")
      );
    }
  }

  function syncRoomHint() {
    roomHint.textContent = coarsePointer()
      ? "Проведите, чтобы осмотреться"
      : "Потяните, чтобы осмотреться";
  }

  function deskMenuReady() {
    return !transitionTarget && view === "desk" && !documentKind;
  }

  function syncDeskActions(atDesk) {
    const showMenu = atDesk && !documentKind;
    for (const [kind, button] of [
      ["tablet", buttons.lookDown], ["program", buttons.openProgram], ["contacts", buttons.openContacts],
    ]) {
      // Preserve current keyboard focus until blur rather than removing the
      // focused fallback as a camera move brings its matching prop into view.
      button.hidden = !showMenu || (spatialVisible.has(kind) && document.activeElement !== button);
    }
  }

  function setSpatialActions(actions) {
    // Surface integration contract: only actionable (including keyboard),
    // actually visible spatial controls displace existing menu controls.
    // While a document is open the scene reports [] because the modal made
    // the desk inert; that is not beacon loss and must not rebuild fallbacks.
    if (documentKind) return;
    const next = new Set();
    for (const action of actions ?? []) {
      if (SPATIAL_ACTIONS.has(action)) next.add(action);
    }
    if (next.size === spatialVisible.size && [...next].every(action => spatialVisible.has(action))) return;
    spatialVisible = next;
    syncDeskActions(deskMenuReady());
  }

  nav.addEventListener("focusout", () => {
    queueMicrotask(() => syncDeskActions(deskMenuReady()));
  });

  function syncChrome() {
    const atEntry = !transitionTarget && view === "entry";
    const atDesk = !transitionTarget && view === "desk";
    const atTablet = !transitionTarget && view === "tablet";
    const docOpen = Boolean(documentKind);
    transitionText.hidden = !transitionTarget;
    entry.hidden = !atEntry;
    buttons.enter.hidden = !atEntry;
    chrome.hidden = !atDesk;
    nav.hidden = Boolean(documentKind);
    syncDeskActions(atDesk);
    placeLookUp();
    buttons.reset.hidden = !atDesk || Boolean(documentKind);
    tool.hidden = !atTablet || docOpen;
    roomHint.hidden = !atDesk || docOpen;
    if (atDesk) syncRoomHint();
    chrome.toggleAttribute("inert", docOpen);
    entry.toggleAttribute("inert", docOpen);
    tool.toggleAttribute("inert", docOpen);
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
    syncChrome();
  }

  function setStage(next) {
    if (!STAGES.has(next)) return;
    stage = next;
    root.dataset.stage = stage;
    progressLabel.textContent = STAGE_LABEL[stage];
    tabletStatus.textContent = "";
    syncStageMarks();
    buttons.assist.disabled = stage === "ready";
    syncDrawHint();
    progress.setAttribute("aria-valuetext", `${STAGE_LABEL[stage]}, ${value.textContent}`);
  }

  function setProgress(fraction) {
    progressFrac = clamp01(fraction);
    const pct = stage === "ready" ? 100 : Math.min(99, Math.round(progressFrac * 100));
    fill.style.width = `${pct}%`;
    value.textContent = `${pct}%`;
    progress.setAttribute("aria-valuenow", String(pct));
    progress.setAttribute("aria-valuetext", `${STAGE_LABEL[stage]}, ${pct}%`);
    syncDrawHint();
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

  function requestAssist() {
    const canvas = document.querySelector("#atelier canvas");
    if (!canvas) return;
    canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "h", bubbles: true, cancelable: true }));
    tabletStatus.textContent =
      stage === "ready"
        ? STAGE_HINT.ready
        : "Подсказка ставит стилус к незакрашенной области. Само движение не рисует.";
  }

  function onAction(action) {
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
    if (action === "enter") call(handlers.enter);
    if (action === "lookDown") call(handlers.lookDown);
    if (action === "lookUp") call(handlers.lookUp);
    if (action === "openProgram") call(handlers.openProgram);
    if (action === "openContacts") call(handlers.openContacts);
    if (action === "reset") call(handlers.reset);
    if (action === "resetDrawing") call(handlers.resetDrawing);
    if (action === "assist") requestAssist();
  }

  root.addEventListener("click", (event) => {
    const target = event.target.closest("[data-action]");
    if (!target || !root.contains(target)) return;
    onAction(target.dataset.action);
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
  setStage("outline");
  setProgress(0);
  showDocument(null);

  return { setView, setTransition, setProgress, setStage, showDocument, setSpatialActions };
}
