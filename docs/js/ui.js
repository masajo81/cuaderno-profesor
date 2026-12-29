// Utilidades de interfaz: escapar texto, fechas, avisos, ventanas modales, dictado y archivos.
import * as M from './model.js';
import { revision } from './estado.js';

export const $ = (s, el = document) => el.querySelector(s);
export const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const br = s => h(s).replace(/\n/g, '<br>');
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export const fechaLarga = d => cap(d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
export const fechaCorta = s => M.deIso(s).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
export const horaMin = d => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
export const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
// ======================================================================
// Utilidades de interfaz
// ======================================================================
export function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), ms);
}

// Abre un formulario modal. Devuelve los campos (objeto) o null si se cancela.
export function modal(html, { onOpen, libre = false } = {}) {
  const dlg = $('#modal'), form = $('#modal-form');
  form.innerHTML = html; etiquetarIconos(form);
  dlg.returnValue = '';
  return new Promise(res => {
    dlg.onclose = () => {
      const v = dlg.returnValue;
      if (!v || v === 'cancel') return res(null);
      const datos = Object.fromEntries(new FormData(form));
      form.querySelectorAll('input[type=checkbox]').forEach(c => { datos[c.name] = c.checked; });
      datos._accion = v;
      res(datos);
    };
    dlg.showModal();
    activarDictado(form);
    onOpen?.(form);
    if (revision && !libre) {   // en modo revisión los formularios se ven pero no se guardan
      form.querySelectorAll('input, select, textarea, button[type=button]').forEach(x => { x.disabled = true; });
      form.querySelectorAll('button[value]').forEach(b => { if (b.value === 'cancel') b.textContent = 'Cerrar'; else if (b.textContent.trim() !== 'Entendido') b.remove(); });
      if (!form.querySelector('button[value]')) form.insertAdjacentHTML('beforeend', '<div class="acciones"><button class="btn" value="cancel">Cerrar</button></div>');
      form.insertAdjacentHTML('afterbegin', '<p class="aviso info">👁 Modo revisión: solo lectura.</p>');
    }
  });
}
export const botonesModal = (ok = 'Guardar', extra = '') =>
  `<div class="acciones">${extra}<button class="btn sec" value="cancel" formnovalidate>Cancelar</button><button class="btn" value="ok">${ok}</button></div>`;
export const dictarBtn = campo => SR ? `<button type="button" class="dictar" data-dictar="${campo}">🎤 Dictar</button>` : '';

export function activarDictado(root) {
  root.querySelectorAll('[data-dictar]').forEach(b => b.onclick = () => {
    const ta = root.querySelector(`[name="${b.dataset.dictar}"]`);
    if (b.rec) { b.rec.stop(); return; }
    const rec = new SR(); rec.lang = 'es-ES'; rec.interimResults = false; rec.continuous = false;
    b.rec = rec; b.classList.add('on'); b.textContent = '⏺ Escuchando…';
    rec.onresult = e => { const t = [...e.results].map(r => r[0].transcript).join(' '); ta.value = (ta.value ? ta.value.trimEnd() + ' ' : '') + t; };
    rec.onend = () => { b.rec = null; b.classList.remove('on'); b.textContent = '🎤 Dictar'; };
    rec.onerror = () => toast('No se pudo usar el micrófono.');
    rec.start();
  });
}

export function elegirArchivo(accept = '', multiple = false) {
  return new Promise(res => {
    const inp = $('#file-in'); inp.value = ''; inp.accept = accept; inp.multiple = multiple;
    inp.onchange = () => res(multiple ? [...inp.files] : (inp.files[0] || null));
    inp.click();
  });
}

export async function pedirPass(nombre) {
  const r = await modal(`<h2>Otra contraseña</h2>
    <p class="muted small">El archivo <b>${h(nombre)}</b> se guardó con una contraseña distinta (quizá la cambiaste en otro dispositivo). Escríbela para incorporar sus datos.</p>
    <label class="campo">Contraseña de ese archivo</label><input type="password" name="p" required autocomplete="current-password">
    ${botonesModal('Abrir')}`);
  return r?.p || null;
}
// Accesibilidad: un botón o enlace que solo muestra un icono o una letra se lee con su «title»
export const SOLO_ICONO = /^[^\p{L}]*\p{L}?[^\p{L}]*$/u;   // como mucho una letra: «F», «⚠️», «◀», «✏️»
export function etiquetarIconos(raiz) {
  for (const b of raiz.querySelectorAll('button[title]:not([aria-label]), a[title]:not([aria-label])'))
    if (SOLO_ICONO.test(b.textContent.trim())) b.setAttribute('aria-label', b.title);
}
