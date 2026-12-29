// Guardado: copia local cifrada (IndexedDB) + OneDrive.
// PC (Edge/Chrome): escribe directamente en la carpeta sincronizada de OneDrive.
// Móvil: "Traer de OneDrive" (abrir archivo) y "Enviar a OneDrive" (compartir).
import { encrypt, decrypt, recDe, tieneRecuperacion, fijarRecuperacion } from './crypto.js';
import { kvGet, kvSet, kvDel } from './db.js';
import { S, COLS, fusionar, huella } from './model.js';

export const ARCHIVO = 'cuaderno.txt';       // .txt: Chrome Android solo comparte tipos conocidos. El contenido va cifrado.
const NOMBRE_CARPETA = 'Cuaderno del profesor MS';
const MAX_COPIAS = 40;
const CADA_COPIA_MS = 30 * 60 * 1000;

// En móviles se usa siempre el modo "abrir/enviar archivo" (probado en la Fase 0), aunque el navegador sepa elegir carpetas:
// OneDrive en Android no da acceso fiable a carpetas.
const esMovil = navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
export const esPC = 'showDirectoryPicker' in window && !esMovil;
export const estado = { carpeta: null, permiso: 'sin-carpeta', ultimoGuardado: null, ultimaCopia: null, pendienteEnviar: false, error: null };

let timer = null, guardando = null, copiaSesion = false;
let huellaSync = null;   // huella de los datos la última vez que el móvil y OneDrive quedaron iguales
async function fijarSync(hf = huella()) { huellaSync = hf; await kvSet('huellaSync', hf); estado.pendienteEnviar = huella() !== huellaSync; emitir(); }
const subs = new Set();
export const onEstado = fn => subs.add(fn);
const emitir = () => subs.forEach(fn => fn(estado));

// ---------- local ----------
export const hayDatosLocales = async () => !!(await kvGet('datos'));
export async function leerLocal(pass) { const t = await kvGet('datos'); return t ? decrypt(t, pass) : null; }
// Clave de recuperación guardada con los datos de este dispositivo (se lee sin contraseña)
export async function recLocal() { return recDe(await kvGet('datos')); }
// Si este dispositivo no tiene clave de recuperación, adopta la del archivo (solo si se abrió con la misma contraseña)
const adoptarRec = (txt, mismaPass) => { if (mismaPass && !tieneRecuperacion()) fijarRecuperacion(recDe(txt)); };
async function guardarLocal() {
  await kvSet('datos', await encrypt(S));
  // pequeñas copias locales rotativas (por si acaso)
  const hist = (await kvGet('historial')) || [];
  const ahora = Date.now();
  if (!hist.length || ahora - hist[hist.length - 1].t > CADA_COPIA_MS) {
    hist.push({ t: ahora, datos: await kvGet('datos') });
    while (hist.length > 5) hist.shift();
    await kvSet('historial', hist);
  }
}
export async function borrarLocal() { for (const k of ['datos', 'historial', 'carpeta', 'pendiente', 'huellaSync']) await kvDel(k); }

// ---------- carpeta OneDrive (PC) ----------
export async function initCarpeta() {
  huellaSync = (await kvGet('huellaSync')) || null;
  if (!esPC) { emitir(); return; }
  const h = await kvGet('carpeta');
  if (!h) { estado.permiso = 'sin-carpeta'; emitir(); return; }
  estado.carpeta = h;
  estado.permiso = await h.queryPermission({ mode: 'readwrite' });
  emitir();
}
export async function elegirCarpeta() {
  const h = await showDirectoryPicker({ id: 'cuaderno', mode: 'readwrite', startIn: 'documents' });
  if (h.name !== NOMBRE_CARPETA && !confirm(`Has elegido «${h.name}». La carpeta recomendada es «${NOMBRE_CARPETA}». ¿Usarla de todas formas?`)) return false;
  await usarCarpeta(h);
  return true;
}
export async function usarCarpeta(h) {   // también se usa en pruebas
  estado.carpeta = h; estado.permiso = 'granted';
  await kvSet('carpeta', h); emitir();
}
export async function reconectar() {
  if (!estado.carpeta) return false;
  estado.permiso = await estado.carpeta.requestPermission({ mode: 'readwrite' });
  emitir();
  return estado.permiso === 'granted';
}
const listo = () => estado.carpeta && estado.permiso === 'granted';
const sub = (n, create = true) => estado.carpeta.getDirectoryHandle(n, { create });
async function escribir(dir, nombre, texto) { const f = await dir.getFileHandle(nombre, { create: true }); const w = await f.createWritable(); await w.write(texto); await w.close(); }
async function leerTexto(dir, nombre) { return (await (await dir.getFileHandle(nombre)).getFile()).text(); }

