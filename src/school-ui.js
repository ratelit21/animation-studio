import "./school-ui.css";

const VIEWS = new Set(["entry", "desk", "tablet"]);
const DOCS = new Set(["program", "contacts"]);

const HINTS = {
  entry: "Мастерская анимации. Можно войти и осмотреться.",
  desk: "Опусти взгляд к планшету. Программу и контакты можно открыть сразу.",
  tablet: "Веди по планшету. Взгляд вверх — к предметам.",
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
    <div class="school-ui__bar">
      <p class="school-ui__mark">Мастерская</p>
      <nav class="school-ui__nav" aria-label="Мастерская">
        <button type="button" class="school-ui__btn" data-action="enter">Войти</button>
        <button type="button" class="school-ui__btn" data-action="lookDown" hidden>К планшету</button>
        <button type="button" class="school-ui__btn" data-action="lookUp" hidden>К предметам</button>
        <button type="button" class="school-ui__btn" data-action="openProgram" hidden>Программа</button>
        <button type="button" class="school-ui__btn" data-action="openContacts" hidden>Контакты</button>
        <button type="button" class="school-ui__btn" data-action="reset" hidden>Сначала</button>
      </nav>
    </div>
    <p class="school-ui__hint"></p>
    <div class="school-ui__progress" aria-live="polite">
      <span class="school-ui__progress-label">Лист</span>
      <span class="school-ui__progress-track" aria-hidden="true">
        <span class="school-ui__progress-fill"></span>
      </span>
      <span class="school-ui__progress-value">0%</span>
    </div>
    <div class="school-ui__shade" data-action="closeDoc"></div>
    <article class="school-ui__doc school-ui__doc--program" hidden>
      <p class="school-ui__doc-kicker">Брошюра · примерная программа</p>
      <h2>Программа школы</h2>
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
      <button type="button" class="school-ui__close" data-action="closeDoc">Закрыть брошюру</button>
    </article>
    <article class="school-ui__doc school-ui__doc--contacts" hidden>
      <p class="school-ui__doc-kicker">Бумажка со стола</p>
      <h2>Контакты</h2>
      <p class="school-ui__note">Адрес, телефон и почта пока не указаны. Связь появится на этой бумажке, когда её можно будет назвать прямо.</p>
      <ul class="school-ui__blank" aria-hidden="true">
        <li></li>
        <li></li>
        <li></li>
      </ul>
      <button type="button" class="school-ui__close" data-action="closeDoc">Закрыть записку</button>
    </article>
  `;

  document.body.append(root);

  const hint = root.querySelector(".school-ui__hint");
  const fill = root.querySelector(".school-ui__progress-fill");
  const value = root.querySelector(".school-ui__progress-value");
  const buttons = {
    enter: root.querySelector('[data-action="enter"]'),
    lookDown: root.querySelector('[data-action="lookDown"]'),
    lookUp: root.querySelector('[data-action="lookUp"]'),
    openProgram: root.querySelector('[data-action="openProgram"]'),
    openContacts: root.querySelector('[data-action="openContacts"]'),
    reset: root.querySelector('[data-action="reset"]'),
  };
  const docs = {
    program: root.querySelector(".school-ui__doc--program"),
    contacts: root.querySelector(".school-ui__doc--contacts"),
  };

  let view = "entry";
  let documentKind = null;

  function syncChrome() {
    const atEntry = view === "entry";
    const atDesk = view === "desk";
    const atTablet = view === "tablet";
    buttons.enter.hidden = !atEntry;
    buttons.lookDown.hidden = !atDesk;
    buttons.lookUp.hidden = !(atDesk || atTablet);
    buttons.openProgram.hidden = atEntry;
    buttons.openContacts.hidden = atEntry;
    buttons.reset.hidden = atEntry;
    hint.textContent = HINTS[view];
    hint.hidden = Boolean(documentKind);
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

  function showDocument(kind) {
    const next = DOCS.has(kind) ? kind : null;
    documentKind = next;
    if (next) root.dataset.doc = next;
    else delete root.dataset.doc;
    docs.program.hidden = next !== "program";
    docs.contacts.hidden = next !== "contacts";
    syncChrome();
    if (next) {
      const closeBtn = docs[next].querySelector(".school-ui__close");
      closeBtn.focus({ preventScroll: true });
    }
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
