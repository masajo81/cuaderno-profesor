// Lee un acta de reunión en Word (.docx) y saca: número, fecha, horas, lugar, asistentes, ausentes,
// orden del día (puntos numerados), desarrollo de cada punto, acuerdos y ruegos y preguntas.
// Pensado para el modelo del Departamento de Geografía e Historia, pero tolera otros parecidos.
import { leerZip } from './evaluacion.js';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const sinTilde = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const hhmm = (h, m) => `${String(h).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}`;

// Párrafos en orden, sin duplicar los cuadros de texto (Word guarda una copia «Fallback»)
function parrafos(doc) {
  const out = [];
  for (const p of doc.getElementsByTagNameNS(W, 'p')) {
    let a = p.parentNode, fuera = false;
    while (a && a.nodeType === 1) { if (a.localName === 'Fallback') { fuera = true; break; } a = a.parentNode; }
    if (fuera) continue;
    const t = [...p.getElementsByTagNameNS(W, 't')].filter(t => { let q = t.parentNode; while (q && !(q.localName === 'p' && q.namespaceURI === W)) q = q.parentNode; return q === p; })
      .map(t => t.textContent).join('').replace(/\s+/g, ' ').trim();
    const ppr = [...p.childNodes].find(n => n.localName === 'pPr');
    const lista = !!ppr && [...ppr.childNodes].some(n => n.localName === 'numPr');
    out.push({ t, lista });
  }
  return out;
}

const FIN = /sin m[aá]s asuntos|se levanta la sesi[oó]n|se da por (finalizada|concluida)/i;
const NUM = /^\s*(\d{1,2}|[IVX]{1,4})\s*[.)º°ª:-]\s*/;
const ACUERDO = /\b(se acuerda|se aprueba|queda aprobad|se decide|se adopta|acuerdo|se establece|se fija|se determina)/i;
const RUEGOS = /ruegos y preguntas/i;

