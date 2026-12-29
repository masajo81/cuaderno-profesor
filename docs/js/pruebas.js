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

// ---------- Mi centro y programación a mano ----------
const K = await import('./centro.js'), N = await import('./notas.js');
await prueba('Horas de clase: sesiones numeradas y recreo', () => {
  igual(K.leerFranjas('8:30-9:25\nRecreo 9:25-9:55\n09:55-10:50').map(f => `${f.n} ${f.inicio}`), ['1 08:30', 'recreo 09:25', '2 09:55']);
  return lanza(() => K.leerFranjas('09:00-10:00\n09:30-10:30'), 'antes');
});
await prueba('Centro: «IES Zorrilla (Valladolid)» se separa en nombre y localidad', () => {
  igual(K.centro({ centro: 'IES Zorrilla (Valladolid)' }), { nombre: 'IES Zorrilla', localidad: 'Valladolid', logo: 'img/logo-ies.png', ms: true });
  igual(K.centro({ centro: 'IES Otro', localidad: 'Soria', logoMS: false }).logo, '');
});
await prueba('Programación a mano: unidades', () => {
  const u = N.leerUnidades('1. El relieve | 1 | 8 | Septiembre\nLos climas | 2\n');
  igual(u.map(x => [x.n, x.titulo, x.trimestre, x.sesiones]), [[1, 'El relieve', 1, 8], [2, 'Los climas', 2, null]]);
  return lanza(() => N.leerUnidades('1. A | 4'), 'Trimestre');
});
await prueba('Programación a mano: criterios (conserva lo que no se edita)', async () => {
  const c = N.leerCriterios('1.1 | Localizar | 10 | ccl2, stem4\n2.1 | Explicar | 5,5', [{ id: '1.1', saberes: ['A.1'] }]);
  igual(c.map(x => [x.id, x.ce, x.peso, x.descriptores.join(' ')]), [['1.1', 1, 10, 'CCL2 STEM4'], ['2.1', 2, 5.5, '']]);
  igual(c[0].saberes, ['A.1']);
  await lanza(() => N.leerCriterios('1.1 | a\n1.1 | b'), 'repetido');
});
await prueba('Programación a mano: saberes de cada criterio', async () => {
  const s = N.leerSaberes('A | Retos del mundo\na.1 | Fuentes\nB.2 | Ciudades');
  igual(s.map(x => x.id), ['A', 'A.1', 'B.2']);
  const c = N.leerCriterios('1.1 | Localizar | 10 | | a.1 b.2\n1.2 | Explicar | 5 | | -', [{ id: '1.2', saberes: ['A.1'] }], s);
  igual(c.map(x => x.saberes), [['A.1', 'B.2'], []]);
  await lanza(() => N.leerCriterios('1.1 | a | 10 | | C.9', [], s), 'no está');
  await lanza(() => N.leerSaberes('1.1 | mal'), 'código');
});

// ---------- Horario desde Excel / CSV ----------
const HX = await import('./horexcel.js');
const HO = await import('./horario.js');
await prueba('Horario Excel: horas en texto y en número de Excel', () => {
  igual([HX.hora('8:30'), HX.hora('08.30'), HX.hora(0.354166667), HX.hora('25:00')], ['08:30', '08:30', '08:30', null]);
});
const FILAS = [['Horario de prueba'], ['Día', 'Inicio', 'Fin', 'Materia', 'Grupo', 'Aula'],
  ['Lunes', '08:30', '09:25', 'Lengua Castellana y Literatura', '1º ESO A', '105'],
  ['lunes', '9:25', '10:20', 'Guardia', '', ''],
  ['Martes', '08:30', '09:25', 'Lengua Castellana y Literatura', '1º ESO A', ''],
  ['Miércoles', '11:45', '12:40', 'Tutoría', '1º ESO A', '105'],
  ['X', '10:20', '11:15', 'Literatura Universal', '1º Bach B + 1º Bach C', '201'], ['', '', '', '', '', '']];
