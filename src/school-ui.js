import "./school-ui.css";

const VIEWS = new Set(["entry", "desk", "tablet"]);
const DOCS = new Set(["program", "contacts"]);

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

export function mountSchoolUI(handlers = {}) {
  if (activeRoot) {
    if (activeKeyHandler) document.removeEventListener("keydown", activeKeyHandler);
    activeRoot.remove();
    activeRoot = null;
    activeKeyHandler = null;
  }

  const root = document.createElement("div");
  root.className = "school-ui";
  root.dataset.view = "entry";
  root.innerHTML = `
    <button type="button" class="school-ui__ctrl school-ui__ctrl--reserve" data-action="enter" aria-label="Войти в мастерскую" aria-describedby="school-ui-chair-hint">Войти</button>
    <p class="school-ui__hint school-ui__hint--enter" id="school-ui-chair-hint">Нажми на кресло</p>
    <header class="school-ui__chrome">
      <p class="school-ui__mark">Мастерская</p>
      <nav class="school-ui__nav" aria-label="Навигация мастерской">
        <button type="button" class="school-ui__ctrl school-ui__ctrl--path" data-action="lookDown" hidden>К планшету</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--path" data-action="lookUp" hidden>К предметам</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--doc" data-action="openProgram" hidden aria-expanded="false">Программа</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--doc" data-action="openContacts" hidden aria-expanded="false">Контакты</button>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--quiet" data-action="reset" hidden aria-label="Вернуться ко входу и начать сначала">Сначала</button>
      </nav>
    </header>
    <p class="school-ui__hint school-ui__hint--room" hidden>Потяни, чтобы осмотреться</p>
    <div class="school-ui__tool" hidden>
      <div class="school-ui__session">
        <p class="school-ui__session-title">Эскиз</p>
        <p class="school-ui__hint school-ui__hint--stylus">Цвет появляется под стилусом от жеста.</p>
      </div>
      <div class="school-ui__session-bar">
        <div class="school-ui__progress" aria-live="polite">
          <span class="school-ui__progress-label">Холст</span>
          <span class="school-ui__progress-track" aria-hidden="true">
            <span class="school-ui__progress-fill"></span>
          </span>
          <span class="school-ui__progress-value">0%</span>
        </div>
        <button type="button" class="school-ui__ctrl school-ui__ctrl--sheet" data-action="resetDrawing">Новый рисунок</button>
      </div>
    </div>
    <div class="school-ui__shade" data-action="closeDoc"></div>
    <article class="school-ui__doc school-ui__doc--program" hidden aria-labelledby="school-ui-program-title">
      <div class="school-ui__doc-body">
      <p class="school-ui__doc-kicker">Брошюра · примерная программа</p>
      <h2 id="school-ui-program-title">Программа школы</h2>
      <p class="school-ui__doc-lead">Короткий ход занятий: от наблюдения к собранной сцене. Это учебный план мастерской, без записи и оплаты.</p>
      <ol class="school-ui__steps">
        <li>
          <strong>Наблюдение и линия</strong>
          <span>Смотрим на предмет дольше, чем рисуем. Давление карандаша, край, пауза в штрихе.</span>
        </li>
        <li>
          <strong>Конструкция персонажа</strong>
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
    <article class="school-ui__doc school-ui__doc--contacts" hidden aria-labelledby="school-ui-contacts-title">
      <div class="school-ui__doc-body">
      <p class="school-ui__doc-kicker">Бумажка со стола</p>
      <h2 id="school-ui-contacts-title">Контакты</h2>
      <p class="school-ui__note">Адрес, телефон и почта пока не указаны. Связь появится на этой бумажке, когда её можно будет назвать прямо.</p>
      <ul class="school-ui__blank" aria-hidden="true">
        <li></li>
        <li></li>
        <li></li>
      </ul>
      </div>
      <button type="button" class="school-ui__close" data-action="closeDoc">Закрыть</button>
    </article>
  `;

  document.body.append(root);

  const fill = root.querySelector(".school-ui__progress-fill");
  const value = root.querySelector(".school-ui__progress-value");
  const tool = root.querySelector(".school-ui__tool");
  const roomHint = root.querySelector(".school-ui__hint--room");
  const enterHint = root.querySelector(".school-ui__hint--enter");
  enterHint.style.cssText =
    "position:absolute;left:max(96px,calc(env(safe-area-inset-left) + 82px));bottom:max(28px,calc(env(safe-area-inset-bottom) + 16px));max-width:calc(100vw - 120px);";
  const buttons = {
    enter: root.querySelector('[data-action="enter"]'),
    lookDown: root.querySelector('[data-action="lookDown"]'),
    lookUp: root.querySelector('[data-action="lookUp"]'),
    openProgram: root.querySelector('[data-action="openProgram"]'),
    openContacts: root.querySelector('[data-action="openContacts"]'),
    reset: root.querySelector('[data-action="reset"]'),
    resetDrawing: root.querySelector('[data-action="resetDrawing"]'),
  };
  const docs = {
    program: root.querySelector(".school-ui__doc--program"),
    contacts: root.querySelector(".school-ui__doc--contacts"),
  };

  let view = "entry";
  let documentKind = null;
  let lastFocus = null;

  function syncChrome() {
    const atEntry = view === "entry";
    const atDesk = view === "desk";
    const atTablet = view === "tablet";
    const docOpen = Boolean(documentKind);
    buttons.enter.hidden = !atEntry;
    enterHint.hidden = !atEntry;
    buttons.lookDown.hidden = !atDesk;
    buttons.lookUp.hidden = !atTablet;
    buttons.openProgram.hidden = atEntry;
    buttons.openContacts.hidden = atEntry;
    buttons.reset.hidden = !atDesk;
    buttons.resetDrawing.hidden = !atTablet;
    tool.hidden = !atTablet || docOpen;
    roomHint.hidden = !atDesk || docOpen;
    buttons.openProgram.setAttribute("aria-expanded", documentKind === "program" ? "true" : "false");
    buttons.openContacts.setAttribute("aria-expanded", documentKind === "contacts" ? "true" : "false");
  }

  function setView(next) {
    if (!VIEWS.has(next)) return;
    view = next;
    root.dataset.view = view;
    syncChrome();
  }

  function setProgress(fraction) {
    const pct = Math.round(clamp01(fraction) * 100);
    fill.style.width = `${pct}%`;
    value.textContent = `${pct}%`;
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
      !target.closest("[hidden]");
    if (usable) {
      target.focus({ preventScroll: true });
      return;
    }
    const fallback =
      view === "entry" ? buttons.enter : view === "tablet" ? buttons.lookUp : buttons.openProgram;
    if (fallback && !fallback.hidden) fallback.focus({ preventScroll: true });
  }

  function showDocument(kind) {
    const next = DOCS.has(kind) ? kind : null;
    const wasOpen = Boolean(documentKind);
    documentKind = next;
    if (next) root.dataset.doc = next;
    else delete root.dataset.doc;
    docs.program.hidden = next !== "program";
    docs.contacts.hidden = next !== "contacts";
    syncChrome();
    if (next) {
      if (!wasOpen) lastFocus = document.activeElement;
      const closeBtn = docs[next].querySelector(".school-ui__close");
      closeBtn.focus({ preventScroll: true });
      return;
    }
    if (wasOpen) restoreFocus();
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
  }

  root.addEventListener("click", (event) => {
    const target = event.target.closest("[data-action]");
    if (!target || !root.contains(target)) return;
    onAction(target.dataset.action);
  });

  function onKey(event) {
    if (event.key === "Escape" && documentKind) {
      event.preventDefault();
      showDocument(null);
    }
  }

  document.addEventListener("keydown", onKey);
  activeRoot = root;
  activeKeyHandler = onKey;

  setView("entry");
  setProgress(0);
  showDocument(null);

  return { setView, setProgress, showDocument };
}
