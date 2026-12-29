// Cuestionario inicial del alumnado (tutoría): las preguntas se definen aquí una sola vez y sirven para
// 1) descargar el Word que se sube a Microsoft Forms, 2) importar el Excel de respuestas y 3) verlas en la ficha y en el resumen del grupo.
// Basado en la ficha del alumno/a del Dpto. de Orientación del IES Zorrilla, actualizada.
import * as M from './model.js';
import { centro, lineaCentro } from './centro.js';
import { zip } from './excel.js';
import * as EX from './evaluacion.js';
import * as G from './graficos.js';

let X;
export function instalar(ctx) { X = ctx; return { ACCIONES, VISTAS: { tutcuest: vResumen }, SECCION: { tutcuest: 'tutoria' }, tarjeta, fichaCuest }; }

const SN = ['Sí', 'No'], SNS = ['Sí', 'No', 'No lo sé'];
const HORAS = ['Nada', 'Una hora', 'Dos horas', 'Más de dos horas'];
const PAR = ['Madre', 'Padre', 'Tutor/a legal', 'Otro familiar'];
// tipo: corta | larga | una | varias | fecha | orden · dest: campo de la ficha de tutoría · e: solo en esa etapa · opc: no obligatoria
export const SECCIONES = [
  { t: 'Identificación', qs: [
    { id: 'nombre', t: 'Nombre del alumno/a', tipo: 'corta' },
    { id: 'apellidos', t: 'Apellidos del alumno/a', tipo: 'corta' },
    { id: 'grupo', t: 'Curso y grupo (por ejemplo, 3.º ESO A)', tipo: 'corta' }] },
  { t: 'Datos personales', qs: [
    { id: 'nac', t: 'Fecha de nacimiento', tipo: 'fecha', dest: 'nacimiento' },
    { id: 'lugarNac', t: 'Lugar de nacimiento', tipo: 'corta', opc: 1 },
    { id: 'dir', t: 'Domicilio familiar (calle, número, piso)', tipo: 'corta', dest: 'direccion' },
    { id: 'loc', t: 'Localidad del domicilio', tipo: 'corta' },
    { id: 'dirCurso', t: 'Dirección durante el curso, si es distinta de la anterior', tipo: 'corta', opc: 1 },
    { id: 'tel', t: 'Tu teléfono móvil', tipo: 'corta', opc: 1, dest: 'telAlumno' }] },
  { t: 'Familia', nota: 'Rellena este apartado en casa, con tu familia, para que los teléfonos y correos sean correctos.', qs: [
    { id: 'f1par', t: 'Familiar o tutor/a legal 1: parentesco', tipo: 'una', ops: PAR },
    { id: 'f1nom', t: 'Familiar o tutor/a legal 1: nombre y apellidos', tipo: 'corta' },
    { id: 'f1tel', t: 'Familiar o tutor/a legal 1: teléfono', tipo: 'corta' },
    { id: 'f1mail', t: 'Familiar o tutor/a legal 1: correo electrónico', tipo: 'corta', opc: 1 },
    { id: 'f1st', t: 'Familiar o tutor/a legal 1: ¿tiene usuario de Stilus Familias (para ver notas y justificar faltas)?', tipo: 'una', ops: SNS },
    { id: 'f1prof', t: 'Familiar o tutor/a legal 1: profesión', tipo: 'corta', opc: 1 },
    { id: 'f2par', t: 'Familiar o tutor/a legal 2: parentesco', tipo: 'una', ops: PAR, opc: 1 },
    { id: 'f2nom', t: 'Familiar o tutor/a legal 2: nombre y apellidos', tipo: 'corta', opc: 1 },
    { id: 'f2tel', t: 'Familiar o tutor/a legal 2: teléfono', tipo: 'corta', opc: 1 },
    { id: 'f2mail', t: 'Familiar o tutor/a legal 2: correo electrónico', tipo: 'corta', opc: 1 },
    { id: 'f2st', t: 'Familiar o tutor/a legal 2: ¿tiene usuario de Stilus Familias (para ver notas y justificar faltas)?', tipo: 'una', ops: SNS, opc: 1 },
    { id: 'f2prof', t: 'Familiar o tutor/a legal 2: profesión', tipo: 'corta', opc: 1 },
    { id: 'pref', t: '¿Con quién prefiere tu familia que contacte el tutor/a?', tipo: 'una', ops: ['Familiar 1', 'Familiar 2', 'Con cualquiera de los dos'] },
    { id: 'vive', t: 'Actualmente vives con… (puedes marcar varias)', tipo: 'varias', ops: ['Madre', 'Padre', 'Hermanos/as', 'Abuelos/as', 'Otras personas'] },
    { id: 'herm', t: '¿Cuántos hermanos/as tienes y qué lugar ocupas tú (1.º, 2.º…)?', tipo: 'corta', opc: 1 },
    { id: 'info', t: '¿Hay alguna indicación sobre a quién se debe informar o no (custodia, resolución judicial…)?', tipo: 'larga', opc: 1 },
    { id: 'circ', t: '¿Hay alguna circunstancia familiar o personal que tus profesores deban tener en cuenta?', tipo: 'larga', opc: 1 },
    { id: 'rel', t: '¿Cómo es tu relación con tu familia?', tipo: 'una', ops: ['Muy buena', 'Buena', 'Regular', 'Mala'], opc: 1 }] },
  { t: 'Estudios', qs: [
    { id: 'centros', t: 'Centros en los que has estudiado antes', tipo: 'corta', dest: 'procedencia' },
    { id: 'rep', t: '¿Has repetido algún curso?', tipo: 'una', ops: SN },
    { id: 'repCual', t: 'Si has repetido, ¿qué curso o cursos?', tipo: 'corta', opc: 1 },
    { id: 'pend', t: '¿Te quedó alguna materia suspensa al acabar el curso pasado? ¿Cuál o cuáles?', tipo: 'corta', opc: 1, dest: 'cursoAnterior' },
    { id: 'opt', t: 'Optativas que cursas este año', tipo: 'corta', opc: 1, dest: 'optativas', e: 'ESO' },
    { id: 'opt', t: 'Modalidad y materias de modalidad u optativas que cursas', tipo: 'corta', dest: 'optativas', e: 'BACH' },
    { id: 'fuera', t: '¿Vas a clases particulares, academia, conservatorio, idiomas o deporte de alto rendimiento? ¿De qué?', tipo: 'larga', opc: 1 },
    { id: 'rend', t: '¿Cómo ha sido tu rendimiento escolar hasta ahora?', tipo: 'una', ops: ['Muy bueno', 'Bueno', 'Regular', 'Malo', 'Muy malo'] },
    { id: 'gusta', t: 'Las materias que más te han gustado', tipo: 'corta', opc: 1 },
    { id: 'nogusta', t: 'Las materias que menos te han interesado', tipo: 'corta', opc: 1 },
    { id: 'notas', t: '¿Cómo reacciona tu familia ante las notas?', tipo: 'larga', opc: 1 },
    { id: 'pau', t: '¿Piensas presentarte a la PAU?', tipo: 'una', ops: SNS, e: 'BACH' },
    { id: 'despues', t: 'Cuando acabes esta etapa, ¿qué piensas hacer? (puedes marcar varias)', tipo: 'varias', ops: ['Bachillerato', 'Formación Profesional', 'Grado universitario', 'Trabajar', 'Aún no lo sé'] },
    { id: 'estudiar', t: '¿Qué te gustaría estudiar?', tipo: 'corta', opc: 1, dest: 'futuro' },
    { id: 'profesion', t: '¿A qué te quieres dedicar en el futuro?', tipo: 'corta', opc: 1 }] },
  { t: 'Salud (voluntario)', nota: 'Solo lo que el profesorado necesita saber para atenderte bien. Puedes dejarlo en blanco.', qs: [
    { id: 'salud', t: '¿Tienes alguna condición de salud que el profesorado deba conocer (alergias, asma, diabetes, epilepsia, vista, oído, medicación en horario escolar…)?', tipo: 'larga', opc: 1, dest: 'salud' },
    { id: 'saludAcc', t: 'Si te ocurre algo en clase, ¿qué hay que hacer?', tipo: 'larga', opc: 1 }] },
  { t: 'El nuevo curso', qs: [
    { id: 'preoc', t: '¿Hay algo que te preocupe del curso que empieza?', tipo: 'larga', opc: 1 },
    { id: 'estudio', t: 'Para ti, estudiar es… (puedes marcar varias)', tipo: 'varias', ops: ['Algo interesante', 'Algo aburrido', 'Algo útil para el futuro', 'Algo obligado por mi familia', 'Una forma de pasar el tiempo', 'Una forma de hacer amigos'] },
    { id: 'probl', t: 'Cuando tienes problemas con el estudio, ¿a qué se deben? (puedes marcar varias)', tipo: 'varias', ops: ['Me organizo mal', 'Siento poco interés', 'Me distraigo fácilmente', 'No tengo un buen sitio para estudiar en casa', 'No encuentro las ideas principales', 'No me esfuerzo lo suficiente', 'Otras razones'] },
    { id: 'prep', t: '¿Te sientes preparado/a para tener éxito en tus estudios?', tipo: 'una', ops: ['Mucho', 'Bastante', 'Normal', 'Poco', 'Muy poco'] },
    { id: 'profe', t: 'En un profesor/a, ¿qué valoras más? Ordena de más a menos importante', tipo: 'orden', ops: ['Que explique claro', 'Que confíe en mí', 'Que sea justo al poner las notas', 'Que se haga respetar y ponga orden', 'Que se preocupe por mí y no solo por lo que estudio', 'Que entienda los problemas de los jóvenes', 'Que dé facilidades para preguntar en clase', 'Que no se crea superior'] }] },
  { t: 'Hábitos de estudio', qs: [
    { id: 'tareas', t: 'Tiempo diario en casa para tareas y deberes', tipo: 'una', ops: HORAS },
    { id: 'estud', t: 'Tiempo diario en casa para estudiar', tipo: 'una', ops: HORAS },
    { id: 'lect', t: 'Tiempo semanal de lectura (por gusto)', tipo: 'una', ops: ['Nada', 'Menos de una hora', 'De una a tres horas', 'Más de tres horas'] },
    { id: 'hora', t: '¿Cuándo prefieres estudiar?', tipo: 'una', ops: ['Después de comer', 'Por la tarde', 'Por la noche'] },
    { id: 'lugar', t: '¿Dónde estudias?', tipo: 'una', ops: ['En mi habitación', 'En la sala de estar', 'En una biblioteca', 'En otro sitio'] },
    { id: 'ayuda', t: '¿Quién te puede ayudar en casa con los estudios? (puedes marcar varias)', tipo: 'varias', ops: ['Nadie', 'Madre', 'Padre', 'Hermanos/as', 'Otras personas'] },
    { id: 'animan', t: '¿Tu familia te anima con los estudios?', tipo: 'una', ops: SN }] },
  { t: 'Tecnología', qs: [
    { id: 'disp', t: '¿Qué dispositivos puedes usar para estudiar en casa? (puedes marcar varias)', tipo: 'varias', ops: ['Ordenador propio', 'Ordenador compartido', 'Tableta', 'Solo el móvil', 'Ninguno'] },
    { id: 'red', t: '¿Tienes conexión a internet en casa?', tipo: 'una', ops: ['Sí', 'No', 'A veces'] },
    { id: 'pant', t: 'Tiempo diario de pantallas fuera de clase (móvil, redes, videojuegos, series)', tipo: 'una', ops: ['Menos de una hora', 'De una a dos horas', 'De dos a cuatro horas', 'Más de cuatro horas'] }] },
  { t: 'Aficiones y tiempo libre', qs: [
    { id: 'afic', t: 'Tus principales aficiones', tipo: 'corta', opc: 1 },
    { id: 'extra', t: '¿Haces alguna actividad extraescolar (deporte, música, asociaciones…)? ¿Cuál?', tipo: 'corta', opc: 1 }] },
  { t: 'Para tu tutor/a', qs: [
    { id: 'obs', t: 'Otras cosas que quieras contar a tu tutor/a', tipo: 'larga', opc: 1 }] }
];
const preguntas = etapa => SECCIONES.flatMap(s => s.qs.filter(q => !q.e || q.e === etapa).map(q => ({ ...q, sec: s.t })));
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim();

