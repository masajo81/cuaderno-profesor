// Plantillas de texto reutilizables: órdenes del día y mensajes a familias.
// Las de serie no se guardan; las propias van a la colección «plantillas» (cifrada con el resto).
import * as M from './model.js';

const DE_SERIE = {
  orden: [
    { nombre: 'Tutores con Jefatura de Estudios', texto: 'Lectura y aprobación del acta anterior\nSeguimiento del absentismo del grupo\nConvivencia: incidencias y medidas\nActividades del Plan de Acción Tutorial\nPreparación de las sesiones de evaluación\nRuegos y preguntas' },
    { nombre: 'Departamento de Geografía e Historia', texto: 'Lectura y aprobación del acta anterior\nSeguimiento de las programaciones didácticas\nResultados de la evaluación y propuestas de mejora\nActividades complementarias y extraescolares\nAlumnado con materias pendientes\nRuegos y preguntas' },
    { nombre: 'Departamento: análisis de resultados', texto: 'Lectura y aprobación del acta anterior\nAnálisis de los resultados de la evaluación por grupos y materias\nGrado de cumplimiento de la programación\nPropuestas de mejora\nRuegos y preguntas' }
  ],
  mensaje: [
    { nombre: 'Convocatoria a la reunión inicial de familias', asunto: 'Reunión inicial de familias', texto: 'Estimadas familias:\n\nLes convoco a la reunión inicial de tutoría el día [fecha] a las [hora] en [lugar].\n\nTrataremos el funcionamiento del curso, la evaluación, la convivencia y el Plan de Acción Tutorial.\n\nUn saludo,\n[tutor/a]' },
    { nombre: 'Aviso de faltas de asistencia', asunto: 'Faltas de asistencia', texto: 'Estimada familia:\n\nLe informo de que su hijo/a acumula varias faltas de asistencia sin justificar. Le ruego que las justifique en Stilus o se ponga en contacto conmigo.\n\nUn saludo,\n[tutor/a]' },
    { nombre: 'Resultados de la evaluación', asunto: 'Resultados de la evaluación', texto: 'Estimada familia:\n\nYa están disponibles en Stilus Familias las calificaciones de la evaluación. Si lo desean, podemos concertar una entrevista.\n\nUn saludo,\n[tutor/a]' },
    { nombre: 'Solicitud de entrevista', asunto: 'Solicitud de entrevista', texto: 'Estimada familia:\n\nMe gustaría mantener una entrevista con ustedes para hablar de la marcha de su hijo/a. ¿Les viene bien el [día] a las [hora]?\n\nUn saludo,\n[tutor/a]' }
  ]
};

export const plantillas = tipo => [...DE_SERIE[tipo].map(p => ({ ...p, serie: true })), ...M.all('plantillas', p => p.tipo === tipo).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))];

const esc = s => String(s ?? '').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

// Selector «Usar plantilla» y botón «Guardar como plantilla» para el campo `campo` (y `asunto`, si lo hay)
const opciones = tipo => `<option value="">📋 Usar plantilla…</option>${plantillas(tipo).map((p, i) => `<option value="${i}">${p.serie ? "" : "★ "}${esc(p.nombre)}</option>`).join("")}`;
export function selector(tipo, campo) {
  return `<span class="plantillas" data-tipo="${tipo}" data-campo="${campo}"><select class="pl-sel" title="Rellena el texto con una plantilla">${opciones(tipo)}</select>
    <button type="button" class="btn mini sec pl-guardar" title="Guarda este texto como plantilla propia">💾 Guardar como plantilla</button></span>`;
}

// Conecta los selectores de un formulario abierto
export function activar(form) {
  form.querySelectorAll('.plantillas').forEach(w => {
    const { tipo, campo } = w.dataset, ta = form.querySelector(`[name="${campo}"]`), as = form.querySelector('[name="asunto"]');
    w.querySelector('.pl-sel').onchange = e => {
      const p = plantillas(tipo)[e.target.value]; if (!p) return;
      if (ta.value.trim() && !confirm('¿Sustituir el texto actual por la plantilla?')) { e.target.value = ''; return; }
      ta.value = p.texto; if (as && p.asunto && !as.value) as.value = p.asunto; e.target.value = '';
    };
    w.querySelector('.pl-guardar').onclick = () => {
      if (!ta.value.trim()) return alert('Escribe primero el texto.');
      const nombre = prompt('Nombre de la plantilla:', as?.value || ''); if (!nombre) return;
      const previa = M.all('plantillas', p => p.tipo === tipo && p.nombre === nombre)[0];
      M.put('plantillas', { ...(previa || {}), tipo, nombre, texto: ta.value, asunto: as?.value || '' });
      w.querySelector(".pl-sel").innerHTML = opciones(tipo);
      alert('Plantilla guardada.');
    };
  });
}
