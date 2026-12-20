import './scene.css';
import { mountSchoolUI } from './school-ui.js';
import { createAtelier } from './scene.js';

const status = document.querySelector('#scene-status');
try {
  const scene = await createAtelier(document.querySelector('#atelier'));
  const ui = mountSchoolUI({
    enter: () => scene.enter(),
    lookDown: () => scene.lookDown(),
    lookUp: () => scene.lookUp(),
    openProgram: () => scene.openDocument('program'),
    openContacts: () => scene.openDocument('contacts'),
    reset: () => scene.reset(),
    resetDrawing: () => scene.resetDrawing(),
  });
  scene.connectUI(ui);
  document.querySelector('#loading').hidden = true;
  status.textContent = 'Мастерская открыта. Войдите к рабочему столу.';
} catch (error) {
  console.error(error);
  document.querySelector('#loading').hidden = true;
  const message = document.createElement('p');
  message.className = 'scene-error';
  message.textContent = 'Не удалось открыть 3D-мастерскую. Проверьте, включено ли аппаратное ускорение и доступен ли WebGL 2, затем перезагрузите страницу.';
  document.querySelector('#atelier').append(message);
}
