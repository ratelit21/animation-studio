import './cinematic-audio.css';

const STORAGE_KEY = 'atelier.cinematic.audio';
const VIEWS = new Set(['entry', 'desk', 'tablet']);
const CUES = new Set(['interact', 'paper', 'reset']);
const STROKE_PHASES = new Set(['outline', 'color']);
const RAMP = 0.034;
const MASTER_ON = 0.88;
const STROKE_PARAM_DT = 1 / 30;
const CITY_ASSET = `${import.meta.env.BASE_URL}assets/audio/atelier-night-traffic.mp3`;
const CITY_GAIN = 0.25;
const CITY_GAIN_CLOSED = 0.074;
const CITY_LPF_OPEN = 2250;
const CITY_LPF_CLOSED = 580;
const CITY_LPF_Q = 0.55;
const APERTURE_FADE_MIN = 0.08;
const APERTURE_FADE_MAX = 1.5;
const GESTURE_EVENTS = ['pointerdown', 'keydown', 'touchend'];
const AUDIO_WAKE_BLOCK =
  '[data-atelier-window-control], [data-beacon="window"], #atelier canvas';

const ICON_MUTED = `
<svg class="atelier-audio-toggle__icon atelier-audio-toggle__icon--muted" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" focusable="false">
  <path d="M3.2 7.1h2.1L8.6 4.4v9.2L5.3 10.9H3.2A.7.7 0 0 1 2.5 10.2V7.8a.7.7 0 0 1 .7-.7Z" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round"/>
  <path d="M11.1 7.1 15 11.9M15 7.1l-3.9 4.8" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
</svg>`;

const ICON_WAVES = `
<svg class="atelier-audio-toggle__icon atelier-audio-toggle__icon--waves" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" focusable="false">
  <path d="M3.2 7.1h2.1L8.6 4.4v9.2L5.3 10.9H3.2A.7.7 0 0 1 2.5 10.2V7.8a.7.7 0 0 1 .7-.7Z" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round"/>
  <path d="M11.2 6.4c.9.8.9 4.4 0 5.2M13.3 5.1c1.6 1.5 1.6 6.3 0 7.8" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
</svg>`;

function audioCtor() {
  return window.AudioContext || window.webkitAudioContext || null;
}

function readWanted() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

function writeWanted(on) {
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? '1' : '0');
  } catch {
    /* preference stays in-memory if storage is blocked */
  }
}

function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ramp(param, value, ctx, tau = RAMP) {
  const now = ctx.currentTime;
  try {
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, tau);
  } catch {
    param.value = value;
  }
}

function boundApertureDuration(seconds) {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n <= 0) return APERTURE_FADE_MIN;
  if (n < APERTURE_FADE_MIN) return APERTURE_FADE_MIN;
  if (n > APERTURE_FADE_MAX) return APERTURE_FADE_MAX;
  return n;
}

function makeParamHold(value) {
  return { from: value, to: value, start: 0, duration: 0 };
}

function heldParamValue(hold, now) {
  if (!(hold.duration > 0)) return hold.to;
  const x = (now - hold.start) / hold.duration;
  if (x <= 0) return hold.from;
  if (x >= 1) return hold.to;
  return hold.from + (hold.to - hold.from) * x;
}

function rampHeldParam(param, hold, target, ctx, duration) {
  const now = ctx.currentTime;
  const current = heldParamValue(hold, now);
  let heldNative = false;
  if (typeof param.cancelAndHoldAtTime === 'function') {
    try {
      param.cancelAndHoldAtTime(now);
      heldNative = true;
    } catch {
      heldNative = false;
    }
  }
  if (!heldNative) {
    try {
      param.cancelScheduledValues(now);
    } catch {
      /* automation already gone */
    }
  }
  if (!(duration > 0)) {
    try {
      param.setValueAtTime(target, now);
    } catch {
      try {
        param.setValueAtTime(target, now + 0.0001);
      } catch {
        /* context already closed */
      }
    }
    hold.from = target;
    hold.to = target;
    hold.start = now;
    hold.duration = 0;
    return;
  }
  try {
    param.setValueAtTime(current, now);
  } catch {
    /* cancelAndHoldAtTime already anchored this instant */
  }
  try {
    param.linearRampToValueAtTime(target, now + duration);
  } catch {
    try {
      param.setValueAtTime(current, now);
      param.linearRampToValueAtTime(target, now + duration);
    } catch {
      /* context already closed */
    }
  }
  hold.from = current;
  hold.to = target;
  hold.start = now;
  hold.duration = duration;
}

