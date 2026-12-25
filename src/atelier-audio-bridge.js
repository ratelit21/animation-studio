import { createCinematicAudio } from './cinematic-audio.js';

// Sound observes committed actions. It must never own input or delay a frame.

export function createAtelierAudioBridge() {
  let engine;
  try { engine = createCinematicAudio(); }
  catch (error) { console.warn('Atelier: sound unavailable', error); }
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
        if (info.view === 'entry') send('arriveThreshold');
        exiting = false;
        send('setView', info.view);
        break;
      case 'route':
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
      case 'route-progress':
        if (exiting) send('setThresholdExit', info.progress);
        break;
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
