// Pruebas automáticas básicas (pruebas.html). Solo datos inventados y en memoria:
// no usan IndexedDB ni OneDrive, así que no tocan el cuaderno real.
import * as C from './crypto.js';
import * as M from './model.js';
import * as EV from './evaluacion.js';
import * as CAL from './calendario.js';
import * as CP from './calpdf.js';

const res = [];
async function prueba(nombre, fn) {
  try { await fn(); res.push([true, nombre]); } catch (e) { res.push([false, nombre, e.message || String(e)]); }
}
const igual = (a, b, msg = '') => { const A = JSON.stringify(a), B = JSON.stringify(b); if (A !== B) throw new Error(`${msg} esperaba ${B} y salió ${A}`); };
const cierto = (v, msg) => { if (!v) throw new Error(msg || 'falso'); };
const lanza = async (fn, txt) => { try { await fn(); } catch (e) { if (txt && !String(e.message).includes(txt)) throw new Error(`error «${e.message}», esperaba «${txt}»`); return; } throw new Error('no dio error'); };

// ---------- Cifrado ----------
await prueba('Cifrar y descifrar con la contraseña', async () => {
  C.setPassword('prueba-1234'); const t = await C.encrypt({ a: 1, ñ: 'ü' }); igual(await C.decrypt(t), { a: 1, ñ: 'ü' });
});
await prueba('Contraseña incorrecta → error «contraseña»', async () => {
  C.setPassword('prueba-1234'); const t = await C.encrypt({ a: 1 }); await lanza(() => C.decrypt(t, 'otra-cosa'), 'contraseña');
});
await prueba('Clave de recuperación: recupera la contraseña', async () => {
  C.setPassword('mi-clave-larga'); const cod = await C.crearRecuperacion();
  cierto(/^[A-Z2-9]{5}(-[A-Z2-9]{5}){4}$/.test(cod), 'formato del código ' + cod);
  const t = await C.encrypt({ x: 1 }), rec = C.recDe(t); cierto(rec?.ct, 'el archivo lleva «rec»');
  igual(await C.recuperarPass(rec, cod.toLowerCase().replace(/-/g, ' ')), 'mi-clave-larga');
  await lanza(() => C.recuperarPass(rec, 'AAAAA-AAAAA-AAAAA-AAAAA-AAAAA'), 'codigo');
});
await prueba('Cambiar la contraseña anula la clave de recuperación', async () => {
  C.setPassword('uno-uno-uno'); await C.crearRecuperacion(); cierto(C.tieneRecuperacion());
  C.setPassword('dos-dos-dos'); cierto(!C.tieneRecuperacion(), 'debería quedar sin clave');
  cierto(!C.recDe(await C.encrypt({})), 'el archivo nuevo no debe llevar la clave vieja');
});

// ---------- Sincronización (fusión registro a registro) ----------
await prueba('Fusionar: gana el registro más reciente y se suman los nuevos', () => {
  M.reset();
  M.put('alumnos', { id: 'a1', nombre: 'Ana (PC)' }); M.put('alumnos', { id: 'a2', nombre: 'Luis' });
  const otro = JSON.parse(JSON.stringify(M.S));
  otro.col.alumnos.a1 = { ...otro.col.alumnos.a1, nombre: 'Ana (móvil)', mod: otro.col.alumnos.a1.mod + 10 };
  otro.col.alumnos.a3 = { id: 'a3', nombre: 'Eva', mod: Date.now() };
  otro.col.alumnos.a2 = { ...otro.col.alumnos.a2, nombre: 'Luis antiguo', mod: otro.col.alumnos.a2.mod - 10 };
  igual(M.fusionar(otro), 2, 'cambios:');
  igual(M.get('alumnos', 'a1').nombre, 'Ana (móvil)'); igual(M.get('alumnos', 'a2').nombre, 'Luis'); igual(M.get('alumnos', 'a3').nombre, 'Eva');
});
await prueba('Fusionar: los borrados también viajan', () => {
  M.reset(); M.put('alumnos', { id: 'b1', nombre: 'Borrar' });
  const otro = JSON.parse(JSON.stringify(M.S)); otro.col.alumnos.b1 = { ...otro.col.alumnos.b1, del: true, mod: otro.col.alumnos.b1.mod + 5 };
  M.fusionar(otro); igual(M.get('alumnos', 'b1'), null);
});
await prueba('Fusionar dos veces lo mismo no cambia nada', () => {
  M.reset(); M.put('notas', { id: 'n1', v: 7 }); const otro = JSON.parse(JSON.stringify(M.S)); igual(M.fusionar(otro), 0);
});

// ---------- Calificación ----------
await prueba('Escala por defecto: aprueba desde 4,6', () => {
  EV.fijarEscala(null);
  igual([EV.aprueba(4.59), EV.aprueba(4.6), EV.CALIF(4.6), EV.CALIF(5.6), EV.CALIF(6.6), EV.CALIF(8.6), EV.CALIF(3)], [false, true, 'SU', 'BI', 'NT', 'SB', 'IN']);
});
await prueba('Escala cambiada: aprueba desde 5', () => {
  EV.fijarEscala({ SU: 5, BI: 6, NT: 7, SB: 9 }); igual([EV.aprueba(4.9), EV.CALIF(5), EV.CALIF(8.9)], [false, 'SU', 'NT']); EV.fijarEscala(null);
});
await prueba('Suspenso por decisión del profesor: nota entera ≤ 4', () => { igual([EV.notaSuspensa(4.8), EV.notaSuspensa(4.6)], [4, 4]); });

