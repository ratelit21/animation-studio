import { createCinematicAudio } from './cinematic-audio.js';

// Sound observes committed actions. It must never own input or delay a frame.
const WALK_MARKS = [0.17, 0.37, 0.58, 0.79];

export function createAtelierAudioBridge() {
  let engine;
  try { engine = createCinematicAudio(); }
  catch (error) { console.warn('Atelier: sound unavailable', error); }
  let walk = null;
  let exiting = false;
  let cueUntil = 0;
  let documentKind = null;
  let documentObserver;

  function send(method, ...values) {
    try { engine?.[method]?.(...values); }
    catch (error) { console.warn('Atelier: sound paused', error); engine = null; }
  }

  function observeDocuments() {
    const ui = document.querySelector('.school-ui');
    if (!ui || !engine || documentObserver) return;
    documentObserver = new MutationObserver(() => {
      const next = ui.dataset.doc || null;
      if (next === documentKind) return;
      documentKind = next;
      send('setSuppressed', Boolean(next));
      if (next) {
        send('stopStroke');
        send('cue', 'paper');
      }
    });
    documentObserver.observe(ui, { attributes: true, attributeFilter: ['data-doc'] });
  }

  function signal(event, info = {}) {
    if (!engine) return;
    switch (event) {
      case 'ready':
        observeDocuments();
        send('setReady', true);
        break;
      case 'arrive':
        walk = null;
        if (info.view === 'entry') send('arriveThreshold');
        exiting = false;
        send('setView', info.view);
        break;
      case 'route':
        walk = info.portal ? { marker: 0, direction: info.to === 'entry' ? -1 : 1 } : null;
        exiting = info.to === 'entry' && info.portal === true;
        if (exiting) send('beginThresholdExit');
        send('stopStroke');
        send('cue', 'interact');
        if (info.to === 'desk' && info.portal) send('beginTrustedEntry', info.trustedEntry === true);
        break;
      case 'window-aperture':
        send('setWindowAperture', {
          openness: info.openness,
          duration: info.duration,
        });
        break;
      case 'route-progress': {
        if (exiting) send('setThresholdExit', info.progress);
        if (!walk || info.reduced || info.elapsed > .30) break;
        const soundStep = walk.marker;
        while (walk.marker < WALK_MARKS.length && info.progress >= WALK_MARKS[walk.marker]) walk.marker++;
        if (soundStep !== walk.marker) send('step', walk.marker - 1, walk.direction);
        break;
      }
      case 'stroke':
        if (info.phase !== 'ready' && info.speed > 0 && performance.now() >= cueUntil) {
          send('stroke', { phase: info.phase, speed: info.speed });
        }
        if (info.changedPhase) {
          cueUntil = performance.now() + 360;
          send('stopStroke');
        }
        break;
      case 'stop-stroke':
        send('stopStroke');
        break;
      case 'reset-drawing':
        cueUntil = 0;
        send('stopStroke');
        send('cue', 'reset');
        break;
    }
  }

  return { signal };
}
