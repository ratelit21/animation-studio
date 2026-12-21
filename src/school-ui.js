import "./school-ui.css";

const VIEWS = new Set(["entry", "desk", "tablet"]);
const DOCS = new Set(["program", "contacts"]);
const STAGES = new Set(["outline", "color", "ready"]);
const STAGE_LABEL = {
  outline: "1/2 Контур",
  color: "2/2 Цвет",
  ready: "Рисунок готов",
};
const STAGE_HINT = {
  outline: "Ведите по листу",
  color: "Контур готов. Ведите стилусом, чтобы добавить цвет",
  ready: "Рисунок готов",
};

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

function atelierMain() {
  return document.querySelector("main#atelier") || document.querySelector("main");
}

function setMainInert(on) {
  const main = atelierMain();
  if (!main) return;
  if (on) main.setAttribute("inert", "");
  else main.removeAttribute("inert");
}

export function mountSchoolUI(handlers = {}) {
  if (activeRoot) {
    if (activeKeyHandler) document.removeEventListener("keydown", activeKeyHandler);
    activeRoot.remove();
    activeRoot = null;
    activeKeyHandler = null;
    setMainInert(false);
  }

  const root = document.createElement("div");
  root.className = "school-ui";
  root.dataset.view = "entry";
  root.innerHTML = `
    <div class="school-ui__entry">
      <button type="button" class="school-ui__ctrl school-ui__ctrl--reserve" data-action="enter" aria-label="Войти в студию">Войти</button>
    </div>
    <header class="school-ui__chrome">
      <div class="school-ui__identity">
        <p class="school-ui__mark">Мастерская</p>
        <p class="school-ui__niche">Школа рисунка и анимации</p>
      </div>
      <nav class="school-ui__nav" aria-label="Навигация мастерской">
        <button type="button" class="school-ui__ctrl school-ui__ctrl--path" data-action="lookDown" hidden>К планшету</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--path" data-action="lookUp" hidden>К столу</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--doc" data-action="openProgram" hidden aria-expanded="false" aria-controls="school-ui-program">Программа</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--doc" data-action="openContacts" hidden aria-expanded="false" aria-controls="school-ui-contacts">Контакты</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--quiet" data-action="reset" hidden aria-label="Ко входу">Ко входу</button>
      </nav>
    </header>
    <p class="school-ui__hint school-ui__hint--room" hidden>Потяни, чтобы осмотреться</p>
    <div class="school-ui__tool" hidden>
      <div class="school-ui__progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-labelledby="school-ui-progress-label" aria-describedby="school-ui-draw-hint">
        <span class="school-ui__progress-head">
          <span class="school-ui__progress-label" id="school-ui-progress-label">1/2 Контур</span>
          <span class="school-ui__progress-value">0%</span>
        </span>
        <span class="school-ui__progress-track" aria-hidden="true">
          <span class="school-ui__progress-fill"></span>
        </span>
      </div>
      <p class="school-ui__hint school-ui__hint--draw" id="school-ui-draw-hint">Ведите по листу</p>
      <div class="school-ui__tool-actions">
        <button type="button" class="school-ui__ctrl school-ui__ctrl--sheet" data-action="assist" aria-label="Подсказать следующую незакрашенную область">Подсказка</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--sheet" data-action="resetDrawing" aria-label="Очистить экран планшета">Сброс</button>
      </div>
      <p class="school-ui__status" id="school-ui-tablet-status" aria-live="polite"></p>
    </div>
    <div class="school-ui__shade" data-action="closeDoc"></div>
    <article class="school-ui__doc school-ui__doc--program" id="school-ui-program" hidden role="dialog" aria-modal="true" aria-labelledby="school-ui-program-title" tabindex="-1">
      <div class="school-ui__doc-body">
      <p class="school-ui__doc-kicker">Лист со стола · программа</p>
      <h2 id="school-ui-program-title">Программа студии</h2>
      <p class="school-ui__doc-lead">От линии до короткой сцены.</p>
      <ol class="school-ui__steps">
        <li>
          <strong>Наблюдение и линия</strong>
          <span>Смотрим на предмет дольше, чем рисуем. Давление карандаша, край, пауза в штрихе.</span>
        </li>
        <li>
          <strong>Конструкция фигуры</strong>
          <span>Простые объёмы, пропорции и опорные точки. Фигура собирается, а не обводится с картинки.</span>
        </li>
        <li>
          <strong>Поза и жест</strong>
          <span>Вес, силуэт и направление взгляда. Поза должна читаться с нескольких шагов.</span>
        </li>
        <li>
          <strong>Движение</strong>
          <span>Ключевые кадры, промежутки и тайминг. Движение начинается с ясной позы, а не с суеты линий.</span>
        </li>
        <li>
          <strong>Раскадровка</strong>
          <span>Сцена по кадрам: что видно зрителю, где пауза и куда ведёт взгляд.</span>
        </li>
        <li>
          <strong>Короткая сцена</strong>
          <span>От эскиза до собранного фрагмента. Работа заканчивается просмотром за столом.</span>
        </li>
      </ol>
      </div>
      <button type="button" class="school-ui__close" data-action="closeDoc">Закрыть</button>
    </article>
    <article class="school-ui__doc school-ui__doc--contacts" id="school-ui-contacts" hidden role="dialog" aria-modal="true" aria-labelledby="school-ui-contacts-title" tabindex="-1">
      <div class="school-ui__doc-body">
      <p class="school-ui__doc-kicker">Лист со стола · контакты</p>
      <h2 id="school-ui-contacts-title">Контакты</h2>
      <p class="school-ui__note">Контакты школы пока не опубликованы.</p>
      </div>
      <button type="button" class="school-ui__close" data-action="closeDoc">Закрыть</button>
    </article>
  `;

  document.body.append(root);

  const fill = root.querySelector(".school-ui__progress-fill");
  const value = root.querySelector(".school-ui__progress-value");
  const progress = root.querySelector(".school-ui__progress");
  const progressLabel = root.querySelector("#school-ui-progress-label");
  const drawHint = root.querySelector("#school-ui-draw-hint");
  const tool = root.querySelector(".school-ui__tool");
  const chrome = root.querySelector(".school-ui__chrome");
  const entry = root.querySelector(".school-ui__entry");
  const roomHint = root.querySelector(".school-ui__hint--room");
  const tabletStatus = root.querySelector("#school-ui-tablet-status");
  const nav = root.querySelector(".school-ui__nav");
  const toolActions = root.querySelector(".school-ui__tool-actions");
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
  };

  let view = "entry";
  let documentKind = null;
  let lastFocus = null;
  let stage = "outline";
  let progressFrac = 0;

  function placeLookUp() {
    const atTablet = view === "tablet";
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

  function syncDrawHint(forceShow) {
    const visible =
      forceShow ||
      ((stage === "outline" || stage === "color") && progressFrac <= 0);
    drawHint.hidden = !visible;
    if (visible) drawHint.textContent = STAGE_HINT[stage];
    if (visible) progress.setAttribute("aria-describedby", "school-ui-draw-hint");
    else progress.removeAttribute("aria-describedby");
  }

  function syncChrome() {
    const atEntry = view === "entry";
    const atDesk = view === "desk";
    const atTablet = view === "tablet";
    const docOpen = Boolean(documentKind);
    entry.hidden = !atEntry;
    buttons.enter.hidden = !atEntry;
    chrome.hidden = atTablet;
    buttons.lookDown.hidden = !atDesk;
    placeLookUp();
    buttons.openProgram.hidden = !atDesk;
    buttons.openContacts.hidden = !atDesk;
    buttons.reset.hidden = !atDesk;
    tool.hidden = !atTablet || docOpen;
    roomHint.hidden = true;
    chrome.toggleAttribute("inert", docOpen);
    entry.toggleAttribute("inert", docOpen);
    tool.toggleAttribute("inert", docOpen);
    setMainInert(docOpen);
    buttons.openProgram.setAttribute("aria-expanded", documentKind === "program" ? "true" : "false");
    buttons.openContacts.setAttribute("aria-expanded", documentKind === "contacts" ? "true" : "false");
  }

  function setView(next) {
    if (!VIEWS.has(next)) return;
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
    syncDrawHint(stage === "outline" || stage === "color");
    progress.setAttribute("aria-valuetext", `${STAGE_LABEL[stage]}, ${value.textContent}`);
  }

  function setProgress(fraction) {
    progressFrac = clamp01(fraction);
    const pct = Math.round(progressFrac * 100);
    fill.style.width = `${pct}%`;
    value.textContent = `${pct}%`;
    progress.setAttribute("aria-valuenow", String(pct));
    progress.setAttribute("aria-valuetext", `${STAGE_LABEL[stage]}, ${pct}%`);
    syncDrawHint();
  }

  function restoreFocus() {
    const target = lastFocus;
    lastFocus = null;
    const usable =
      target &&
      target !== document.body &&
      target !== document.documentElement &&
      typeof target.focus === "function" &&
      document.contains(target) &&
      !target.closest("[hidden]") &&
      !target.closest("[inert]");
    if (usable) {
      target.focus({ preventScroll: true });
      return;
    }
    const fallback =
      view === "entry" ? buttons.enter : view === "tablet" ? buttons.lookUp : buttons.openProgram;
    if (fallback && !fallback.hidden) fallback.focus({ preventScroll: true });
  }

  function focusableIn(doc) {
    return [...doc.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
      (el) => !el.hidden && !el.disabled && el.getClientRects().length > 0
    );
  }

  function showDocument(kind) {
    const next = DOCS.has(kind) ? kind : null;
    const wasOpen = Boolean(documentKind);
    if (next && !wasOpen) lastFocus = document.activeElement;
    documentKind = next;
    if (next) root.dataset.doc = next;
    else delete root.dataset.doc;
    docs.program.hidden = next !== "program";
    docs.contacts.hidden = next !== "contacts";
    syncChrome();
    if (next) {
      docs[next].focus({ preventScroll: true });
      return;
    }
    if (wasOpen) restoreFocus();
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

  document.addEventListener("keydown", onKey);
  activeRoot = root;
  activeKeyHandler = onKey;

  setView("entry");
  setStage("outline");
  setProgress(0);
  showDocument(null);

  return { setView, setProgress, setStage, showDocument };
}
