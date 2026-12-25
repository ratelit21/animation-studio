import './scene.css';
import './opening.css';
import { mountSchoolUI } from './school-ui.js';
import { createAtelier } from './scene.js';
import { bindOpening } from './opening.js';
import { createAtelierAudioBridge } from './atelier-audio-bridge.js';

const opening = bindOpening();
const status = document.querySelector('#scene-status');
try {
  const audio = createAtelierAudioBridge();
  const scene = await createAtelier(document.querySelector('#atelier'), {
    onExperience: audio.signal,
    onLoad(event) {
      opening.onLoad(event);
      if (event.phase === 'first-frame') audio.signal('ready');
    },
  });
  const ui = mountSchoolUI({
    enter: (trustedEntry) => scene.enter(trustedEntry),
    lookDown: () => scene.lookDown(),
    lookUp: () => scene.lookUp(),
    openProgram: () => scene.openDocument('program'),
    openContacts: () => scene.openDocument('contacts'),
    reset: () => scene.reset(),
    setDrawingTool: (value) => scene.setDrawingTool(value),
    setDrawingColor: (value) => scene.setDrawingColor(value),
    setDrawingSize: (value) => scene.setDrawingSize(value),
    undoDrawing: () => scene.undoDrawing(),
    redoDrawing: () => scene.redoDrawing(),
    clearDrawing: () => scene.clearDrawing(),
    exportDrawing: () => scene.exportDrawing(),
    getDrawingState: () => scene.getDrawingState(),
  });
  scene.connectUI(ui);
  if (!document.querySelector('#atelier canvas')) {
    opening.onLoad({ phase: 'fallback' });
    status.textContent = '3D-сцена недоступна. Программа и контакты открываются кнопками в навигации.';
  }
} catch (error) {
  console.error(error);
  opening.onLoad({
    phase: 'error',
    message: 'Не удалось открыть мастерскую. Проверьте соединение, аппаратное ускорение и WebGL 2, затем перезагрузите страницу.',
  });
}