// ---------------- 1) Word: para «Importación rápida» de Microsoft Forms o para imprimir y rellenar a mano ----------------
const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const AZUL = '1F4E79', NARANJA = 'E46C2B';
const run = (t, { b = false, i = false, tam = 22, color = '', fuente = '' } = {}) => `<w:r><w:rPr>${fuente ? `<w:rFonts w:ascii="${fuente}" w:hAnsi="${fuente}" w:cs="${fuente}"/>` : ''}${b ? '<w:b/>' : ''}${i ? '<w:i/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}<w:sz w:val="${tam}"/></w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
const parR = (runs, { esp = 120, antes = 0, fondo = '', sang = 0, keep = false, centro = false, linea = false, borde = '' } = {}) =>
  `<w:p><w:pPr>${keep ? '<w:keepNext/>' : ''}${borde ? `<w:pBdr><w:top w:val="single" w:sz="6" w:space="4" w:color="${borde}"/><w:left w:val="single" w:sz="6" w:space="4" w:color="${borde}"/><w:bottom w:val="single" w:sz="6" w:space="4" w:color="${borde}"/><w:right w:val="single" w:sz="6" w:space="4" w:color="${borde}"/></w:pBdr>` : ''}${fondo ? `<w:shd w:val="clear" w:color="auto" w:fill="${fondo}"/>` : ''}${linea ? '<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9630"/></w:tabs>' : ''}<w:spacing w:before="${antes}" w:after="${esp}"/>${sang ? `<w:ind w:left="${sang}"/>` : ''}${centro ? '<w:jc w:val="center"/>' : ''}</w:pPr>${runs}</w:p>`;
const par = (t, { b = false, tam = 22, esp = 120 } = {}) => parR(run(t, { b, tam }), { esp });
const lineaEscribir = (sang = 0) => parR('<w:r><w:tab/></w:r>', { esp: 0, antes: 220, sang, linea: true });
const CAJA = '☐';
const imagen = (rid, n, cx, cy) => `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Logo ${n}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="logo${n}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
async function logo(ruta) {
  try { const b = await (await fetch(ruta)).blob(); const bm = await createImageBitmap(b); const alto = 540000; const r = { bytes: new Uint8Array(await b.arrayBuffer()), cy: alto, cx: Math.round(alto * bm.width / bm.height) }; bm.close?.(); return r; } catch { return null; }
}
const cursoEscolar = () => { const d = new Date(), y = d.getFullYear(); return d.getMonth() >= 7 ? `${y}-${String(y + 1).slice(2)}` : `${y - 1}-${String(y).slice(2)}`; };
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';