export async function leerActaReunion(file) {
  const z = await leerZip(await file.arrayBuffer());
  if (!z['word/document.xml']) throw new Error('No es un documento de Word (.docx).');
  const doc = new DOMParser().parseFromString(await z['word/document.xml'](), 'application/xml');
  const ps = parrafos(doc), todo = ps.map(p => p.t).join('\n');
  const r = { tipo: 'otra' };

  // tipo de reunión
  if (/departamento/i.test(todo.slice(0, 1500))) r.tipo = 'depto';
  else if (/tutores/i.test(todo.slice(0, 1500))) r.tipo = 'tutores';
  else if (/coordinaci[oó]n pedag|\bCCP\b/i.test(todo.slice(0, 1500))) r.tipo = 'ccp';
  else if (/claustro/i.test(todo.slice(0, 1500))) r.tipo = 'claustro';
  else if (/equipo docente|sesi[oó]n de evaluaci/i.test(todo.slice(0, 1500))) r.tipo = 'equipo';

  const mN = todo.match(/ACTA\s*[–—-]?\s*N\.?\s*[º°o]?\s*\.?\s*(\d+)/i); if (mN) r.numero = mN[1];

  // párrafo de apertura: «En Valladolid, siendo las 9 horas del martes, 2 de septiembre de 2024, se reúne…»
  const iAp = ps.findIndex(p => /se re[uú]ne|siendo las|se reunen|se reúnen/i.test(p.t) && /\d/.test(p.t));
  const ap = iAp >= 0 ? ps[iAp].t : todo;
  const mF = sinTilde(ap).match(/(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+(?:de|del)\s+(\d{4})/)
    || sinTilde(todo).match(/(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+(?:de|del)\s+(\d{4})/);
  if (mF) r.fecha = `${mF[3]}-${String(MESES.indexOf(mF[2] === 'setiembre' ? 'septiembre' : mF[2]) + 1).padStart(2, '0')}-${mF[1].padStart(2, '0')}`;
  else { const m2 = ap.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/); if (m2) r.fecha = `${m2[3]}-${m2[2].padStart(2, '0')}-${m2[1].padStart(2, '0')}`; }
  const mH = ap.match(/las\s+(\d{1,2})(?:\s*[:.,h]\s*(\d{2}))?\s*(?:h\b|horas|h\.)/i) || ap.match(/las\s+(\d{1,2})[:.](\d{2})/);
  if (mH) r.hora = hhmm(mH[1], mH[2]);
  const mL = ap.match(/\ben (?:el|la|los)\s+((?:aula|sala|despacho|seminario|departamento|biblioteca|sal[oó]n|laboratorio)[^,.;]*)/i); if (mL) r.lugar = mL[1].split(/\s+(?:con|para|siendo|y se|se re[uú]n)\b/i)[0].trim();
  else if (/teams|videoconferencia|en l[ií]nea|telem[aá]tica/i.test(ap)) r.lugar = 'Telemática (Teams)';

  // asistentes y ausentes: lista «al margen» o en línea («Asistentes: A, B…»)
  const bloque = re => {
    const i = ps.findIndex(p => re.test(p.t)); if (i < 0) return '';
    const enLinea = ps[i].t.replace(re, '').replace(/^[\s:.-]+/, '').trim(); if (enLinea.length > 3) return enLinea;
    const nombres = [];
    for (let j = i + 1; j < ps.length && j < i + 40; j++) {
      const t = ps[j].t;
      if (!t) { if (nombres.length) break; continue; }
      if (/^(fdo|el jefe|la jefa|jefe|jefa|secretari|ausentes|excusa|no asisten|departamento|acta|en valladolid)/i.test(t) || t.length > 70) break;
      nombres.push(t.replace(/[,;.]$/, ''));
    }
    return nombres.join(', ');
  };
  r.asistentes = bloque(/^\s*(asistentes|asisten|miembros asistentes|relaci[oó]n de asistentes)\b/i);
  r.ausentes = bloque(/^\s*(ausentes|no asisten|excusan( su asistencia)?|excusados)\b/i);

  // orden del día y desarrollo
  const iOD = ps.findIndex((p, i) => i >= Math.max(iAp, 0) && /orden del d[ií]a/i.test(p.t));
  let iFin = ps.findIndex((p, i) => i > iOD && FIN.test(p.t)); if (iFin < 0) iFin = ps.length;
  const mFin = iFin < ps.length ? ps[iFin].t.match(/a las\s+(\d{1,2})(?:\s*[:.,h]\s*(\d{2}))?/i) : null; if (mFin) r.horaFin = hhmm(mFin[1], mFin[2]);
  const cuerpo = ps.slice(iOD + 1, iFin).filter(p => p.t);
  const conLista = cuerpo.some(p => p.lista);
  const esPunto = p => conLista ? p.lista : NUM.test(p.t);
  const puntos = [];
  // a veces el orden del día va primero enumerado y luego se repite punto por punto: se agrupan por el texto
  for (const p of cuerpo) {
    if (esPunto(p)) puntos.push({ t: p.t.replace(NUM, '').trim(), des: [] });
    else if (puntos.length) puntos[puntos.length - 1].des.push(p.t);
    else (r._previo ||= []).push(p.t);
  }
  const titulo = t => { if (t.length <= 140) return t.replace(/[.:]$/, ''); const s = t.match(/^.{20,140}?[.:](\s|$)/); return (s ? s[0] : t.slice(0, 137) + '…').trim().replace(/[.:]$/, ''); };
  r.orden = puntos.map(p => titulo(p.t)).join('\n');
  r.desarrollo = puntos.map((p, i) => {
    const resto = p.t.length > 140 ? p.t.slice(titulo(p.t).length).replace(/^[.:]\s*/, '') : '';
    const txt = [resto, ...p.des].filter(Boolean).join('\n');
    return txt ? `${i + 1}. ${titulo(p.t)}\n${txt}` : '';
  }).filter(Boolean).join('\n\n');
  const frases = puntos.flatMap(p => [p.t, ...p.des]).flatMap(t => t.split(/(?<=[.;])\s+(?=[A-ZÁÉÍÓÚÑ])/)).map(s => s.trim()).filter(s => ACUERDO.test(s));
  r.acuerdos = [...new Set(frases)].join('\n');
  const ru = puntos.find(p => RUEGOS.test(p.t)); if (ru && ru.des.length) r.observaciones = 'Ruegos y preguntas: ' + ru.des.join(' ');
  delete r._previo;
  return r;
}