function cityProfile(open) {
  return open
    ? { gain: CITY_GAIN, freq: CITY_LPF_OPEN }
    : { gain: CITY_GAIN_CLOSED, freq: CITY_LPF_CLOSED };
}

function citySpaceFromProgress(progress) {
  const x = clamp01(progress);
  const eased = x * x * (3 - 2 * x);
  return 1 - eased;
}

function userActivationAllows() {
  const activation = navigator.userActivation;
  if (!activation) return true;
  return activation.isActive === true;
}

function blocksAudioWake(event) {
  const node = event.target;
  if (!(node instanceof Element)) return false;
  try {
    return Boolean(node.closest(AUDIO_WAKE_BLOCK));
  } catch {
    return false;
  }
}

function cityAssetUrl() {
  return new URL(CITY_ASSET, document.baseURI).href;
}

function prepareCityLoop(ctx, decoded) {
  if (!ctx || !decoded || decoded.numberOfChannels < 1 || decoded.length < 1) return decoded;
  const sr = decoded.sampleRate;
  const pad = Math.round(sr * 0.055);
  const fade = Math.round(sr * 0.12);
  const start = pad;
  const end = decoded.length - pad;
  const retained = end - start;
  if (pad < 1 || fade < 2 || retained <= fade + 1) return decoded;

  const length = retained - fade;
  const looped = ctx.createBuffer(decoded.numberOfChannels, length, sr);
  for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
    const src = decoded.getChannelData(channel);
    const dst = looped.getChannelData(channel);
    for (let i = 0; i < length; i += 1) dst[i] = src[start + i];
    for (let i = 0; i < fade; i += 1) {
      const x = i / fade;
      const w = 0.5 - 0.5 * Math.cos(Math.PI * x);
      dst[i] = src[start + length + i] * (1 - w) + src[start + i] * w;
    }
  }
  return looped;
}

function makeNoiseBuffer(ctx, seconds, seed, color) {
  const sr = ctx.sampleRate;
  const fade = Math.max(32, Math.floor(sr * 0.08));
  const length = Math.max(64, Math.floor(sr * seconds));
  const extra = length + fade;
  const buffer = ctx.createBuffer(1, length, sr);
  const data = buffer.getChannelData(0);
  const src = new Float32Array(extra);
  const rand = mulberry32(seed);
  let lp = 0;
  for (let i = 0; i < extra; i += 1) {
    const white = rand() * 2 - 1;
    lp = lp * color + white * (1 - color);
    src[i] = lp;
  }
  for (let i = 0; i < length; i += 1) data[i] = src[i];
  for (let i = 0; i < fade; i += 1) {
    const x = i / fade;
    const fadeIn = 0.5 - 0.5 * Math.cos(Math.PI * x);
    data[i] = src[length + i] * (1 - fadeIn) + src[i] * fadeIn;
  }
  return buffer;
}

function makeStepBuffer(ctx, variant) {
  const sr = ctx.sampleRate;
  const duration = 0.2 + (variant % 3) * 0.01;
  const length = Math.floor(sr * duration);
  const buffer = ctx.createBuffer(1, length, sr);
  const data = buffer.getChannelData(0);
  const rand = mulberry32(0x51e701 + variant * 173);
  const heelHz = 76 + (variant % 5) * 3.4;
  const toeAt = Math.floor(sr * (0.058 + (variant % 4) * 0.0055));
  let heelLp = 0;
  let toeLp = 0;

  for (let i = 0; i < length; i += 1) {
    const t = i / sr;
    const heelAttack = t < 0.0035 ? t / 0.0035 : 1;
    const heelEnv = heelAttack * Math.exp(-t * 26);
    heelLp = heelLp * 0.8 + (rand() * 2 - 1) * 0.2;
    const heel =
      Math.sin(2 * Math.PI * heelHz * t) * heelEnv * 0.34 + heelLp * heelEnv * 0.26;

    let toe = 0;
    if (i >= toeAt) {
      const tt = (i - toeAt) / sr;
      const toeAttack = tt < 0.0028 ? tt / 0.0028 : 1;
      const toeEnv = toeAttack * Math.exp(-tt * 34);
      toeLp = toeLp * 0.55 + (rand() * 2 - 1) * 0.45;
      toe = toeLp * toeEnv * 0.15;
    }

    data[i] = heel + toe;
  }

  return buffer;
}