// Lee datos/cuaderno*.txt (incluye duplicados tipo "cuaderno (1).txt" que crea OneDrive al subir desde el móvil),
// fusiona todo y elimina los duplicados ya incorporados. Devuelve nº de registros nuevos.
// Si un archivo tiene otra contraseña, llama a pedirPass(nombre) para intentarlo.
export async function traerDeCarpeta(pedirPass) {
  if (!listo()) return 0;
  const datos = await sub('datos');
  const nombres = [];
  for await (const [n, h] of datos.entries()) if (h.kind === 'file' && /^cuaderno.*\.txt$/i.test(n)) nombres.push(n);
  let total = 0;
  for (const n of nombres) {
    let obj, misma = true;
    const txt = await leerTexto(datos, n);
    try { obj = await decrypt(txt); }
    catch (e) {
      if (e.message !== 'contraseña' || !pedirPass) throw new Error(`${n}: ${e.message === 'contraseña' ? 'otra contraseña' : e.message}`);
      const p = await pedirPass(n); if (!p) continue;
      obj = await decrypt(txt, p); misma = false;
    }
    adoptarRec(txt, misma);
    total += fusionar(obj);
    if (n.toLowerCase() !== ARCHIVO) await datos.removeEntry(n);
  }
  ultMod = await modArchivo(datos);
  return total;
}

// ---------- Protección contra sobrescribir ----------
// Fecha (lastModified) de datos/cuaderno.txt la última vez que este PC lo leyó o lo escribió.
// Si antes de guardar el archivo es distinto (lo subió el móvil mientras el PC estaba abierto) o hay
// duplicados de OneDrive, se fusionan primero: así el PC nunca pisa cambios que no ha leído.
let ultMod = null;
async function modArchivo(dir) { try { return (await (await dir.getFileHandle(ARCHIVO)).getFile()).lastModified; } catch { return null; } }
async function hayCambiosFuera(dir) {
  for await (const [n, h] of dir.entries()) if (h.kind === 'file' && /^cuaderno.*\.txt$/i.test(n) && n.toLowerCase() !== ARCHIVO) return true;
  const m = await modArchivo(dir);
  return m != null && m !== ultMod;   // sin lectura previa (ultMod null) también se fusiona antes: no hace daño
}
export const fusionesFuera = { n: 0 };   // cambios incorporados así (la app lo avisa)

export async function leerConfig(prefijo) {
  if (!listo()) return null;
  try {
    const cfg = await sub('config', false);
    const re = new RegExp(`^${prefijo}_.*\\.json$`, 'i');
    for await (const [n, h] of cfg.entries()) if (h.kind === 'file' && re.test(n)) return JSON.parse(await leerTexto(cfg, n));
  } catch { /* no hay carpeta config */ }
  return null;
}
export const leerConfigHorario = () => leerConfig('horario');

async function copiaSeguridad(texto) {
  const copias = await sub('copias');
  const d = new Date(), p = x => String(x).padStart(2, '0');
  await escribir(copias, `cuaderno_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.txt`, texto);
  const lista = [];
  for await (const [n, h] of copias.entries()) if (h.kind === 'file' && /^cuaderno_.*\.txt$/.test(n)) lista.push(n);
  lista.sort();
  for (const n of lista.slice(0, Math.max(0, lista.length - MAX_COPIAS))) await copias.removeEntry(n);
  estado.ultimaCopia = new Date();
}
export async function listarCopias() {
  if (!listo()) return [];
  const copias = await sub('copias'), lista = [];
  for await (const [n, h] of copias.entries()) if (h.kind === 'file' && /^cuaderno_.*\.txt$/.test(n)) lista.push(n);
  return lista.sort().reverse();
}
export async function leerCopia(nombre) { return decrypt(await leerTexto(await sub('copias'), nombre)); }

