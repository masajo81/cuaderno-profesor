// Lee el calendario escolar de un PDF de la Junta de Castilla y León y propone las fechas.
// Formatos: «Calendario escolar aaaa-aaaa» de educa.jcyl.es (Resumen de eventos: dd/mm/aaaa …)
// y, como respaldo, el texto de la Orden del BOCYL (fechas escritas: «15 de septiembre de 2026»).
// Todo se lee en este dispositivo con pdf.js (js/vendor/pdfjs, Apache 2.0): el archivo no sale del navegador.
// El resultado nunca se guarda solo: abre el editor del calendario para revisarlo.

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const sinTildes = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const iso = (d, m, a) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const dmyIso = t => { const m = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? iso(m[1], m[2], m[3]) : null; };
const sumar = (f, d) => { const x = new Date(f + 'T12:00:00'); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };

// Texto del PDF, una línea por renglón
export async function textoPdf(file) {
  const pdfjs = await import('./vendor/pdfjs/pdf.min.js');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.js', import.meta.url).href;
  const tarea = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }), doc = await tarea.promise;
  let t = '';
  for (let p = 1; p <= doc.numPages; p++) {
    const c = await (await doc.getPage(p)).getTextContent();
    let y = null;
    for (const it of c.items) {
      const yy = Math.round(it.transform?.[5] ?? 0);
      if (y != null && Math.abs(yy - y) > 3 && !t.endsWith('\n')) t += '\n';
      else if (t && !t.endsWith('\n') && !t.endsWith(' ')) t += ' ';
      t += it.str; y = yy;
      if (it.hasEOL) t += '\n';
    }
    t += '\n';
  }
  await tarea.destroy();
  return t.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n');
}

// Eventos del «Resumen de eventos»: [{ini, fin, titulo, items: [texto de cada guion]}]
function eventosResumen(t) {
  const ev = [];
  for (const l of t.split('\n')) {
    const m = l.match(/^(\d{2}\/\d{2}\/\d{4})(?:\s*[-–]\s*(\d{2}\/\d{2}\/\d{4}))?\s*(.*)$/);
    if (m) { ev.push({ ini: dmyIso(m[1]), fin: m[2] ? dmyIso(m[2]) : null, titulo: m[3].trim(), items: [] }); continue; }
    const e = ev.at(-1); if (!e || /^(NOTAS|P[aá]gina \d)/i.test(l)) { if (/^NOTAS/i.test(l)) break; continue; }
    if (/^-\s*/.test(l)) e.items.push(l.replace(/^-\s*/, ''));
    else if (e.items.length) e.items[e.items.length - 1] += ' ' + l;
    else if (!e.titulo) e.titulo = l;
  }
  return ev;
}

const ES_ESO = s => /^educacion secundaria obligatoria/.test(sinTildes(s));
const ES_BACH = s => /^bachillerato en regimen(es)? ordinario/.test(sinTildes(s));
const ES_B1 = s => /^primer curso de bachillerato/.test(sinTildes(s));
const ES_B2 = s => /^segundo curso de bachillerato/.test(sinTildes(s));

function desdeEventos(ev) {
  const r = { fin: {}, noLectivos: [], avisos: [] };
  for (const e of ev) {
    const tt = sinTildes(e.titulo);
    if (/^inicio de curso/.test(tt)) { if (!r.inicio && e.items.some(s => ES_ESO(s) || ES_BACH(s))) r.inicio = e.ini; }
    else if (/^fin de curso/.test(tt)) {
      if (e.items.some(ES_ESO)) r.fin.ESO = e.ini;
      if (e.items.some(ES_B1)) r.fin.BACH1 = e.ini;
      if (e.items.some(ES_B2)) r.fin.BACH2 = e.ini;
    } else if (e.titulo) r.noLectivos.push(e.fin && e.fin !== e.ini ? [e.ini, e.titulo, e.fin] : [e.ini, e.titulo]);
  }
  return r;
}

