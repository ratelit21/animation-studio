// No GPU is required to read the school's documents. The v3 UI still owns their content.
export function createFallback(root){
  const message=document.createElement('section');message.setAttribute('role','status');
  message.style.cssText='position:absolute;inset:20% 8%;max-width:42rem;color:#e3e7e5;font:18px/1.6 system-ui,sans-serif;';
  const title=document.createElement('h1');title.textContent='Мастерская анимации';
  const text=document.createElement('p');text.textContent='3D-сцена недоступна на этом устройстве. Программа и контакты открываются кнопками в навигации.';
  message.append(title,text);root.append(message);
  let ui;
  return {connectUI(value){ui=value;ui.setView('desk');},enter(){},lookDown(){},lookUp(){},openDocument(kind){ui?.showDocument(kind);},reset(){ui?.showDocument(null);},resetDrawing(){}};
}