await prueba('Horario Excel: materias, clases, guardias, tutoría y recreo', () => {
  const { cfg, resumen } = HX.horarioDeFilas(FILAS, { curso: '2099-00' });
  igual([resumen.horas, resumen.clases, resumen.tutoria], [5, 2, '1º ESO A']);
  igual(cfg.franjas.map(f => f.n), [1, 2, 3, 'recreo', 4]);
  const lcl = Object.values(cfg.clases).find(c => cfg.materias[c.materia].nombre.startsWith('Lengua'));
  igual([lcl.aula, cfg.materias[lcl.materia].horas_semana, cfg.materias[lcl.materia].etapa], ['105', 2, 'ESO']);
  igual(Object.values(cfg.clases).find(c => c.grupos.length === 2).grupos, ['1º Bach B', '1º Bach C']);
  cierto(cfg.horario.miercoles.some(e => e.otra === 'TUT'), 'tutoría el miércoles');
  igual(cfg.pesos_de_serie, false);
});
await prueba('Horario Excel: se importa y crea la clase de tutoría', () => {
  M.reset(); M.put('cursos', { id: '2099-00', centro: 'IES Prueba', localidad: 'Soria' });
  HO.importarHorario(HX.horarioDeFilas(FILAS, { curso: '2099-00' }).cfg);
  const cu = M.get('cursos', '2099-00');
  igual([cu.centro, cu.localidad, cu.pesosDeSerie], ['IES Prueba', 'Soria', false]);
  cierto(M.all('clases', c => c.tutoriaLectiva).length === 1, 'clase de tutoría');
  igual(M.all('horario').length, 5);
});
await prueba('Horario Excel: errores con el número de fila', async () => {
  await lanza(() => HX.horarioDeFilas([['Día', 'Inicio', 'Fin', 'Materia'], ['Sábado', '8:30', '9:25', 'X']]), 'Fila 2');
  await lanza(() => HX.horarioDeFilas([['Día', 'Inicio', 'Fin', 'Materia', 'Grupo'], ['Lunes', '8:30', '9:25', 'A', '1A'], ['Lunes', '8:30', '9:25', 'B', '1B']]), 'misma hora');
  await lanza(() => HX.horarioDeFilas([['Nombre', 'Apellidos']]), 'títulos');
});
await prueba('Horario CSV con «;» y comillas', () => {
  igual(HX.filasCSV('Día;Inicio;Materia\r\nLunes;8:30;"Geografía; e Historia"'), [['Día', 'Inicio', 'Materia'], ['Lunes', '8:30', 'Geografía; e Historia']]);
});
await prueba('Pesos: de serie en tu cuaderno; sin pesos (todo igual) si se empezó de cero', () => {
  M.reset();
  M.put('cursos', { id: 'A' }); M.put('cursos', { id: 'B', pesosDeSerie: false });
  M.put('materias', { id: 'mA', codigo: 'GEH' }); M.put('materias', { id: 'mB', codigo: 'GEH' });
  M.put('clases', { id: 'cA', curso: 'A', materia: 'mA' }); M.put('clases', { id: 'cB', curso: 'B', materia: 'mB' });
  igual(EV.ponderacion('cA', 1), { examen: 70, cuaderno: 20, practica: 10 });
  igual(EV.ponderacion('cB', 1), {}); cierto(EV.sinPonderacion('cB', 1), 'sin ponderación');
  for (const [id, tipo, n] of [['p1', 'examen', 8], ['p2', 'cuaderno', 4]]) { M.put('pruebas', { id, clase: 'cB', ev: 1, tipo, nombre: id }); EV.ponerNota(id, 'al', { nota: n }); }
  igual(EV.notaEval('cB', 1, 'al').nota, 6);
});

// ---------- Materias pendientes: nota automática ----------
const DO = await import('./docente.js');
await prueba('Pendientes: 60/40 en cada parte y media de las partes', () => {
  const f = (tipo, nombre, nota) => ({ fecha: '', tipo, nombre, nota });
  const partes = [f('entrega', 'Actividades · 1.ª parte', 5), f('examen', 'Prueba · 1.ª parte', 7), f('entrega', 'Actividades · 2.ª parte', 8), f('examen', 'Prueba · 2.ª parte', 4)];
  igual(DO.mediaPend({ fechas: partes }), 5.9);                        // (6,2 + 5,6) / 2
  igual(DO.mediaPend({ fechas: partes, pesoPrueba: 50 }), 6);          // (6 + 6) / 2
  igual(DO.mediaPend({ fechas: partes.slice(0, 2) }), 6.2);            // solo la 1.ª parte
  igual(DO.mediaPend({ fechas: [...partes, f('examen', 'Prueba de todo el curso', 6)] }), 6);   // la global manda
  igual(DO.mediaPend({ fechas: [f('entrega', 'Cuadernillo', '6,5'), f('examen', 'Examen', 8)] }), 7.25);   // sin partes: media
});

M.reset(); C.clearPassword();
// ---------- resultado ----------
const ok = res.filter(r => r[0]).length;
document.getElementById('res').innerHTML = ok === res.length ? `✅ <b>${ok} de ${res.length}</b> pruebas superadas.` : `❌ <b>${res.length - ok} fallan</b> de ${res.length}.`;
document.getElementById('lista').innerHTML = res.map(([b, n, e]) => `<li class="${b ? 'ok' : 'ko'}">${b ? '✓' : '✗'} ${n}${e ? ' — ' + e.replace(/</g, '&lt;') : ''}</li>`).join('');
window.__pruebas = { ok, total: res.length, fallos: res.filter(r => !r[0]) };