// ---------- Calendario ----------
await prueba('2026-27: calendario oficial; otros cursos, provisional', () => {
  igual(CAL.calendarioDe({ id: '2026-27' }).inicio, '2026-09-15');
  const k = CAL.calendarioDe({ id: '2027-28' }); cierto(k.provisional, 'provisional'); igual(k.inicio, '2027-09-15');
});
await prueba('El calendario guardado en el curso manda', () => {
  const cal = { ...CAL.CAL_2026, inicio: '2026-09-16', fuente: 'prueba' };
  CAL.fijarCalendario({ id: '2026-27', calendario: cal }); igual(CAL.INICIO_LECTIVO, '2026-09-16');
  CAL.fijarCalendario({ id: '2026-27' }); igual(CAL.INICIO_LECTIVO, '2026-09-15');
});
await prueba('Líneas de días no lectivos', () => {
  igual(CAL.leerLineaNL('12/10/2027 | Fiesta Nacional'), ['2027-10-12', 'Fiesta Nacional']);
  igual(CAL.leerLineaNL('23/12/2027 - 07/01/2028 | Navidad'), ['2027-12-23', 'Navidad', '2028-01-07']);
  igual(CAL.leerLineaNL('31/02/2028 | mal'), null); igual(CAL.leerLineaNL('10/01/2028 - 05/01/2028 | al revés'), null);
});
await prueba('PDF de la Junta (Resumen de eventos)', () => {
  const t = ['CALENDARIO ESCOLAR 2026-2027', 'Resumen de eventos:', '15/09/2026 Inicio de curso en:', '- Educación Secundaria Obligatoria, excepto el alumnado que se encuentra escolarizado en', 'centros de educación primaria',
    '- Bachillerato en régimen ordinario y nocturno', '12/10/2026 Fiesta Nacional de España', '23/12/2026 - 10/01/2027 Vacaciones de Navidad', '20/03/2027 - 30/03/2027 Vacaciones de Semana Santa',
    '21/05/2027 Fin de curso en:', '- Segundo curso de bachillerato en regímenes ordinario y nocturno', '17/06/2027 Fin de curso en:', '- Primer curso de bachillerato en regímenes ordinario y nocturno',
    '24/06/2027 Fin de curso en:', '- Educación secundaria obligatoria', 'NOTAS: (1) …'].join('\n');
  const r = CP.deTexto(t, 'x.pdf');
  igual([r.inicio, r.fin.ESO, r.fin.BACH1, r.fin.BACH2], ['2026-09-15', '2027-06-24', '2027-06-17', '2027-05-21']);
  igual(r.trim.map(x => x.ini + '/' + x.fin), ['2026-09-15/2026-12-22', '2027-01-11/2027-03-19', '2027-03-31/2027-06-24']);
  igual(r.noLectivos.length, 3);
});
await prueba('Texto de una Orden (fechas escritas)', () => {
  const t = 'Calendario escolar para el curso académico 2027-2028. Las actividades lectivas en Educación Secundaria Obligatoria y Bachillerato comenzarán el día 15 de septiembre de 2027. '
    + 'Finalizarán el 23 de junio de 2028 en Educación Secundaria Obligatoria. En primer curso de Bachillerato finalizarán el 16 de junio. En segundo curso de Bachillerato finalizarán el 19 de mayo. '
    + 'Vacaciones de Navidad: del 23 de diciembre al 9 de enero. Vacaciones de Semana Santa: del 8 al 18 de abril de 2028. Serán festivos el 6 y el 8 de diciembre.';
  const r = CP.deTexto(t);
  igual([r.inicio, r.fin.ESO, r.fin.BACH1, r.fin.BACH2], ['2027-09-15', '2028-06-23', '2028-06-16', '2028-05-19']);
  cierto(r.noLectivos.some(x => x[0] === '2027-12-06') && r.noLectivos.some(x => x[0] === '2027-12-08'), 'festivos de diciembre');
  cierto(r.noLectivos.some(x => x[1] === 'Vacaciones de Navidad' && x[2] === '2028-01-09'), 'Navidad');
});

M.reset(); C.clearPassword();
// ---------- resultado ----------
const ok = res.filter(r => r[0]).length;
document.getElementById('res').innerHTML = ok === res.length ? `✅ <b>${ok} de ${res.length}</b> pruebas superadas.` : `❌ <b>${res.length - ok} fallan</b> de ${res.length}.`;
document.getElementById('lista').innerHTML = res.map(([b, n, e]) => `<li class="${b ? 'ok' : 'ko'}">${b ? '✓' : '✗'} ${n}${e ? ' — ' + e.replace(/</g, '&lt;') : ''}</li>`).join('');
window.__pruebas = { ok, total: res.length, fallos: res.filter(r => !r[0]) };
