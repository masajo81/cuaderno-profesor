// Estado compartido de la sesión. Para cambiarlo desde otro módulo, usar los set….

export const VERSION = '0.31.4 · Plan de pendientes autorrellenado';
export const ocultoRev = () => !!revision?.ocultar;
export let cursoId = null;
export const setCurso = v => { cursoId = v; };
export let fechaVista = new Date();
export const setFechaVista = v => { fechaVista = v; };
export let ajustes = { bloqueoMin: 10 };
export const setAjustes = v => { ajustes = v; };
export let revision = null;
export const setRevision = v => { revision = v; };   // modo revisión: { ocultar }
export let tabClase = 'diario';
export const setTabClase = v => { tabClase = v; };
