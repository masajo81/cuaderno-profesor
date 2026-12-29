// Importa el horario desde config/horario_AAAA-AA.json.
// Los id son fijos (curso:clave) para que importar en PC y móvil no duplique nada.
import { put, get, all, S } from './model.js';

const COLORES = { GEH: '#2f7d5b', HMC: '#b4532a', HART: '#6a4fb3' };
const PALETA = ['#2f7d5b', '#b4532a', '#6a4fb3', '#1f6fa8', '#a83261', '#8a6d1f', '#2a8a8a'];

export function importarHorario(cfg) {
  if (!cfg?.curso_escolar || !cfg.horario) throw new Error('El archivo de horario no tiene el formato esperado.');
  const c = cfg.curso_escolar;
  const k = x => `${c}:${x}`;
  const conservar = (col, id, extra) => ({ ...(get(col, id) || {}), ...extra, id });

  const prev = get('cursos', c) || {};   // lo que el archivo no trae (centro, fechas) se conserva
  put('cursos', conservar('cursos', c, { nombre: c, centro: cfg.centro || prev.centro || '', inicio: cfg.inicio_curso || prev.inicio || '', fin: cfg.fin_curso || prev.fin || '', franjas: cfg.franjas,
    ...(cfg.pesos_de_serie === false ? { pesosDeSerie: false } : {}) }), { silencioso: true });

  let i = 0;
  for (const [cod, m] of Object.entries(cfg.materias || {}))
    put('materias', conservar('materias', k(cod), { curso: c, codigo: cod, nombre: m.nombre, etapa: m.etapa, nivel: m.curso, decreto: m.decreto, horas: m.horas_semana, color: COLORES[cod] || PALETA[i++ % PALETA.length] }), { silencioso: true });

  const grupos = new Set(Object.values(cfg.clases || {}).flatMap(x => x.grupos));
  for (const g of grupos)
    put('grupos', conservar('grupos', k(g), { curso: c, nombre: g, tutoria: g === cfg.tutoria }), { silencioso: true });

  for (const [cod, cl] of Object.entries(cfg.clases || {})) {
    const m = cfg.materias[cl.materia];
    put('clases', conservar('clases', k(cod), {
      curso: c, codigo: cod, materia: k(cl.materia), grupos: cl.grupos.map(k), aula: cl.aula,
      nombre: `${m?.nombre || cl.materia} · ${cl.grupos.join(' + ')}`, corto: `${cl.materia === 'GEH' ? 'GeH' : cl.materia === 'HART' ? 'Arte' : cl.materia} ${cl.grupos.map(g => g.replace(/º (ESO|Bach) /, 'º ')).join('+')}`
    }), { silencioso: true });
  }

  // Hora lectiva de tutoría (ESO): si el horario trae una hora de tutoría con el grupo, se crea su clase sola
  const esTutLectiva = (cod, nom) => /^TUT(ORIA)?(-GRUPO|-ALUMNOS|-LECTIVA)?$/i.test(cod || '') || (/tutor[ií]a/i.test(nom || '') && !/padres|familias|reuni|atenci/i.test(nom || ''));
  let tutClase = null;
  if (cfg.tutoria) {
    const hay = Object.values(cfg.horario).some(l => l.some(e => e.otra && esTutLectiva(e.otra, cfg.otras?.[e.otra]?.nombre)));
    if (hay) {
      const gid = k(cfg.tutoria);
      if (!get('grupos', gid)) put('grupos', { id: gid, curso: c, nombre: cfg.tutoria, tutoria: true }, { silencioso: true });
      put('materias', conservar('materias', k('TUT'), { curso: c, codigo: 'TUT', nombre: 'Tutoría', etapa: /Bach/i.test(cfg.tutoria) ? 'Bachillerato' : 'ESO', horas: 1, color: '#8a6d1f' }), { silencioso: true });
      tutClase = k('TUT-' + cfg.tutoria.replace(/\s+/g, ''));
      put('clases', conservar('clases', tutClase, { curso: c, codigo: 'TUT-' + cfg.tutoria.replace(/\s+/g, ''), materia: k('TUT'), grupos: [gid], tutoriaLectiva: true, aula: '',
        nombre: `Tutoría · ${cfg.tutoria}`, corto: `Tutoría ${cfg.tutoria.replace(/º (ESO|Bach) /, 'º ')}` }), { silencioso: true });
    }
  }
  // horario: se reemplaza el del curso por completo
  const nuevos = new Set();
  for (const [dia, lista] of Object.entries(cfg.horario))
    for (const e of lista) {
      const id = k(`${dia}:${e.franja}`); nuevos.add(id);
      put('horario', {
        id, curso: c, dia, franja: e.franja, aula: e.aula || '',
        ...(e.clase ? { tipo: 'clase', clase: k(e.clase) } : tutClase && esTutLectiva(e.otra, cfg.otras?.[e.otra]?.nombre) ? { tipo: 'clase', clase: tutClase } : { tipo: 'otra', otra: e.otra, nombre: cfg.otras?.[e.otra]?.nombre || e.otra })
      }, { silencioso: true });
    }
  for (const h of all('horario', h => h.curso === c && !nuevos.has(h.id))) S.col.horario[h.id] = { id: h.id, del: true, mod: Date.now() };
  return c;
}

// ---------- alumnado ficticio para pruebas ----------
const NOMBRES = ['Lucía', 'Hugo', 'Martina', 'Mateo', 'Sofía', 'Leo', 'Valeria', 'Pablo', 'Julia', 'Daniel', 'Paula', 'Álvaro', 'Carla', 'Marcos', 'Noa', 'Adrián', 'Elena', 'Diego', 'Alba', 'Mario', 'Irene', 'Javier', 'Nerea', 'Sergio', 'Claudia', 'Iván', 'Lara', 'Rubén', 'Aitana', 'Gonzalo'];
const APELLIDOS = ['García', 'Martín', 'López', 'Sánchez', 'Pérez', 'Gómez', 'Fernández', 'Díez', 'Herrero', 'Calvo', 'Pastor', 'Velasco', 'Cuesta', 'Arranz', 'Sanz', 'Rodrigo', 'Gallego', 'Benito', 'Rubio', 'Prieto', 'Alonso', 'Andrés', 'Hernández', 'Merino'];
export function alumnadoFicticio(grupoId, n = 24) {
  const r = a => a[Math.floor(Math.random() * a.length)];
  for (let i = 0; i < n; i++)
    put('alumnos', { grupo: grupoId, nombre: r(NOMBRES), apellidos: `${r(APELLIDOS)} ${r(APELLIDOS)}`, ficticio: true }, { silencioso: true });
}