// Respaldo: texto de la Orden. Cambia «15 de septiembre de 2026» o «15 de septiembre» por dd/mm/aaaa
// (sin año: septiembre-diciembre es el primer año del curso y enero-agosto el segundo) y busca por frases.
function desdeOrden(t) {
  const plano = sinTildes(t).replace(/\s+/g, ' ');
  const am = plano.match(/curso (?:escolar |academico )?(20\d\d)[-/](?:20)?(\d\d)/);
  const a0 = am ? Number(am[1]) : null;
  // «el 6 y el 8 de diciembre», «28 y 29 de febrero», «6, 7 y 8 de diciembre» → cada día con su mes
  const MES = MESES.join('|');
  const listas = plano.replace(new RegExp(`(\\d{1,2})((?:\\s*,\\s*(?:el\\s+)?\\d{1,2})*)\\s+y\\s+(?:el\\s+)?(\\d{1,2}) de (${MES})`, 'g'),
    (x, a, medio, b, mes) => [a, ...(medio.match(/\d{1,2}/g) || []), b].map(d => `${d} de ${mes}`).join(', '));
  const conFechas = listas.replace(new RegExp(`(\\d{1,2})(?: de)? (${MES})(?: de (\\d{4}))?`, 'g'), (x, d, mes, a) => {
    const m = MESES.indexOf(mes) + 1, y = a ? Number(a) : a0 != null ? (m >= 8 ? a0 : a0 + 1) : null;
    return y ? `${d.padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}` : x;
  });
  const frases = conFechas.split(/(?<=[.;])\s+(?=[a-z0-9(])/);
  const fechas = s => [...s.matchAll(/\d{2}\/\d{2}\/\d{4}/g)].map(x => dmyIso(x[0]));
  const r = { fin: {}, noLectivos: [], avisos: ['Leído del texto de la Orden: revisa cada fecha con cuidado.'] };
  for (const s of frases) {
    const f = fechas(s); if (!f.length) continue;
    if (/comenzar|inicio|iniciar/.test(s) && /secundaria obligatoria|bachillerato/.test(s) && !r.inicio) r.inicio = f[0];
    if (/finalizar|terminar|fin de/.test(s)) {
      if (/segundo (curso )?de bachillerato/.test(s)) r.fin.BACH2 ||= f[0];
      else if (/primer (curso )?de bachillerato/.test(s)) r.fin.BACH1 ||= f[0];
      else if (/secundaria obligatoria/.test(s)) r.fin.ESO ||= f[0];
    }
    for (const [clave, nom] of [['navidad', 'Vacaciones de Navidad'], ['semana santa', 'Vacaciones de Semana Santa'], ['carnaval', 'Fiestas de Carnaval']])
      if (s.includes(clave) && f.length >= 2 && !r.noLectivos.some(x => x[1] === nom)) r.noLectivos.push([f[0], nom, f[1]]);
    if (/festiv|no lectiv|fiesta/.test(s) && !/navidad|semana santa|carnaval/.test(s)) for (const x of f) if (!r.noLectivos.some(y => y[0] === x)) r.noLectivos.push([x, /festiv|fiesta/.test(s) ? 'Festivo' : 'No lectivo']);
  }
  return r;
}

// Propuesta de calendario a partir del PDF
export async function leerCalendarioPdf(file) { return deTexto(await textoPdf(file), file.name); }
// Igual, a partir del texto ya extraído (lo usan las pruebas)
export function deTexto(t, nombre = '') {
  if (!/\d/.test(t)) throw new Error('El PDF no tiene texto (¿es una imagen escaneada?).');
  const ev = eventosResumen(t);
  const r = ev.length >= 5 ? desdeEventos(ev) : desdeOrden(t);
  r.noLectivos.sort((a, b) => a[0].localeCompare(b[0]));
  // trimestres deducidos de las vacaciones
  const vac = re => r.noLectivos.find(x => x[2] && re.test(sinTildes(x[1])));
  const nav = vac(/navidad/), ss = vac(/semana santa|pascua/);
  if (r.inicio && nav && ss && r.fin.ESO) r.trim = [{ n: 1, ini: r.inicio, fin: sumar(nav[0], -1) }, { n: 2, ini: sumar(nav[2], 1), fin: sumar(ss[0], -1) }, { n: 3, ini: sumar(ss[2], 1), fin: r.fin.ESO }];
  else r.avisos.push('No encuentro Navidad y Semana Santa: revisa las fechas de los trimestres.');
  const falta = [['inicio', r.inicio], ['fin de ESO', r.fin.ESO], ['fin de 1.º Bach', r.fin.BACH1], ['fin de 2.º Bach', r.fin.BACH2]].filter(x => !x[1]).map(x => x[0]);
  if (falta.length) r.avisos.push('No encuentro: ' + falta.join(', ') + '.');
  const am = t.match(/(20\d\d)\s*[-/]\s*(20\d\d)/);
  r.fuente = `Calendario escolar ${am ? am[1] + '-' + am[2] : ''} de la Junta (PDF: ${nombre})`.replace('  ', ' ');
  r.encontrados = (r.inicio ? 1 : 0) + Object.keys(r.fin).length + r.noLectivos.length;
  return r;
}