function makePaperBuffer(ctx, variant) {
  const sr = ctx.sampleRate;
  const duration = 0.11 + (variant % 3) * 0.018;
  const length = Math.floor(sr * duration);
  const buffer = ctx.createBuffer(1, length, sr);
  const data = buffer.getChannelData(0);
  const rand = mulberry32(0x9a11e + variant * 97);
  let lp = 0;
  for (let i = 0; i < length; i += 1) {
    const t = i / length;
    const env = Math.sin(Math.PI * t) * (0.55 + 0.45 * Math.sin(Math.PI * t * (2.2 + variant * 0.2)));
    lp = lp * 0.42 + (rand() * 2 - 1) * 0.58;
    data[i] = lp * env * 0.55;
  }
  return buffer;
}

function makeClickBuffer(ctx) {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * 0.018);
  const buffer = ctx.createBuffer(1, length, sr);
  const data = buffer.getChannelData(0);
  const rand = mulberry32(0xc11c);
  for (let i = 0; i < length; i += 1) {
    const t = i / sr;
    const env = Math.exp(-t * 220);
    data[i] = (rand() * 2 - 1) * env * 0.22 + Math.sin(2 * Math.PI * 620 * t) * env * 0.08;
  }
  return buffer;
}

function noopApi() {
  return {
    setReady() {},
    setSuppressed() {},
    setView() {},
    setWindowAperture() {},
    beginTrustedEntry() {},
    beginThresholdExit() {},
    setThresholdExit() {},
    arriveThreshold() {},
    step() {},
    cue() {},
    stroke() {},
    stopStroke() {},
    destroy() {},
  };
}

