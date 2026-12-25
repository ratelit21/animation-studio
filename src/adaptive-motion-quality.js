// Session-only portal quality. Inputs are successful consecutive portal renders
// and visible, non-rendering idle callbacks, never a renderer/device identity.
const STEP = .8, MAX_STEPS = 4, WINDOW = 12;
const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * p)];
};

export function createAdaptiveMotionQuality() {
  let level, cleanRoutes, requiredClean, cpuLimited, idle, idlePrevious;
  let active, target, calibrated, previous, grace, samples, comparison;
  let routeSamples, routeOnTime, changes, lastChange, routeTime, severeRun, severeTime, ineffectiveSteps;
  let trial, trialLevel, complete;
  let rawPrevious, severeReduction;

  function reset() {
    level = cleanRoutes = 0;
    requiredClean = 2;
    cpuLimited = false;
    idle = [];
    idlePrevious = previous = null;
    active = complete = false;
    target = 1000 / 60;
    calibrated = false;
    samples = [];
    trial = false;
    rawPrevious = null;
    severeRun = severeTime = 0;
    severeReduction = false;
  }
  reset();

  function interruptSamples(resetSevere = true) {
    previous = idlePrevious = null;
    samples = [];
    if (resetSevere) {
      rawPrevious = null;
      severeRun = severeTime = 0;
      severeReduction = false;
    }
    grace = 2;
  }

  function begin() {
    calibrated = idle.length >= 24;
    target = calibrated ? Math.max(1000 / 60, Math.min(1000 / 30, percentile(idle, .2))) : 1000 / 60;
    trialLevel = level;
    trial = level > 0 && cleanRoutes >= requiredClean;
    if (trial) { level--; cleanRoutes = 0; cpuLimited = false; }
    active = true;
    complete = false;
    routeSamples = routeOnTime = changes = routeTime = severeRun = severeTime = ineffectiveSteps = 0;
    lastChange = -Infinity;
    comparison = null;
    interruptSamples();
  }

  function end() {
    if (!active) return;
    const clean = routeSamples >= 24 && routeOnTime / routeSamples >= .95 && changes === 0 && !complete;
    if (trial && !clean) rollbackTrial();
    else if (clean) {
      cleanRoutes++;
      cpuLimited = false;
    } else cleanRoutes = 0;
    active = false;
    interruptSamples();
  }

  function rollbackTrial() {
    level = trialLevel;
    trial = false;
    cleanRoutes = 0;
    requiredClean = Math.min(8, requiredClean * 2);
  }

  function rendered(time) {
    idlePrevious = null;
    if (!active) return;
    // Successful submitted frames only: cold activation is not a sample.
    // Own backing changes interrupt quality calibration, not this raw history.
    const rawDt = rawPrevious === null ? 0 : time - rawPrevious;
    rawPrevious = time;
    severeRun = rawDt >= 180 ? severeRun + 1 : 0;
    severeTime = rawDt >= 180 ? severeTime + rawDt : 0;
    if ((level > 0 || changes > 0) && severeRun >= 3 && severeTime >= 7000) complete = true;
    if (!severeReduction && severeRun >= 2 && severeTime >= 1000) {
      severeReduction = true;
      if (!cpuLimited && level < MAX_STEPS) {
        if (trial) rollbackTrial();
        else level++;
        changes++;
        cleanRoutes = 0;
        lastChange = routeTime;
        interruptSamples(false);
      }
    }
    const dt = previous === null ? 0 : time - previous;
    previous = time;
    if (!(dt > 0)) return;
    routeTime += dt;
    if (grace > 0) { grace--; return; }
    routeSamples++;
    if (dt <= target * 1.15) routeOnTime++;
    samples.push(dt);
    if (samples.length < WINDOW) return;
    const median = percentile(samples, .5);
    const misses = samples.filter(value => value > target * 1.4).length / samples.length;
    const mixed = samples.filter(value => value <= target * 1.15).length / samples.length >= .2;
    const sustained = misses >= 1 / 3 && percentile(samples, .75) > target * 1.45
      && (calibrated || median >= 50 || mixed);
    // Without idle evidence, stable ~30Hz is ambiguous (e.g. WebKit's
    // scheduler). Wait for a calibrated route rather than blur that profile.
    if (comparison !== null) {
      if (sustained) {
        ineffectiveSteps = median >= comparison * .9 ? ineffectiveSteps + 1 : 0;
        if (ineffectiveSteps >= 2) cpuLimited = true;
      } else ineffectiveSteps = 0;
      comparison = null;
    }
    if (sustained && !(severeRun >= 2 && severeReduction) && !cpuLimited && changes < MAX_STEPS && routeTime - lastChange >= 600) {
      if (trial) rollbackTrial();
      else if (level < MAX_STEPS) level++;
      else { samples = []; return; }
      changes++;
      cleanRoutes = 0;
      comparison = median;
      lastChange = routeTime;
      interruptSamples(false);
    } else samples = [];
  }

  return {
    reset, begin, end, rendered,
    resized(adaptive = false) { interruptSamples(!adaptive); },
    get scale() { return STEP ** level; },
    get shouldComplete() { return active && complete; },
    idle(time, eligible) {
      if (!eligible || active) { idlePrevious = null; return; }
      if (idlePrevious !== null) {
        const dt = time - idlePrevious;
        if (dt >= 4 && dt <= 50) {
          idle.push(dt);
          if (idle.length > 64) idle.shift();
        }
      }
      idlePrevious = time;
    },
  };
}