// opciones en papel: casillas en una o varias líneas
function opcionesPapel(q) {
  if (q.tipo === 'orden') return parR(run('Numera del 1 (lo más importante) al ' + q.ops.length, { i: true, tam: 18, color: '666666' }), { esp: 40, sang: 360 }) + q.ops.map(o => parR(run('____  ', { color: AZUL }) + run(o), { esp: 40, sang: 360 })).join('');
  const filas = [], max = 78; let act = [];
  for (const o of q.ops) { const largo = act.reduce((s, x) => s + x.length + 6, 0) + o.length; if (act.length && largo > max) { filas.push(act); act = []; } act.push(o); }
  if (act.length) filas.push(act);
  return filas.map(f => parR(f.map(o => run(CAJA + ' ', { tam: 24, color: AZUL, fuente: 'Segoe UI Symbol' }) + run(o + '      ')).join(''), { esp: 40, sang: 360 })).join('')
    + (q.tipo === 'varias' ? '' : '');
}

async function descargarWord(etapa, papel = false) {
  const nE = etapa === 'BACH' ? 'Bachillerato' : 'ESO', g = X.grupoTutoria?.();
  const K = centro(), [lIes, lMs] = await Promise.all([K.logo ? logo(K.logo) : null, K.ms ? logo('img/logo-ms.png') : null]);
  let n = 0, cuerpo = '';
  if (papel) {
    cuerpo += parR(run('FICHA DEL ALUMNO/A', { b: true, tam: 40, color: AZUL }), { esp: 0, centro: true })
      + parR(run(`Tutoría · ${nE}${g ? ' · ' + g.nombre : ''} · Curso ${cursoEscolar()}`, { tam: 24, color: NARANJA, b: true }), { esp: 200, centro: true })
      + parR(run('Este cuestionario lo usará solo tu tutor/a (y el equipo docente cuando sea necesario) para conocerte y ayudarte mejor. Las preguntas personales y de salud son voluntarias. Tus respuestas son confidenciales. ', { tam: 20 }) + run('Rellena el apartado «Familia» en casa, con tu familia.', { tam: 20, b: true }), { fondo: 'EAF2FA', borde: '9DC3E6', esp: 240 });
  } else {
    cuerpo += par(`Ficha del alumno/a · ${nE} · Tutoría`, { b: true, tam: 32, esp: 200 })
      + par('Este cuestionario lo usará solo tu tutor/a (y el equipo docente cuando sea necesario) para conocerte y ayudarte mejor. Las preguntas personales y de salud son voluntarias. Tus respuestas se tratan de forma confidencial.', { esp: 240 });
  }
  for (const s of SECCIONES) {
    const qs = s.qs.filter(q => !q.e || q.e === etapa); if (!qs.length) continue;
    if (papel) cuerpo += parR(run('  ' + s.t.toUpperCase(), { b: true, tam: 24, color: 'FFFFFF' }), { fondo: AZUL, esp: 80, antes: 160, keep: true }) + (s.nota ? parR(run(s.nota, { i: true, tam: 18, color: '555555' }), { esp: 80, keep: true }) : '');
    else cuerpo += par(s.t, { b: true, tam: 26, esp: 120 }) + (s.nota ? par(s.nota, { tam: 20 }) : '');
    for (const q of qs) {
      n++;
      if (papel) {
        cuerpo += parR(run(`${n}. `, { b: true, color: NARANJA }) + run(q.t, { b: true }) + (q.opc ? run('  (opcional)', { i: true, tam: 18, color: '777777' }) : ''), { esp: 40, antes: 100, keep: !!q.ops || q.tipo !== 'corta' });
        if (q.ops) cuerpo += opcionesPapel(q);
        else if (q.tipo === 'fecha') cuerpo += parR(run('_____ / _____ / ___________', { color: AZUL }), { esp: 40, antes: 120, sang: 360 });
        else cuerpo += lineaEscribir(360) + (q.tipo === 'larga' ? lineaEscribir(360) + lineaEscribir(360) : '');
      } else {
        cuerpo += par(`${n}. ${q.t}${q.tipo === 'orden' ? ' (clasificación)' : ''}${q.opc ? '' : ' *'}`, { b: true, esp: 60 });
        if (q.ops) q.ops.forEach((o, i) => { cuerpo += par(`${String.fromCharCode(97 + i)}) ${o}`, { esp: 40 }); });
        cuerpo += par('', { esp: 120 });
      }
    }
  }
  cuerpo += papel ? parR(run('¡Gracias por tu colaboración!', { b: true, tam: 24, color: AZUL }), { antes: 300, centro: true }) + parR(run('Fecha: ____ / ____ / ________', { tam: 20 }), { antes: 300 }) + parR(run('Firma del alumno/a: ____________________________        Firma de la familia: ____________________________', { tam: 20 }), { antes: 360 })
    : par('Gracias por tu colaboración.', { b: true });

  // encabezado con los dos logos y pie
  const celda = (x, jc, ancho) => `<w:tc><w:tcPr><w:tcW w:w="${ancho}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:after="0"/><w:jc w:val="${jc}"/></w:pPr>${x}</w:p></w:tc>`;
  const cab = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NS}><w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblBorders><w:bottom w:val="single" w:sz="12" w:space="0" w:color="${NARANJA}"/></w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3638"/><w:gridCol w:w="3000"/></w:tblGrid><w:tr>
    ${celda(lIes ? imagen('rIdL1', 1, lIes.cx, lIes.cy) : run(lineaCentro(K), { b: true }), 'left', 3000)}
    ${celda(run('Plan de Acción Tutorial', { tam: 16, color: '555555' }) + '<w:r><w:br/></w:r>' + run(`Ficha del alumno/a · ${nE}`, { b: true, tam: 20, color: AZUL }), 'center', 3638)}
    ${celda(lMs ? imagen('rIdL2', 2, lMs.cx, lMs.cy) : '', 'right', 3000)}</w:tr></w:tbl><w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p></w:hdr>`;
  const pie = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NS}><w:p><w:pPr><w:jc w:val="center"/></w:pPr>${run(`Datos confidenciales · uso exclusivo de la tutoría${K.nombre ? ' · ' + K.nombre : ''} · Página `,{ tam: 16, color: '777777' })}<w:fldSimple w:instr="PAGE">${run('1', { tam: 16, color: '777777' })}</w:fldSimple></w:p></w:ftr>`;
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${cuerpo}<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:footerReference w:type="default" r:id="rIdF"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1700" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const archivos = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>'],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`],
    ['word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdH" Type="${REL}/header" Target="header1.xml"/><Relationship Id="rIdF" Type="${REL}/footer" Target="footer1.xml"/></Relationships>`],
    ['word/_rels/header1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${lIes ? `<Relationship Id="rIdL1" Type="${REL}/image" Target="media/logo-ies.png"/>` : ''}${lMs ? `<Relationship Id="rIdL2" Type="${REL}/image" Target="media/logo-ms.png"/>` : ''}</Relationships>`],
    ['word/document.xml', doc], ['word/header1.xml', cab], ['word/footer1.xml', pie],
    ...(lIes ? [['word/media/logo-ies.png', lIes.bytes]] : []), ...(lMs ? [['word/media/logo-ms.png', lMs.bytes]] : [])];
  const blob = zip(archivos, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Ficha del alumno ${nE} (${papel ? 'para imprimir' : 'para Forms'}).docx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  X.toast(`📄 Descargado el cuestionario de ${nE} ${papel ? 'para imprimir' : 'para Forms'}: ${n} preguntas.`, 4000);
}

// ---------------- 2) Importar el Excel de respuestas de Forms ----------------
const valorFecha = v => { if (typeof v === 'number' && v > 20000) { const d = new Date(Date.UTC(1899, 11, 30) + v * 864e5); return d.toISOString().slice(0, 10); }
  const m = String(v || '').match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? String(v).slice(0, 10) : ''; };
const lista = v => String(v || '').split(';').map(s => s.trim()).filter(Boolean);

async function importar() {
  const g = X.grupoTutoria(); if (!g) return X.toast('Marca primero tu grupo de tutoría.');
  const f = await X.elegirArchivo('.xlsx'); if (!f) return;
  let filas; try { const hs = await EX.abrirExcel(f); filas = await hs[0].leer(); } catch (e) { return X.toast('No se pudo leer el Excel: ' + e.message, 5000); }
  const nums = Object.keys(filas).map(Number).sort((a, b) => a - b);
  const rCab = nums.find(r => Object.values(filas[r]).some(v => /nombre del alumno/i.test(norm(v)))); if (rCab == null) return X.toast('No encuentro la columna «Nombre del alumno/a». ¿Es el Excel de respuestas del cuestionario?', 5000);
  const cab = filas[rCab], cols = Object.keys(cab);
  const etapa = cols.some(c => /piensas presentarte a la pau/.test(norm(cab[c]))) ? 'BACH' : 'ESO';
  const qs = preguntas(etapa), mapa = {};
  for (const c of cols) { const h = norm(cab[c]); const q = qs.find(q => h.startsWith(norm(q.t).slice(0, 45))); if (q) mapa[c] = q; }
  const colMail = cols.find(c => /^correo electronico$/.test(norm(cab[c]))), colNom = cols.find(c => norm(cab[c]) === 'nombre');
  const al = X.alumnosDe(g.id);
  const resp = nums.filter(r => r > rCab).map(r => { const fila = filas[r], d = {}; for (const c of Object.keys(mapa)) if (fila[c] != null && String(fila[c]).trim() !== '') d[mapa[c].id] = fila[c];
    return { d, mail: colMail ? fila[colMail] : '', nomForms: colNom ? fila[colNom] : '' }; }).filter(x => x.d.nombre || x.d.apellidos);
  if (!resp.length) return X.toast('El Excel no tiene respuestas.');
  const casar = x => { const t = new Set(norm(`${x.d.nombre} ${x.d.apellidos} ${x.nomForms}`).split(' '));
    const pts = al.map(a => ({ a, p: norm(`${a.nombre} ${a.apellidos}`).split(' ').filter(w => t.has(w)).length / norm(`${a.nombre} ${a.apellidos}`).split(' ').length })).sort((p, q) => q.p - p.p);
    return pts[0]?.p >= 0.6 ? pts[0].a : null; };
  resp.forEach(x => { x.al = casar(x); });
  const r = await X.modal(`<h2>⬆ Importar el cuestionario (${etapa === 'BACH' ? 'Bachillerato' : 'ESO'})</h2>
    <p class="small">${resp.length} respuestas · ${Object.keys(mapa).length} preguntas reconocidas. Revisa a qué alumno va cada una.</p>
    <div style="overflow-x:auto"><table class="tabla"><thead><tr><th class="izq">Ha escrito</th><th class="izq">Alumno/a de la tutoría</th></tr></thead><tbody>
    ${resp.map((x, i) => `<tr><td class="izq small">${X.h(`${x.d.apellidos || ''}, ${x.d.nombre || ''}`)}</td><td><select name="a${i}"><option value="">— No importar —</option>${al.map(a => `<option value="${a.id}" ${x.al?.id === a.id ? 'selected' : ''}>${X.h(X.nombreAl(a))}</option>`).join('')}</select>${M.get('tut_cuest', x.al?.id || '-') ? ' <span class="muted small">(ya tenía: se sustituye)</span>' : ''}</td></tr>`).join('')}
    </tbody></table></div>
    <label class="check"><input type="checkbox" name="pisar"> Sustituir también los datos de la ficha que ya estaban escritos (si no, solo se rellenan los vacíos)</label>
    <p class="muted small">Las respuestas se guardan cifradas en el cuaderno, en este dispositivo. Los familiares se añaden o se completan (se reconocen por el nombre).</p>
    ${X.botonesModal('Importar')}`);
  if (!r) return;
  let n = 0;
  resp.forEach((x, i) => { const id = r['a' + i]; if (!id) return; aplicar(id, x, etapa, r.pisar); n++; });
  M.tocar(); X.toast(`📝 Cuestionario importado: ${n} ${n === 1 ? 'alumno' : 'alumnos'}.`, 4000); X.pintar();
}

function aplicar(id, x, etapa, pisar) {
  const d = x.d, f = X.ficha(id), nueva = { ...f };
  M.put('tut_cuest', { id, alumno: id, etapa, fecha: M.iso(new Date()), resp: d }, { silencioso: true });
  const pon = (k, v) => { v = String(v ?? '').trim(); if (!v) return; if (!nueva[k] || pisar) nueva[k] = v; };
  pon('nacimiento', valorFecha(d.nac));
  pon('direccion', [d.dir, d.loc].filter(Boolean).join(', ') + (d.dirCurso ? ` · Durante el curso: ${d.dirCurso}` : ''));
  pon('telAlumno', d.tel); pon('emailAlumno', x.mail);
  pon('procedencia', d.centros); pon('cursoAnterior', d.pend); pon('optativas', d.opt);
  if (d.rep === 'Sí') pon('repite', d.repCual || 'Sí');
  pon('salud', [d.salud, d.saludAcc ? 'Qué hacer: ' + d.saludAcc : ''].filter(Boolean).join(' · '));
  pon('futuro', [d.estudiar, d.profesion ? 'Profesión: ' + d.profesion : '', d.despues ? 'Después: ' + lista(d.despues).join(', ') : '', d.pau ? 'PAU: ' + d.pau : ''].filter(Boolean).join(' · '));
  // familia: se completan los que ya estaban (mismo nombre) o se añaden
  const fam = [...(f.familia || [])], ST = { 'Sí': 'si', 'No': 'no', 'No lo sé': 'nose' };
  for (const k of ['f1', 'f2']) {
    const nom = String(d[k + 'nom'] || '').trim(); if (!nom) continue;
    const datos = { nombre: nom, parentesco: d[k + 'par'] || '', tel: String(d[k + 'tel'] || '').trim(), email: String(d[k + 'mail'] || '').trim(), stilus: ST[d[k + 'st']] || '', notas: d[k + 'prof'] ? 'Profesión: ' + d[k + 'prof'] : '',
      preferente: d.pref === (k === 'f1' ? 'Familiar 1' : 'Familiar 2') };
    const i = fam.findIndex(p => norm(p.nombre) && (norm(p.nombre) === norm(nom) || norm(nom).includes(norm(p.nombre)) || norm(p.nombre).includes(norm(nom))));
    if (i < 0) fam.push({ ...datos, stilusFecha: datos.stilus ? M.iso(new Date()) : '' });
    else { const p = { ...fam[i] }; for (const [c, v] of Object.entries(datos)) if (v && (!p[c] || pisar)) p[c] = v; fam[i] = p; }
  }
  // un solo contacto preferente: el que indica el cuestionario
  const pk = { 'Familiar 1': 'f1nom', 'Familiar 2': 'f2nom' }[d.pref];
  if (pk && d[pk]) { const nP = norm(d[pk]); fam.forEach(p => { p.preferente = norm(p.nombre) === nP || norm(p.nombre).includes(nP) || nP.includes(norm(p.nombre)); }); }
  if (d.info) nueva.otros = [nueva.otros, '⚖️ Información a familias: ' + d.info].filter(Boolean).join('\n');
  M.put('tut_fichas', { ...nueva, familia: fam }, { silencioso: true });
}

// ---------------- 3) En la ficha de tutoría y resumen del grupo ----------------
function fichaCuest(a) {
  const c = M.get('tut_cuest', a.id); if (!c) return '';
  const qs = preguntas(c.etapa).filter(q => !['nombre', 'apellidos', 'grupo'].includes(q.id) && c.resp[q.id] != null);
  const secs = [...new Set(qs.map(q => q.sec))];
  const val = (q, v) => q.tipo === 'fecha' ? X.fechaCorta(valorFecha(v)) : q.tipo === 'varias' ? lista(v).map(X.h).join(' · ') : q.tipo === 'orden' ? `<ol class="small">${lista(v).map(o => `<li>${X.h(o)}</li>`).join('')}</ol>` : X.br(String(v));
  return `<div class="card"><div class="fila"><h2>📝 Cuestionario inicial</h2><span class="muted small">importado el ${X.fechaCorta(c.fecha)}</span></div>
    ${secs.map((s, i) => `<details ${i < 2 ? 'open' : ''}><summary><b>${X.h(s)}</b></summary><table class="tabla cuest"><tbody>${qs.filter(q => q.sec === s).map(q => `<tr><td class="izq small muted">${X.h(q.t)}</td><td class="izq small">${val(q, c.resp[q.id])}</td></tr>`).join('')}</tbody></table></details>`).join('')}</div>`;
}

function tarjeta(g, al) {
  const n = al.filter(a => M.get('tut_cuest', a.id)).length;
  return `<div class="card"><div class="fila" style="flex-wrap:wrap"><h2>📝 Cuestionario inicial del alumnado</h2>${n ? `<button class="btn mini no" data-href="tutcuest">📊 Resumen del grupo (${n} de ${al.length})</button>` : ''}</div>
    <p class="small">Hay dos Word, los dos con los logos: el de <b>Forms</b> (formato para la importación) y el de <b>imprimir</b> (casillas y líneas para rellenar a mano). 1) Descarga el Word de Forms y súbelo a Microsoft Forms con «Importación rápida» (o copia las preguntas). Limita el formulario a usuarios de Educacyl y activa «Registrar nombre». 2) Pásalo al alumnado. 3) En Forms, «Abrir en Excel», descarga el archivo e impórtalo aquí: rellena la ficha y la familia de cada alumno.</p>
    <div class="fila" style="flex-wrap:wrap"><span class="small muted">Para Forms:</span><button class="btn mini sec no" data-act="cuestWord" data-e="ESO">📄 ESO</button><button class="btn mini sec no" data-act="cuestWord" data-e="BACH">📄 Bachillerato</button><span class="small muted">Para imprimir:</span><button class="btn mini sec no" data-act="cuestWord" data-e="ESO" data-p="1">🖨️ ESO</button><button class="btn mini sec no" data-act="cuestWord" data-e="BACH" data-p="1">🖨️ Bachillerato</button><button class="btn mini no" data-act="cuestImportar">⬆ Importar respuestas (Excel)</button></div></div>`;
}

function vResumen() {
  const g = X.grupoTutoria(); if (!g) return X.cabecera('Cuestionario', '', '#tutoria') + '<div class="card vacio">Sin grupo de tutoría.</div>';
  const al = X.alumnosDe(g.id), cs = al.map(a => ({ a, c: M.get('tut_cuest', a.id) })).filter(x => x.c);
  const etapa = cs[0]?.c.etapa || 'ESO', qs = preguntas(etapa);
  const sinResp = al.filter(a => !M.get('tut_cuest', a.id));
  const cuenta = q => q.ops.map(o => ({ label: o.length > 34 ? o.slice(0, 33) + '…' : o, v: cs.filter(x => (q.tipo === 'varias' ? lista(x.c.resp[q.id]) : [String(x.c.resp[q.id] || '')]).includes(o)).length, tip: o }));
  const graf = q => { const it = cuenta(q); return `<div><h3>${X.h(q.t.replace(/\s*\(puedes marcar varias\)/, ''))}</h3>${G.barrasH({ items: it.map(x => ({ ...x, tip: `${x.tip}: ${x.v} de ${cs.length}` })), max: Math.max(cs.length, 1), dec: 0, titulo: q.t })}${G.tablaDatos(['Respuesta', 'Alumnos'], it.map(x => [x.tip, x.v]))}</div>`; };
  const claves = ['vive', 'rend', 'prep', 'estudio', 'probl', 'tareas', 'estud', 'lugar', 'disp', 'red', 'pant', 'despues', 'pau'];
  const orden = qs.find(q => q.id === 'profe'), rk = orden ? orden.ops.map(o => ({ o, m: (() => { const ps = cs.map(x => lista(x.c.resp.profe).indexOf(o) + 1).filter(p => p > 0); return ps.length ? ps.reduce((s, p) => s + p, 0) / ps.length : null; })() })).filter(x => x.m != null).sort((a, b) => a.m - b.m) : [];
  const tener = cs.filter(x => x.c.resp.salud || x.c.resp.info || x.c.resp.circ);
  const preoc = cs.filter(x => x.c.resp.preoc);
  const alerta = cs.filter(x => x.c.resp.red === 'No' || lista(x.c.resp.disp).includes('Ninguno') || lista(x.c.resp.disp).includes('Solo el móvil') || x.c.resp.lugar === 'En otro sitio');
  const chip = a => `<span class="chip enlace" data-href="tutalumno/${encodeURIComponent(a.id)}">${X.h(X.nombreAl(a))}</span>`;
  return X.cabecera(`📝 Cuestionario inicial · ${X.h(g.nombre)}`, '', '#tutoria') + `
    <div class="card"><div class="rejilla kpis"><div><b>${cs.length} de ${al.length}</b><span>han respondido</span></div><div><b>${tener.length}</b><span>con información a tener en cuenta</span></div><div><b>${alerta.length}</b><span>con dificultades de medios o sitio</span></div></div>
      ${sinResp.length ? `<p class="small"><b>Sin responder:</b> ${sinResp.map(a => chip(a)).join(' ')}</p>` : ''}</div>
    ${tener.length ? `<div class="card"><h2>⚠️ Para tener en cuenta (confidencial)</h2><ul class="lista">${tener.map(x => `<li><span class="nom">${chip(x.a)}<div class="small">${[x.c.resp.salud ? '🩺 ' + X.h(x.c.resp.salud) : '', x.c.resp.info ? '⚖️ ' + X.h(x.c.resp.info) : '', x.c.resp.circ ? '👪 ' + X.h(x.c.resp.circ) : ''].filter(Boolean).join('<br>')}</div></span></li>`).join('')}</ul></div>` : ''}
    ${alerta.length ? `<div class="card"><h2>💻 Medios y sitio de estudio</h2><p class="small">Sin internet, sin dispositivo, solo con el móvil o sin sitio fijo para estudiar: ${alerta.map(x => chip(x.a)).join(' ')}</p></div>` : ''}
    <div class="card"><h2>📊 Respuestas del grupo</h2><div class="rejilla graf2">${claves.map(k => qs.find(q => q.id === k)).filter(q => q?.ops).map(graf).join('')}</div></div>
    ${rk.length ? `<div class="card"><h2>👩‍🏫 Lo que más valoran en un profesor/a</h2><ol class="small">${rk.map(x => `<li>${X.h(x.o)} <span class="muted">(puesto medio ${x.m.toFixed(1).replace('.', ',')})</span></li>`).join('')}</ol></div>` : ''}
    ${preoc.length ? `<div class="card"><h2>💬 Lo que les preocupa del curso</h2><ul class="lista">${preoc.map(x => `<li><span class="nom">${chip(x.a)}<div class="small">${X.h(x.c.resp.preoc)}</div></span></li>`).join('')}</ul></div>` : ''}`;
}

const ACCIONES = { cuestWord({ e, p }) { return descargarWord(e, p === "1"); }, cuestImportar: importar };
