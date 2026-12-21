const RESOURCE_LABEL = {
  "studio.glb": "Модель мастерской",
  "studio-compact.glb": "Модель мастерской",
  "Модель мастерской": "Модель мастерской",
};

function formatBytes(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return "";
  if (n < 1024) return `${Math.round(n)} Б`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} КБ`;
  return `${(n / (1024 * 1024)).toFixed(1).replace(".", ",")} МБ`;
}

function measured(completed, total) {
  return Number.isFinite(completed) && Number.isFinite(total) && total > 0 && completed >= 0 && completed <= total;
}

function labelFor(resource) {
  if (!resource) return "Открываем мастерскую";
  if (resource === "scene") return "Собираем сцену";
  return RESOURCE_LABEL[resource] || resource;
}

export function bindOpening() {
  const root = document.querySelector("#loading");
  const stage = root?.querySelector(".opening__stage");
  const fill = root?.querySelector(".opening__meter-fill");
  const meter = root?.querySelector(".opening__meter");
  const errorBox = root?.querySelector(".opening__error");
  const errorText = root?.querySelector(".opening__error-text");
  const live = document.querySelector("#scene-status");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let lastLive = "";
  let leaving = false;

  function bootFailed() {
    return Boolean(window.__atelierBootFailure) || document.documentElement.getAttribute("data-atelier-boot") === "error";
  }

  function wipeRunning() {
    if (!root || typeof root.getAnimations !== "function") return false;
    return root.getAnimations().some((animation) => {
      if (animation.animationName !== "opening-wipe") return false;
      const duration = Number(animation.effect?.getTiming?.().duration);
      return Number.isFinite(duration) && duration > 0;
    });
  }

  function announce(message) {
    if (!live || !message || message === lastLive) return;
    lastLive = message;
    live.textContent = message;
  }

  function setStage(text, meterMode, progress, completed, total) {
    if (stage) stage.textContent = text;
    if (!root) return;
    root.dataset.meter = meterMode;
    if (meter) {
      meter.setAttribute("aria-label", text);
      if (meterMode === "determinate") {
        meter.setAttribute("role", "progressbar");
        meter.setAttribute("aria-valuemin", "0");
        meter.setAttribute("aria-valuemax", String(total));
        meter.setAttribute("aria-valuenow", String(completed));
        meter.setAttribute("aria-valuetext", text);
      } else {
        meter.removeAttribute("role");
        meter.removeAttribute("aria-valuemin");
        meter.removeAttribute("aria-valuemax");
        meter.removeAttribute("aria-valuenow");
        meter.removeAttribute("aria-valuetext");
      }
    }
    if (meterMode === "determinate") root.style.setProperty("--opening-progress", `${progress}%`);
    else root.style.removeProperty("--opening-progress");
    if (fill && meterMode !== "determinate") fill.style.width = "";
  }

  function showError(message) {
    if (!root) return;
    leaving = false;
    window.__atelierBootFailure = message;
    document.documentElement.setAttribute("data-atelier-boot", "error");
    root.classList.remove("is-leaving");
    root.hidden = false;
    root.style.visibility = "visible";
    root.style.pointerEvents = "auto";
    if (errorBox) errorBox.hidden = false;
    if (errorText) errorText.textContent = message;
    if (stage) stage.textContent = message;
    if (meter) {
      meter.hidden = true;
      meter.removeAttribute("role");
      meter.removeAttribute("aria-valuemin");
      meter.removeAttribute("aria-valuemax");
      meter.removeAttribute("aria-valuenow");
      meter.removeAttribute("aria-valuetext");
    }
    announce(message);
  }

  function hideOverlay() {
    if (!root || !leaving || bootFailed()) return;
    root.classList.remove("is-leaving");
    root.hidden = true;
  }

  function reveal() {
    if (!root || leaving || bootFailed()) return;
    leaving = true;
    root.style.pointerEvents = "none";
    if (reduced.matches) {
      hideOverlay();
      return;
    }
    root.classList.add("is-leaving");
    if (!wipeRunning()) {
      hideOverlay();
      return;
    }
    const finish = (event) => {
      if (event.target !== root || event.animationName !== "opening-wipe") return;
      root.removeEventListener("animationend", finish);
      root.removeEventListener("animationcancel", finish);
      hideOverlay();
    };
    root.addEventListener("animationend", finish);
    root.addEventListener("animationcancel", finish);
  }

  reduced.addEventListener("change", () => {
    if (leaving && reduced.matches) hideOverlay();
  });

  function onLoad(event = {}) {
    if (event.phase === "error") {
      showError(event.message || "Не удалось открыть мастерскую. Проверьте соединение и перезагрузите страницу.");
      return;
    }
    if (bootFailed()) {
      showError(window.__atelierBootFailure || "Не удалось открыть мастерскую. Перезагрузите страницу.");
      return;
    }
    if (!root || leaving) return;
    if (event.phase === "fallback") {
      announce("3D-сцена недоступна. Программа и контакты открываются кнопками в навигации.");
      reveal();
      return;
    }
    if (event.phase === "first-frame") {
      announce("Мастерская открыта. Войдите к рабочему столу.");
      reveal();
      return;
    }
    if (event.phase !== "assets") return;
    if (event.resource === "scene") {
      setStage("Собираем сцену", "indeterminate");
      announce("Собираем сцену");
      return;
    }
    const name = labelFor(event.resource);
    if (measured(event.completed, event.total)) {
      const ratio = event.completed / event.total;
      setStage(`${name} · ${formatBytes(event.completed)} / ${formatBytes(event.total)}`, "determinate", Math.round(ratio * 1000) / 10, event.completed, event.total);
      announce(name);
      return;
    }
    const loaded = Number.isFinite(event.completed) && event.completed > 0 ? ` · ${formatBytes(event.completed)}` : "";
    setStage(`${name}${loaded}`, "indeterminate");
    announce(name);
  }

  if (bootFailed()) showError(window.__atelierBootFailure || "Не удалось открыть мастерскую. Перезагрузите страницу.");
  else setStage("Открываем мастерскую", "indeterminate");
  return { onLoad, showError, reveal };
}

export function showBootError(message) {
  const opening = bindOpening();
  opening.showError(message);
}