// ---------- guardar todo ----------
export async function guardarAhora({ forzarCopia = false } = {}) {
  clearTimeout(timer); timer = null;
  if (guardando) await guardando;
  guardando = (async () => {
    try {
      await guardarLocal();
      if (listo()) {
        const dir = await sub('datos');
        if (await hayCambiosFuera(dir)) {
          // sin pedir contraseña: si el archivo nuevo tiene otra, no se pisa (lanza error y se avisa)
          const n = await traerDeCarpeta(null);
          if (n) { fusionesFuera.n += n; await guardarLocal(); }
        }
        const texto = await encrypt(S);
        await escribir(dir, ARCHIVO, texto);
        ultMod = await modArchivo(dir);
        if (forzarCopia || !copiaSesion || Date.now() - (estado.ultimaCopia?.getTime() || 0) > CADA_COPIA_MS) { await copiaSeguridad(texto); copiaSesion = true; }
      } else if (!esPC) {
        estado.pendienteEnviar = huella() !== huellaSync;
      }
      estado.ultimoGuardado = new Date(); estado.error = null;
    } catch (e) { estado.error = e.message; if (e.name === 'NotAllowedError') estado.permiso = 'prompt'; }
    emitir();
  })();
  await guardando; guardando = null;
}
export function programarGuardado() { clearTimeout(timer); timer = setTimeout(guardarAhora, 1500); }
export const hayPendiente = () => !!timer;

// ---------- móvil ----------
// ¿Hay en este dispositivo algún registro que no esté (o esté más antiguo) en el archivo?
function tieneNovedades(obj) {
  for (const c of COLS) for (const r of Object.values(S.col[c])) {
    const o = obj.col?.[c]?.[r.id];
    if (!o || o.mod < r.mod) return true;
  }
  return false;
}
export async function importarArchivo(file, pedirPass) {
  const txt = await file.text();
  let obj, misma = true;
  try { obj = await decrypt(txt); }
  catch (e) {
    if (e.message !== 'contraseña') throw e;
    const p = await pedirPass(file.name); if (!p) return null;
    obj = await decrypt(txt, p); misma = false;
  }
  adoptarRec(txt, misma);
  const antes = huella();
  const n = fusionar(obj);
  // Si el móvil no tiene nada que el archivo no tenga ya, no hay nada pendiente de enviar.
  if (!tieneNovedades(obj)) await fijarSync(); else { estado.pendienteEnviar = true; emitir(); }
  return { n, cambiado: antes !== huella() };
}
export async function exportarArchivo() {
  await guardarAhora();
  const file = new File([await encrypt(S)], ARCHIVO, { type: 'text/plain' });
  const descargar = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = ARCHIVO; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  try {
    if (!(navigator.canShare && navigator.canShare({ files: [file] }))) throw Object.assign(new Error('Compartir no disponible'), { name: 'NotAllowedError' });
    await navigator.share({ files: [file], title: ARCHIVO });
  } catch (e) {
    if (e.name === 'AbortError') return 'cancelado';
    descargar(); return 'descargado';
  }
  await fijarSync();
  return 'compartido';
}
export async function marcarEnviado() { await fijarSync(); }

// Copia completa descargable (cualquier dispositivo)
export async function descargarCopia() {
  const d = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([await encrypt(S)], { type: 'text/plain' }));
  a.download = `cuaderno_copia_${d}.txt`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// En el móvil, compartir y descargar solo funcionan justo después de un toque: primero se prepara
// el archivo cifrado y luego el profesor pulsa «Compartir» o «Descargar» (ver entregarArchivo en app.js).
export async function prepararEnvio() { await guardarAhora(); return new File([await encrypt(S)], ARCHIVO, { type: 'text/plain' }); }
export async function prepararCopia() {
  const d = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  return new File([await encrypt(S)], `cuaderno_copia_${d}.txt`, { type: 'text/plain' });
}
export const puedeCompartir = f => { try { return !!(navigator.canShare && navigator.canShare({ files: [f] })); } catch { return false; } };