export function createCinematicAudio({ mount = document.body } = {}) {
  const Ctor = audioCtor();
  const host = mount instanceof Element ? mount : document.body;
  if (!Ctor || !host) return noopApi();

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'atelier-audio-toggle';
  button.hidden = true;
  button.setAttribute('aria-label', 'Звук');
  button.setAttribute('aria-pressed', 'false');
  button.dataset.view = 'entry';
  button.dataset.state = 'off';
  button.innerHTML = ICON_MUTED + ICON_WAVES;
  host.append(button);

  let destroyed = false;
  let ready = false;
  let suppressed = false;
  let wanted = readWanted();
  let playing = false;
  let holdForGesture = wanted;
  let deskEntered = false;
  let audioActivated = false;
  let apertureOpen = true;
  let cityGainHold = makeParamHold(CITY_GAIN);
  let cityLpfHold = makeParamHold(CITY_LPF_OPEN);
  let citySpaceHold = makeParamHold(1);
  let thresholdExit = false;
  let view = 'entry';
  let epoch = 0;
  let ctx = null;
  let graph = null;
  let hideTimer = 0;
  let offTimer = 0;
  let strokeTimer = 0;
  let liveSteps = 0;
  let lastStrokeAt = 0;
  let lastStrokeParamAt = 0;
  let cityBuffer = null;
  let citySource = null;
  let cityInflight = null;
  let cityAbort = null;
  let cityFailed = false;

  function buttonState() {
    if (!wanted) return 'off';
    if (playing && canHear()) return 'on';
    return 'pending';
  }

  function canHear() {
    return Boolean(
      !destroyed &&
        ready &&
        deskEntered &&
        wanted &&
        !holdForGesture &&
        !document.hidden &&
        ctx &&
        ctx.state === 'running',
    );
  }

  function buttonCopy(state) {
    if (state === 'off') return 'Звук выключен';
    if (state === 'on') return 'Звук включён';
    if (!deskEntered) return 'Звук включён, начнётся после входа в мастерскую';
    return 'Звук выбран, нажмите кнопку, чтобы включить';
  }

  function applyButton() {
    if (destroyed) return;
    const hidden = !ready || suppressed;
    button.hidden = hidden;
    const state = buttonState();
    const copy = buttonCopy(state);
    button.dataset.state = state;
    button.dataset.view = view;
    button.setAttribute(
      'aria-pressed',
      state === 'on' ? 'true' : state === 'pending' ? 'mixed' : 'false',
    );
    button.setAttribute('aria-label', 'Звук');
    button.setAttribute('aria-description', copy);
    button.title = copy;
  }

  function applyApertureProfile(duration) {
    if (!graph || !ctx) return;
    const profile = cityProfile(apertureOpen);
    rampHeldParam(graph.cityGain.gain, cityGainHold, profile.gain, ctx, duration);
    rampHeldParam(graph.cityFilter.frequency, cityLpfHold, profile.freq, ctx, duration);
  }

  function initApertureProfile() {
    if (!graph || !ctx) return;
    const profile = cityProfile(apertureOpen);
    graph.cityGain.gain.value = profile.gain;
    graph.cityFilter.frequency.value = profile.freq;
    cityGainHold = makeParamHold(profile.gain);
    cityLpfHold = makeParamHold(profile.freq);
  }

  function writeCitySpace(value, duration) {
    if (!graph || !ctx) return;
    const next = clamp01(value);
    if (!(duration > 0)) {
      try {
        graph.citySpace.gain.cancelScheduledValues(ctx.currentTime);
        graph.citySpace.gain.setValueAtTime(next, ctx.currentTime);
      } catch {
        graph.citySpace.gain.value = next;
      }
      citySpaceHold = makeParamHold(next);
      return;
    }
    rampHeldParam(graph.citySpace.gain, citySpaceHold, next, ctx, duration);
  }

  function fadeMaster(on) {
    if (!graph || !ctx) return;
    ramp(graph.master.gain, on ? MASTER_ON : 0, ctx, on ? 0.04 : 0.03);
  }

  function hushStroke(fast) {
    if (!graph || !ctx) return;
    lastStrokeAt = 0;
    lastStrokeParamAt = 0;
    if (strokeTimer) {
      window.clearTimeout(strokeTimer);
      strokeTimer = 0;
    }
    ramp(graph.strokeGain.gain, 0, ctx, fast ? 0.028 : 0.04);
  }

  function onStrokeDecay() {
    strokeTimer = 0;
    if (destroyed || !ctx) return;
    if (lastStrokeAt && ctx.currentTime - lastStrokeAt < 0.09) {
      strokeTimer = window.setTimeout(onStrokeDecay, 90);
      return;
    }
    hushStroke(false);
  }

  function scheduleSuspend(kind) {
    const token = epoch;
    const timerKey = kind === 'off' ? 'off' : 'hide';
    if (timerKey === 'off') {
      if (offTimer) window.clearTimeout(offTimer);
      offTimer = window.setTimeout(() => {
        offTimer = 0;
        if (destroyed || token !== epoch || wanted || !ctx) return;
        if (ctx.state === 'running') ctx.suspend().catch(() => {});
      }, 160);
      return;
    }
    if (hideTimer) window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      hideTimer = 0;
      if (destroyed || token !== epoch || !ctx || !document.hidden) return;
      if (ctx.state === 'running') ctx.suspend().catch(() => {});
    }, 160);
  }

  function stopCitySource() {
    if (!citySource) return;
    try {
      citySource.stop();
    } catch {
      /* already stopped */
    }
    try {
      citySource.disconnect();
    } catch {
      /* already disconnected */
    }
    citySource = null;
  }

  function startCitySource() {
    if (!canHear() || !graph || !ctx || !cityBuffer || citySource) return;
    const src = ctx.createBufferSource();
    src.buffer = cityBuffer;
    src.loop = true;
    src.connect(graph.cityInput);
    src.start();
    citySource = src;
  }

  function requestCityBed(allowRetry) {
    if (destroyed || !ctx || !canHear()) return;
    if (cityBuffer) {
      startCitySource();
      return;
    }
    if (cityInflight) return;
    if (cityFailed && !allowRetry) return;
    cityFailed = false;
    const abort = new AbortController();
    cityAbort = abort;
    cityInflight = (async () => {
      try {
        const response = await fetch(cityAssetUrl(), {
          credentials: 'same-origin',
          signal: abort.signal,
        });
        if (!response.ok) throw new Error('city-asset');
        const raw = await response.arrayBuffer();
        if (destroyed || !ctx) return;
        const decoded = await ctx.decodeAudioData(raw.slice(0));
        if (destroyed) return;
        cityBuffer = prepareCityLoop(ctx, decoded);
        if (canHear()) startCitySource();
      } catch {
        if (!destroyed && !abort.signal.aborted) cityFailed = true;
      } finally {
        if (cityAbort === abort) cityAbort = null;
        cityInflight = null;
      }
    })();
  }

  function applyAudibility() {
    if (destroyed) return;
    const hear = canHear();
    playing = hear;
    fadeMaster(hear);
    if (!hear) {
      hushStroke(true);
    } else {
      startCitySource();
    }
    applyButton();
  }

  function playBuffer(buffer, gainValue, when, panValue) {
    if (!canHear() || !graph || !ctx) return;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffer;
    gain.gain.value = gainValue;
    src.connect(gain);
    let pan = null;
    if (typeof ctx.createStereoPanner === 'function' && Number.isFinite(panValue)) {
      pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-1, Math.min(1, panValue));
      gain.connect(pan);
      pan.connect(graph.sfx);
    } else {
      gain.connect(graph.sfx);
    }
    src.start(when ?? ctx.currentTime);
    src.onended = () => {
      try {
        src.disconnect();
        gain.disconnect();
        pan?.disconnect();
      } catch {
        /* already gone */
      }
    };
  }

  function buildGraph() {
    ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = 0;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.knee.value = 10;
    compressor.ratio.value = 3.4;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.14;

    const cityHighpass = ctx.createBiquadFilter();
    cityHighpass.type = 'highpass';
    cityHighpass.frequency.value = 52;
    cityHighpass.Q.value = 0.54;
    const ambienceFilter = ctx.createBiquadFilter();
    ambienceFilter.type = 'lowpass';
    ambienceFilter.frequency.value = CITY_LPF_OPEN;
    ambienceFilter.Q.value = CITY_LPF_Q;
    const ambienceGain = ctx.createGain();
    ambienceGain.gain.value = CITY_GAIN;
    cityHighpass.connect(ambienceFilter);
    ambienceFilter.connect(ambienceGain);
    const citySpace = ctx.createGain();
    citySpace.gain.value = 1;
    ambienceGain.connect(citySpace);
    citySpace.connect(master);

    const sfx = ctx.createGain();
    sfx.gain.value = 0.9;
    sfx.connect(master);

    const strokeSrc = ctx.createBufferSource();
    strokeSrc.buffer = makeNoiseBuffer(ctx, 1.6, 0x57a0ce, 0.62);
    strokeSrc.loop = true;
    const strokeFilter = ctx.createBiquadFilter();
    strokeFilter.type = 'bandpass';
    strokeFilter.frequency.value = 1480;
    strokeFilter.Q.value = 0.85;
    const strokeGain = ctx.createGain();
    strokeGain.gain.value = 0;
    strokeSrc.connect(strokeFilter);
    strokeFilter.connect(strokeGain);
    strokeGain.connect(sfx);

    master.connect(compressor);
    compressor.connect(ctx.destination);

    strokeSrc.start();

    graph = {
      master,
      sfx,
      cityInput: cityHighpass,
      cityFilter: ambienceFilter,
      cityGain: ambienceGain,
      citySpace,
      strokeFilter,
      strokeGain,
      steps: Array.from({ length: 6 }, (_, i) => makeStepBuffer(ctx, i)),
      papers: Array.from({ length: 4 }, (_, i) => makePaperBuffer(ctx, i)),
      click: makeClickBuffer(ctx),
      nodes: [strokeSrc, cityHighpass, ambienceFilter, ambienceGain, citySpace, sfx, master, compressor],
    };
    citySpaceHold = makeParamHold(1);
    initApertureProfile();
  }

  async function armFromGesture(retryCity = false) {
    if (destroyed || !deskEntered || !wanted || !ready || document.hidden) return;
    const token = epoch;
    let resumed = false;
    try {
      if (!ctx) buildGraph();
      if (ctx.state !== 'running') {
        await ctx.resume();
        resumed = true;
      }
    } catch {
      holdForGesture = true;
      playing = false;
      applyButton();
      return;
    }
    if (destroyed || token !== epoch || !wanted || !ready || document.hidden) {
      holdForGesture = wanted;
      playing = false;
      applyButton();
      return;
    }
    if (resumed) applyApertureProfile(0);
    holdForGesture = false;
    audioActivated = true;
    applyAudibility();
    if (canHear()) requestCityBed(retryCity);
  }

  function beginTrustedEntry(trusted) {
    if (destroyed || trusted !== true || !userActivationAllows()) return;
    thresholdExit = false;
    deskEntered = true;
    writeCitySpace(1, 0);
    if (canHear()) {
      applyButton();
      return;
    }
    if (!wanted || !ready || document.hidden) {
      applyButton();
      return;
    }
    holdForGesture = true;
    playing = false;
    applyButton();
    armFromGesture(true);
  }

  function beginThresholdExit() {
    if (destroyed || !deskEntered) return;
    thresholdExit = true;
  }

  function setThresholdExit(progress) {
    if (destroyed || !thresholdExit || !deskEntered) return;
    writeCitySpace(citySpaceFromProgress(progress), RAMP);
  }

  function arriveThreshold() {
    if (destroyed) return;
    epoch += 1;
    thresholdExit = false;
    deskEntered = false;
    holdForGesture = wanted;
    playing = false;
    writeCitySpace(0, 0);
    if (graph && ctx) {
      try {
        graph.master.gain.cancelScheduledValues(ctx.currentTime);
        graph.master.gain.setValueAtTime(0, ctx.currentTime);
      } catch {
        graph.master.gain.value = 0;
      }
      hushStroke(true);
    }
    applyButton();
  }

  function setWindowAperture(info) {
    if (destroyed) return;
    const payload = info && typeof info === 'object' ? info : {};
    const openness = Number(payload.openness);
    if (openness === 0) apertureOpen = false;
    else if (openness === 1) apertureOpen = true;
    else return;
    if (!graph || !ctx) return;
    applyApertureProfile(canHear() ? boundApertureDuration(payload.duration) : 0);
  }

  function onButtonClick(event) {
    if (destroyed || !event.isTrusted) return;
    event.stopPropagation();
    if (!deskEntered) {
      wanted = !wanted;
      writeWanted(wanted);
      epoch += 1;
      holdForGesture = wanted;
      playing = false;
      applyButton();
      return;
    }
    // Saved or background-pending: the button click is the activation gesture.
    if (wanted && holdForGesture) {
      applyButton();
      armFromGesture(true);
      return;
    }
    wanted = !wanted;
    writeWanted(wanted);
    epoch += 1;
    if (!wanted) {
      holdForGesture = false;
      playing = false;
      fadeMaster(false);
      hushStroke(true);
      applyButton();
      scheduleSuspend('off');
      return;
    }
    if (offTimer) {
      window.clearTimeout(offTimer);
      offTimer = 0;
    }
    holdForGesture = true;
    playing = false;
    applyButton();
    armFromGesture(true);
  }

  function onTrustedGesture(event) {
    if (destroyed || !event.isTrusted || !ready || document.hidden) return;
    if (event.target instanceof Node && button.contains(event.target)) return;
    if (!deskEntered || !audioActivated) return;
    if (blocksAudioWake(event)) return;
    if (!wanted || (!holdForGesture && ctx && ctx.state === 'running')) return;
    armFromGesture();
  }

  function onVisibility() {
    if (destroyed) return;
    if (document.hidden) {
      epoch += 1;
      holdForGesture = wanted;
      playing = false;
      fadeMaster(false);
      hushStroke(true);
      applyButton();
      scheduleSuspend('hide');
      return;
    }
    if (wanted) holdForGesture = true;
    applyButton();
  }

  button.addEventListener('click', onButtonClick);
  for (const type of GESTURE_EVENTS) {
    window.addEventListener(type, onTrustedGesture, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', onVisibility);
  applyButton();

  return {
    setReady(value) {
      if (destroyed) return;
      ready = Boolean(value);
      applyAudibility();
    },
    setSuppressed(value) {
      if (destroyed) return;
      suppressed = Boolean(value);
      applyButton();
    },
    setView(next) {
      if (destroyed || !VIEWS.has(next)) return;
      view = next;
      applyButton();
    },
    setWindowAperture,
    beginTrustedEntry,
    beginThresholdExit,
    setThresholdExit,
    arriveThreshold,
    step(index, direction) {
      if (!canHear() || !graph) return;
      const i = Number.isFinite(Number(index)) ? Math.abs(Math.trunc(Number(index))) : 0;
      const dir = Number(direction) < 0 ? -1 : 1;
      const variant = (i + (dir > 0 ? 0 : 3)) % graph.steps.length;
      liveSteps += 1;
      const gain = 0.085 / (1 + Math.max(0, liveSteps - 1) * 0.38);
      playBuffer(graph.steps[variant], gain, ctx.currentTime, dir * 0.12);
      window.setTimeout(() => {
        liveSteps = Math.max(0, liveSteps - 1);
      }, 220);
    },
    cue(kind) {
      if (!canHear() || !graph || !CUES.has(kind)) return;
      const now = ctx.currentTime;
      if (kind === 'interact') {
        playBuffer(graph.click, 0.045, now, 0);
        return;
      }
      if (kind === 'reset') {
        playBuffer(graph.papers[0], 0.028, now, -0.04);
        playBuffer(graph.papers[2], 0.022, now + 0.07, 0.05);
        return;
      }
      playBuffer(graph.papers[0], 0.042, now, -0.08);
      playBuffer(graph.papers[1], 0.036, now + 0.038, 0.02);
      playBuffer(graph.papers[2], 0.03, now + 0.086, 0.09);
      playBuffer(graph.papers[3], 0.024, now + 0.142, -0.03);
    },
    stroke(payload) {
      if (!canHear() || !graph || !ctx) return;
      if (!payload || typeof payload !== 'object') return;
      const phase = payload.phase;
      if (!STROKE_PHASES.has(phase)) return;
      const speed = clamp01(payload.speed);
      if (speed <= 0) {
        hushStroke(false);
        return;
      }
      const now = ctx.currentTime;
      lastStrokeAt = now;
      if (!strokeTimer) strokeTimer = window.setTimeout(onStrokeDecay, 90);
      if (lastStrokeParamAt && now - lastStrokeParamAt < STROKE_PARAM_DT) return;
      lastStrokeParamAt = now;
      const outline = phase === 'outline';
      graph.strokeFilter.frequency.setTargetAtTime(outline ? 1680 + speed * 420 : 980 + speed * 260, now, 0.03);
      graph.strokeFilter.Q.setTargetAtTime(outline ? 0.92 : 0.7, now, 0.03);
      const level = (outline ? 0.028 : 0.022) * (0.35 + speed * 0.65);
      ramp(graph.strokeGain.gain, level, ctx, 0.025);
    },
    stopStroke() {
      if (destroyed) return;
      hushStroke(true);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      epoch += 1;
      wanted = false;
      playing = false;
      button.removeEventListener('click', onButtonClick);
      for (const type of GESTURE_EVENTS) {
        window.removeEventListener(type, onTrustedGesture, { capture: true });
      }
      document.removeEventListener('visibilitychange', onVisibility);
      if (hideTimer) window.clearTimeout(hideTimer);
      if (offTimer) window.clearTimeout(offTimer);
      if (strokeTimer) window.clearTimeout(strokeTimer);
      hideTimer = 0;
      offTimer = 0;
      strokeTimer = 0;
      if (cityAbort) cityAbort.abort();
      cityAbort = null;
      cityInflight = null;
      stopCitySource();
      cityBuffer = null;
      if (graph && ctx) {
        try {
          fadeMaster(false);
          hushStroke(true);
          for (const node of graph.nodes) {
            try {
              node.stop?.();
            } catch {
              /* already stopped */
            }
            try {
              node.disconnect();
            } catch {
              /* already disconnected */
            }
          }
        } catch {
          /* context already closed */
        }
      }
      if (ctx) {
        const closing = ctx;
        ctx = null;
        graph = null;
        closing.close().catch(() => {});
      }
      button.remove();
    },
  };
}
