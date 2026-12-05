'use strict';
/* ===================== DATOS ===================== */
const CLAVE = 'chascomusFrontera_v1', CLAVE_CFG = 'chascomusFrontera_cfg', ANIO = 2031, TOTAL_DIAS = 7;
const NOMBRES = ['Lucía','Mateo','Sofía','Joaquín','Valentina','Tomás','Camila','Bruno','Julieta','Facundo','Martina','Nicolás','Agustina','Santiago','Florencia','Ignacio','Milagros','Lautaro','Abril','Franco','Micaela','Gonzalo','Rocío','Ezequiel','Paula','Matías','Candela','Leandro','Noelia','Damián','Brenda','Emiliano','Ailén','Rodrigo','Carolina','Hernán','Daniela','Maximiliano','Belén','Alejandro'];
const APELLIDOS = ['Gómez','Fernández','Rodríguez','López','Martínez','Pereyra','Sosa','Benítez','Acosta','Ruiz','Molina','Ortiz','Giménez','Romero','Díaz','Herrera','Medina','Castro','Vega','Ríos','Aguirre','Luna','Cabrera','Flores','Domínguez','Navarro','Peralta','Suárez','Ibarra','Quiroga','Maidana','Godoy','Bustos','Paz','Villalba','Echeverría'];
const ORIGENES = [{n:'Lezama',r:0},{n:'Dolores',r:0},{n:'Castelli',r:0},{n:'Pila',r:0},{n:'Chascomús Rural',r:0},{n:'General Belgrano',r:0},{n:'La Plata',r:1},{n:'Mar del Plata',r:1},{n:'Brandsen',r:1},{n:'Berisso',r:1},{n:'Buenos Aires Sur',r:2},{n:'Puerto Norte',r:2}];
const DESTINOS = ['Centro','Barrio Gándara','Laguna','Hospital','Zona Industrial','Barrio Parque Girado','Costanera','Terminal de Ómnibus','Mercado Municipal','Escuela Técnica'];
const MOTIVOS = ['Trabajo','Familiar','Comercio','Turismo','Humanitario','Estudio','Trámite legal','Mudanza','Atención médica'];
const HISTORIA = ['Primer día. Los rumores hablan de una fiebre extraña en el puerto. Nadie sabe cuánto durará esto.','Los diarios ya hablan de “el brote”. Llegan órdenes nuevas desde La Plata: hay zonas bajo sospecha.','Una zona queda bajo bloqueo total. El hospital de Chascomús recibe sus primeros pacientes graves.','Aparecen permisos truchos en el mercado negro. El Ministerio exige papeles especiales.','Los comerciantes amenazan con cortar la ruta. En la radio, el intendente pide calma.','Se rumorea una nueva variante. La gente hace cola desde la madrugada, cansada y asustada.','Última jornada. Lo que decidas hoy quedará en los libros de historia de la ciudad.'];
const TITULARES = [['Chascomús respira: sin casos nuevos graves.','La laguna vuelve a llenarse de mates.'],['Aumentan las consultas en guardia.','Comerciantes piden más flexibilidad.'],['Hospital al límite: faltan camas.','Vecinos hacen cola en las farmacias.'],['COLAPSO: la ciudad se encierra.','Pánico en el centro: supermercados vacíos.']];
const CAMEOS = [];
const zonas = r => ORIGENES.filter(o => o.r === r).map(o => o.n).join(', ');
const NOMBRE_ALERTA = ['','VERDE','AMARILLA','NARANJA','ROJA'];
const INDICADORES = [['contagios','CONTAGIOS',true],['economia','ECONOMÍA',false],['confianza','CONFIANZA',false],['recursosMedicos','RECURSOS MÉDICOS',false],['recursosCuarentena','CUPOS CUARENTENA',false]];

/* ===================== REGLAS SANITARIAS ===================== */
const maxTest = d => d >= 5 ? 2 : 3;
const requierePermiso = (m, d) => d >= 4 && (m === 'Turismo' || m === 'Comercio' || (d >= 6 && m === 'Mudanza'));
function reglasDelDia(d) {
  const r = ['Documento de identidad vigente y coherente con el certificado sanitario (mismo DNI).',
    `Test sanitario NEGATIVO con no más de ${maxTest(d)} días de antigüedad.`,
    'Personas con síntomas visibles: ENVIAR A CUARENTENA.'];
  if (d >= 2) r.push(`Procedentes de ${zonas(1)}: CUARENTENA obligatoria.`);
  if (d >= 3) r.push(`Prohibido el ingreso desde ${zonas(2)} (alto riesgo): RECHAZAR.`);
  if (d >= 3) r.push('Casos HUMANITARIOS con problemas sanitarios: cuarentena en lugar de rechazo.');
  if (d >= 4) r.push(`${d >= 6 ? 'Turismo, Comercio y Mudanza' : 'Turismo y Comercio'} exigen PERMISO ESPECIAL.`);
  return r;
}
const metaDia = d => d < 4 ? 60 : 70;
const personasDelDia = d => Math.min(10, 4 + d);

/* ===================== ESTADO GLOBAL ===================== */
let LANG = 'es', E = null, sonido = true, ctxAudio = null, revisados = new Set(), bloqueado = false;
try { const c = JSON.parse(localStorage.getItem(CLAVE_CFG)); sonido = c.sonido !== false; LANG = c.lang || 'es'; } catch (e) {}
const L = (es, en) => LANG === 'en' ? en : es;
const EN = {
'NUEVA PARTIDA':'NEW GAME','CONTINUAR':'CONTINUE','CÓMO JUGAR':'HOW TO PLAY','CONFIGURACIÓN':'SETTINGS','REGLAMENTO':'RULEBOOK','MENÚ':'MENU','PERMITIR INGRESO':'ALLOW ENTRY','ENVIAR A CUARENTENA':'SEND TO QUARANTINE','RECHAZAR INGRESO':'DENY ENTRY',
'La frontera no perdona errores.':'The border forgives no mistakes.','PUESTO DE CONTROL Nº 1 · RUTA 2 · ACCESO A CHASCOMÚS':'CHECKPOINT Nº 1 · ROUTE 2 · CHASCOMÚS ENTRANCE',
'Marzo de 2031. Un virus desconocido avanza por la provincia. El gobierno cierra los accesos a Chascomús y te asigna una garita, un sello y un reglamento que cambia cada mañana. Cada persona que llega es una decisión. Cada decisión tiene un costo.':'March 2031. An unknown virus is spreading across the province. The government seals the Chascomús entrances and gives you a booth, a stamp and a rulebook that changes every morning. Every arrival is a decision. Every decision has a cost. Your son is waiting at home, and the debts do not wait.',
'Proyecto de 7° año · Escuela Técnica':'7th-year project · Technical School','Salud Timmy:':'Timmy health:','Ánimo Timmy:':'Timmy mood:','RULETA RUSA':'RUSSIAN ROULETTE','DESPEDIDO POR EL VICIO':'FIRED FOR GAMBLING','SIN TIMMY':'WITHOUT TIMMY','LA CASA SIEMPRE GANA':'THE HOUSE ALWAYS WINS','NADIE GANA':'NOBODY WINS','FIN':'END','APROBADO':'APPROVED','RECHAZADO':'DENIED','CUARENTENA':'QUARANTINE',
'ENTENDIDO':'GOT IT','CERRAR':'CLOSE','VOLVER AL INICIO':'BACK TO TITLE','REINICIAR PARTIDA':'RESTART GAME','ALTERNAR SONIDO':'TOGGLE SOUND','BORRAR PARTIDA GUARDADA':'DELETE SAVED GAME','SONIDO: SÍ':'SOUND: YES','SONIDO: NO':'SOUND: NO','Sonido:':'Sound:','activado':'on','desactivado':'off',
'REGLAMENTO · JORNADA':'RULEBOOK · DAY','INFORME DE LA JORNADA':'DAY REPORT','JORNADA':'DAY','PERSONA':'PERSON','ALERTA':'ALERT','VERDE':'GREEN','AMARILLA':'YELLOW','NARANJA':'ORANGE','ROJA':'RED',
'CONTAGIOS':'INFECTIONS','ECONOMÍA':'ECONOMY','CONFIANZA':'TRUST','RECURSOS MÉDICOS':'MEDICAL SUPPLIES','CUPOS CUARENTENA':'QUARANTINE SLOTS','INDICADORES':'INDICATORS','BOLETÍN OFICIAL':'OFFICIAL BULLETIN',
'DOCUMENTO DE IDENTIDAD':'ID DOCUMENT','CERTIFICADO SANITARIO':'HEALTH CERTIFICATE','PERMISO DE CIRCULACIÓN':'TRAVEL PERMIT','TEST SANITARIO':'HEALTH TEST','Nombre:':'Name:','Edad:':'Age:','Vence:':'Expires:','Procedencia:':'Origin:','Salud declarada:':'Declared health:','con síntomas':'with symptoms','sin síntomas visibles':'no visible symptoms','sin síntomas':'no symptoms','Tipo:':'Type:','Motivo:':'Reason:','Destino:':'Destination:','Resultado:':'Result:','POSITIVO':'POSITIVE','NEGATIVO':'NEGATIVE','Fecha:':'Date:','(hace ':'(',' día/s)':' day/s ago)',
'Trabajo':'Work','Familiar':'Family','Comercio':'Trade','Turismo':'Tourism','Humanitario':'Humanitarian','Estudio':'Study','Trámite legal':'Legal matter','Mudanza':'Moving','Atención médica':'Medical care','General':'General','Especial':'Special',
'VIAJERO':'TRAVELER','Se presenta:':'Presents as:','Aspecto:':'Appearance:','Temperatura:':'Temperature:','fiebre y tos visibles':'visible fever and cough','dificultad para respirar':'difficulty breathing','sudoración y temblores':'sweating and shaking','tos seca persistente':'persistent dry cough',
'Tocá o arrastrá cada documento':'Tap or drag each document','Clic en un dato para marcar discrepancias.':'Click a field to flag discrepancies.','Consultá el REGLAMENTO si dudás.':'Check the RULEBOOK if unsure.','Comparaste los documentos con las reglas vigentes. Tomá tu decisión.':'You compared the documents with the rules. Make your decision.',
'ingreso permitido':'entry allowed','ingreso rechazado':'entry denied','enviado a cuarentena':'sent to quarantine','Correcto:':'Correct:','Visitante inesperado':'Unexpected visitor','Te desliza un sobre con':'Slides you an envelope with','Aceptaste el sobre de':'You took the envelope from',
'Test positivo':'Positive test','Documento falsificado: el DNI no coincide con el certificado':'Forged document: ID number does not match the certificate','Documento falsificado: la edad no coincide con el certificado':'Forged document: age does not match the certificate','Documento de identidad vencido':'Expired ID','Falta permiso especial':'Special permit missing','Presenta síntomas visibles':'Shows visible symptoms','Procedencia con cuarentena obligatoria':'Origin requires quarantine','Todo en regla':'All in order','Test vencido (más de':'Test too old (over','días)':'days)',' (caso humanitario: cuarentena)':' (humanitarian case: quarantine)','Procede de zona de alto riesgo prohibida':'Comes from a banned high-risk zone',
'Documento de identidad vigente y coherente con el certificado sanitario (mismo DNI).':'Valid ID consistent with the health certificate (same ID number and age).','Test sanitario NEGATIVO con no más de':'NEGATIVE health test no older than',' días de antigüedad.':' days.','Personas con síntomas visibles: ENVIAR A CUARENTENA.':'People with visible symptoms: SEND TO QUARANTINE.','Procedentes de':'Arriving from',': CUARENTENA obligatoria.':': mandatory QUARANTINE.','Prohibido el ingreso desde':'Entry banned from','(alto riesgo): RECHAZAR.':'(high risk): DENY.','Casos HUMANITARIOS con problemas sanitarios: cuarentena en lugar de rechazo.':'HUMANITARIAN cases with health issues: quarantine instead of denial.','exigen PERMISO ESPECIAL.':'require a SPECIAL PERMIT.','Turismo, Comercio y Mudanza':'Tourism, Trade and Moving','Turismo y Comercio':'Tourism and Trade',
'Objetivo: procesar':'Goal: process','personas con al menos':'people with at least','% de aciertos.':'% accuracy.','Nivel de alerta:':'Alert level:','Comienza la jornada':'Starting day','Alerta':'Alert',
'Personas procesadas':'People processed','Aceptadas:':'Allowed:','Aceptadas':'Allowed','Rechazadas:':'Denied:','Rechazadas':'Denied','Enviadas a cuarentena':'Sent to quarantine','Contagios generados':'Infections generated','Variación económica':'Economic change','Variación de confianza':'Trust change','Salario acumulado':'Money','Aciertos':'Accuracy','OBJETIVO NO CUMPLIDO':'GOAL NOT MET','OBJETIVO CUMPLIDO':'GOAL MET','Resultado':'Result','meta':'goal','VER EVALUACIÓN FINAL':'SEE FINAL EVALUATION','CONTINUAR AL DÍA':'CONTINUE TO DAY',
'Procesadas:':'Processed:','En cuarentena:':'In quarantine:','Errores:':'Errors:','Ahorros:':'Money:','Deuda:':'Debt:','Hijo:':'Son:','SIN CUPOS DE CUARENTENA: decidí otra opción.':'NO QUARANTINE SLOTS: pick another option.','CITACIÓN':'CITATION','ADVERTENCIA':'WARNING','MULTA':'FINE',
'COLAPSO SANITARIO':'HEALTH COLLAPSE','CRISIS ECONÓMICA':'ECONOMIC CRISIS','ESTADO DE EMERGENCIA PERMANENTE':'PERMANENT STATE OF EMERGENCY','FRONTERA DESCONTROLADA':'BORDER OUT OF CONTROL','INSPECTOR EJEMPLAR':'MODEL INSPECTOR','GESTIÓN EQUILIBRADA':'BALANCED MANAGEMENT','FAMILIA ROTA':'BROKEN FAMILY','LOS ACREEDORES':'THE LENDERS','INSPECTOR CORRUPTO':'CORRUPT INSPECTOR','FIN:':'END:',
'Contagios':'Infections','Economía':'Economy','Confianza':'Trust','Recursos médicos':'Medical supplies','Cumplimiento de reglas':'Rule compliance','PUNTAJE':'SCORE','MISIÓN SUPERADA':'MISSION PASSED','ABATIDO':'WASTED','Respeto +':'Respect +','El virus ganó esta vez':'The virus won this time'
};
const EN_KEYS = Object.keys(EN).sort((a, b) => b.length - a.length);
const tr = x => LANG !== 'en' ? x : EN_KEYS.reduce((r, k) => r.split(k).join(EN[k]), x);
const $ = s => document.querySelector(s);
const rnd = n => Math.floor(Math.random() * n), az = a => a[rnd(a.length)];
const fechaDe = n => `${String(12 + n).padStart(2, '0')}/03/${ANIO}`;
const nuevoEstado = () => ({ contagios: 5, economia: 70, confianza: 70, recursosMedicos: 80, recursosCuarentena: 60, nivelAlerta: 1,
  diaActual: 1, personasProcesadas: 0, personasAceptadas: 0, personasRechazadas: 0, personasEnCuarentena: 0,
  aciertos: 0, errores: 0, salario: 20, animo: 80, apuestas: 0, vendidos: [], deuda: 300, hijo: 100, corrupcion: 0, comio: false, curo: false, cola: [], idx: 0, eventoEn: -1, eventoHecho: false, dia: {} });
const ajustar = (k, d) => { E[k] = Math.max(0, Math.min(100, E[k] + d)); };
const alertaPara = c => c < 20 ? 1 : c < 45 ? 2 : c < 70 ? 3 : 4;

/* ===================== SONIDO ===================== */
function beep(f = 440, d = .08, t = 'square') {
  if (!sonido) return;
  try { ctxAudio = ctxAudio || new (window.AudioContext || window.webkitAudioContext)();
    const o = ctxAudio.createOscillator(), g = ctxAudio.createGain(); o.type = t; o.frequency.value = f; g.gain.value = .04;
    o.connect(g); g.connect(ctxAudio.destination); o.start(); o.stop(ctxAudio.currentTime + d); } catch (e) {}
}

/* ===================== GUARDADO ===================== */
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(E)); } catch (e) {} };
const hayGuardado = () => { try { return !!localStorage.getItem(CLAVE); } catch (e) { return false; } };
const borrarGuardado = () => { try { localStorage.removeItem(CLAVE); } catch (e) {} };
const guardarConfig = () => { try { localStorage.setItem(CLAVE_CFG, JSON.stringify({ sonido, lang: LANG })); } catch (e) {} };

/* ===================== GENERACIÓN DE PERSONAS ===================== */
function generarPersona(d) {
  const dni = String(10000000 + rnd(35000000));
  const p = { nombre: `${az(NOMBRES)} ${az(APELLIDOS)}`, edad: 18 + rnd(60), dni, dniCert: dni, vence: ANIO + 1 + rnd(8),
    origen: az(ORIGENES), destino: az(DESTINOS), motivo: az(MOTIVOS), sintomas: false, infectado: false,
    res: 'NEGATIVO', hace: rnd(maxTest(d) + 1), permiso: 'General', tono: rnd(4) };
  const r = Math.random(), pPeligro = .12 + .04 * d, pDudoso = .25;
  let a = 'ninguna';
  if (r < pPeligro) a = az(['positivo', 'docFalso', 'vencido', 'positivo', 'edadDistinta']);
  else if (r < pPeligro + pDudoso) a = az(['sintomas', 'testViejo', 'sinPermiso', 'sintomas']);
  if (a === 'sinPermiso' && d < 4) a = 'sintomas';
  if (a === 'sinPermiso') p.motivo = az(['Turismo', 'Comercio']);
  else if (requierePermiso(p.motivo, d)) p.permiso = 'Especial';
  if (a === 'positivo') { p.res = 'POSITIVO'; p.infectado = true; p.sintomas = Math.random() < .5; }
  if (a === 'docFalso') p.dniCert = String(Number(dni) + 1 + rnd(8));
  if (a === 'vencido') p.vence = ANIO - 1 - rnd(3);
  if (a === 'sintomas') { p.sintomas = true; p.infectado = Math.random() < .6; }
  if (a === 'testViejo') p.hace = maxTest(d) + 1 + rnd(3);
  p.edadCert = a === 'edadDistinta' ? p.edad + 2 + rnd(8) : p.edad;
  p.sintTxt = az(['fiebre y tos visibles', 'dificultad para respirar', 'sudoración y temblores', 'tos seca persistente']);
  p.temp = (p.sintomas ? 37.8 + Math.random() * 1.7 : 36 + Math.random() * 1.1).toFixed(1);
  p.pelo = rnd(5); p.ropa = rnd(5); p.gorra = Math.random() < .2; p.barbijo = Math.random() < .5; p.lentes = Math.random() < .25;
  p.anomalia = a;
  if (d >= 2 && Math.random() < .15) p.soborno = 10 + rnd(30);
  const libres = CAMEOS.filter(c => !(E.cameos || []).includes(c.n));
  if (libres.length && Math.random() < .09) {
    const c = az(libres); E.cameos = (E.cameos || []).concat(c.n);
    p.nombre = c.n; p.origen = c.o; p.cameo = c.msg;
    if (a !== 'sinPermiso') { p.motivo = c.m; p.permiso = requierePermiso(c.m, d) ? 'Especial' : 'General'; }
  }
  return p;
}

/* ===================== REGLAS APLICADAS (decisión correcta) ===================== */
function evaluar(p, d) {
  const rech = [], cuar = [], hum = p.motivo === 'Humanitario' && d >= 3;
  const sanitario = (txt) => (hum ? cuar : rech).push(txt + (hum ? ' (caso humanitario: cuarentena)' : ''));
  if (p.dni !== p.dniCert) rech.push('Documento falsificado: el DNI no coincide con el certificado');
  if (p.edad !== p.edadCert) rech.push('Documento falsificado: la edad no coincide con el certificado');
  if (p.vence < ANIO) rech.push('Documento de identidad vencido');
  if (p.res === 'POSITIVO') sanitario('Test positivo');
  if (p.hace > maxTest(d)) sanitario(`Test vencido (más de ${maxTest(d)} días)`);
  if (d >= 3 && p.origen.r >= 2) sanitario('Procede de zona de alto riesgo prohibida');
  if (requierePermiso(p.motivo, d) && p.permiso !== 'Especial') rech.push('Falta permiso especial');
  if (p.sintomas) cuar.push('Presenta síntomas visibles');
  if (d >= 2 && p.origen.r >= 1) cuar.push('Procedencia con cuarentena obligatoria');
  const accion = rech.length ? 'rechazar' : cuar.length ? 'cuarentena' : 'permitir';
  return { accion, motivos: rech.length ? rech : cuar.length ? cuar : ['Todo en regla'] };
}

/* ===================== EVENTOS ALEATORIOS ===================== */
const EVENTOS = [
  { t: 'ALERTA SANITARIA', min: 2, m: 'Se detectó una nueva variante más contagiosa. Los contagios aumentan.', f: () => ajustar('contagios', 4) },
  { t: 'FALTA DE RECURSOS', min: 1, m: 'El hospital solicita asistencia: faltan insumos médicos.', f: () => ajustar('recursosMedicos', -12) },
  { t: 'PRESIÓN POLÍTICA', min: 1, m: 'Se solicita aumentar el ingreso de comerciantes. La economía mejora, la confianza cae.', f: () => { ajustar('economia', 5); ajustar('confianza', -3); } },
  { t: 'DOCUMENTACIÓN SOSPECHOSA', min: 2, m: 'Se detectó una red de falsificaciones. Se refuerzan los controles: consume cupos pero sube la confianza.', f: () => { ajustar('recursosCuarentena', -5); ajustar('confianza', 3); } },
  { t: 'PROTESTA CIUDADANA', min: 1, m: 'La población reclama mayor libertad de circulación.', f: () => { ajustar('confianza', -4); ajustar('economia', -2); } },
  { t: 'AUMENTO REPENTINO DE CONTAGIOS', min: 4, m: 'Aumento repentino de casos en la ciudad. El hospital está al límite.', f: () => { ajustar('contagios', 7); ajustar('recursosMedicos', -5); } },
  { t: 'DONACIÓN DE INSUMOS', min: 1, m: 'Una cooperativa dona barbijos y reactivos al hospital.', f: () => { ajustar('recursosMedicos', 10); ajustar('confianza', 2); } },
  { t: 'CAMPAÑA DE TESTEO MASIVO', min: 2, m: 'Se testea a barrios enteros: bajan los contagios pero se gastan insumos.', f: () => { ajustar('contagios', -3); ajustar('recursosMedicos', -4); } },
  { t: 'FILTRACIÓN A LA PRENSA', min: 2, m: 'Un diario publica datos internos del puesto de control. La gente desconfía.', f: () => ajustar('confianza', -3) },
  { t: 'APOYO PROVINCIAL', min: 3, m: 'La Provincia envía fondos de emergencia para comercios.', f: () => ajustar('economia', 6) },
  { t: 'BROTE EN EL HOSPITAL', min: 3, m: 'Varios trabajadores de la salud se contagiaron.', f: () => { ajustar('recursosMedicos', -10); ajustar('contagios', 3); } },
  { t: 'CORTE DE RUTA', min: 2, m: 'Camioneros bloquean la Ruta 2 reclamando por demoras.', f: () => { ajustar('economia', -4); ajustar('confianza', -1); } },
  { t: 'MENSAJE DEL INTENDENTE', min: 1, m: 'El intendente agradece tu trabajo por cadena local.', f: () => ajustar('confianza', 3) },
  { t: 'CONVOY HUMANITARIO', min: 3, m: 'Llega un convoy con familias evacuadas: se reservan cupos de cuarentena.', f: () => { ajustar('confianza', 2); ajustar('recursosCuarentena', -6); } }
];
function dispararEvento(sigue) {
  const ev = az(EVENTOS.filter(e => e.min <= E.diaActual));
  ev.f(); E.eventoHecho = true; E.nivelAlerta = alertaPara(E.contagios); beep(200, .3, 'sawtooth');
  noticia(`${ev.t}: ${ev.m}`, 'b-ev'); actualizarUI(); guardar();
  modal('⚠ ' + ev.t, `<p>${ev.m}</p>`, [{ t: 'ENTENDIDO', f: sigue }]);
}

/* ===================== INTERFAZ ===================== */
function mostrar(id) { document.querySelectorAll('.pantalla').forEach(p => p.classList.remove('activa')); $('#' + id).classList.add('activa'); }
function modal(titulo, html, botones) {
  $('#modal .caja').classList.toggle('libro', /^(REGLAMENTO|JORNADA)/.test(titulo)); $('#mTitulo').textContent = tr(titulo); $('#mCuerpo').innerHTML = tr(html);
  const c = $('#mBotones'); c.innerHTML = '';
  botones.forEach(b => { const e = document.createElement('button'); e.className = 'btn ' + (b.c || ''); e.textContent = tr(b.t);
    e.onclick = () => { beep(520, .05); cerrarModal(); if (b.f) b.f(); }; c.appendChild(e); });
  $('#modal').classList.remove('oculto'); if (window.Escena3D) window.Escena3D.liberar();
}
const cerrarModal = () => $('#modal').classList.add('oculto');
function noticia(txt, clase) {
  const p = document.createElement('p'); p.className = clase || ''; p.textContent = tr(txt);
  const b = $('#boletin'); b.prepend(p); while (b.children.length > 30) b.lastChild.remove();
}
function construirIndicadores() {
  $('#indicadores').innerHTML = INDICADORES.map(([k, n]) => `<div class="ind"><label>${tr(n)}<b id="v_${k}"></b></label><div class="bar"><i id="b_${k}"></i></div></div>`).join('');
}
function actualizarUI() {
  INDICADORES.forEach(([k, , inv]) => {
    const v = Math.round(E[k]), bueno = inv ? 100 - v : v;
    $('#v_' + k).textContent = v; const b = $('#b_' + k); b.style.width = v + '%';
    b.className = bueno < 30 ? 'rojo' : bueno < 55 ? 'amar' : 'ver';
  });
  $('#hDia').textContent = tr(`JORNADA ${E.diaActual}/${TOTAL_DIAS}`); const mi = 480 + Math.floor(E.idx * 480 / Math.max(1, E.cola.length));
  $('#hFecha').textContent = `${fechaDe(E.diaActual)} · ${String(Math.floor(mi / 60)).padStart(2, '0')}:${String(mi % 60).padStart(2, '0')}`;
  const h = $('#hAlerta'); h.textContent = tr('ALERTA ' + NOMBRE_ALERTA[E.nivelAlerta]) + ' ' + '★'.repeat(E.nivelAlerta); h.className = 'alerta a' + E.nivelAlerta;
  $('#hCola').textContent = tr(`PERSONA ${Math.min(E.idx + 1, E.cola.length)}/${E.cola.length}`);
  $('#bSonido').textContent = tr(sonido ? 'SONIDO: SÍ' : 'SONIDO: NO');
  if (escenaLista) { window.Escena3D.alerta(E.nivelAlerta); window.Escena3D.monitor({ titulo: tr('JORNADA ' + E.diaActual + '/' + TOTAL_DIAS) + ' · ' + tr('ALERTA ' + NOMBRE_ALERTA[E.nivelAlerta]), filas: INDICADORES.map(([k, n, inv]) => [tr(n), E[k], inv]),
    extra: [L('Dinero', 'Money') + ': $' + (E.salario || 0) + '   ' + L('Deuda', 'Debt') + ': $' + E.deuda, L('Salud de Timmy', 'Timmy health') + ': ' + E.hijo + '%   ' + L('Ánimo', 'Mood') + ': ' + (E.animo ?? 80) + '%', L('Procesadas', 'Processed') + ': ' + E.personasProcesadas + '   ' + L('Errores', 'Errors') + ': ' + E.errores] }); }
  $('#contadores').innerHTML = tr(`Procesadas: ${E.personasProcesadas}<br>Aceptadas: ${E.personasAceptadas}<br>Rechazadas: ${E.personasRechazadas}<br>En cuarentena: ${E.personasEnCuarentena}<br>Aciertos: ${E.aciertos} · Errores: ${E.errores}<br>Ahorros: $${E.salario || 0}<br>Deuda: $${E.deuda}<br>Salud Timmy: ${E.hijo}%<br>Ánimo Timmy: ${E.animo ?? 80}%`);;
}
function avatar(p) {
  const piel = ['#d8a77a', '#b98159', '#f0c8a0', '#8d5a3b'][p.tono], pelo = ['#1b1b1b', '#5a3a1e', '#c9a24a', '#8a8a8a', '#7a2a1a'][p.pelo], cara = p.sintomas ? '#c97a6a' : piel;
  return `<svg viewBox="0 0 84 84"><rect x="14" y="52" width="56" height="40" rx="18" fill="${['#2d4a2a', '#6b2f2f', '#2f4a6b', '#6b5a2f', '#4a2f6b'][p.ropa || 0]}"/><circle cx="42" cy="34" r="17" fill="${cara}"/><path d="M25 34a17 17 0 0 1 34 0z" fill="${pelo}"/>${p.gorra ? '<rect x="23" y="17" width="38" height="9" rx="4" fill="#222"/>' : ''}<circle cx="36" cy="36" r="2" fill="#111"/><circle cx="48" cy="36" r="2" fill="#111"/>${p.lentes ? '<rect x="31" y="32" width="10" height="8" fill="none" stroke="#111"/><rect x="43" y="32" width="10" height="8" fill="none" stroke="#111"/>' : ''}${p.barbijo ? '<rect x="30" y="41" width="24" height="12" rx="3" fill="#cfe8ee"/>' : '<rect x="36" y="45" width="12" height="2" fill="#411"/>'}</svg>`;
}
function mostrarPersona() {
  if (E.idx >= E.cola.length) return finDeJornada();
  if (E.idx === E.eventoEn && !E.eventoHecho) return dispararEvento(mostrarPersona);
  const p = E.cola[E.idx]; revisados = new Set(); bloqueado = false;
  if (!escenaLista) construirEscena();
  ponerViajero(p);
  $('#ficha').innerHTML = `<div class="ficha"><div><h2>VIAJERO ${E.idx + 1}/${E.cola.length}</h2><p>Se presenta: ${p.nombre}</p><p>Aspecto: ${p.sintomas ? '<span class="r">' + p.sintTxt + '</span>' : 'sin síntomas visibles'}</p><p>Temperatura: ${p.temp} °C</p>${p.cameo ? '<p class="cameo">★ ' + p.cameo + '</p>' : ''}${p.soborno ? '<p class="cameo">✉ Te desliza un sobre con $' + p.soborno + '</p>' : ''}</div></div>`;
  const docs = [
    ['DOCUMENTO DE IDENTIDAD', `Nombre: ${p.nombre}<br>DNI: ${p.dni}<br>Edad: ${p.edad}<br>Vence: 01/01/${p.vence}`],
    ['CERTIFICADO SANITARIO', `Nombre: ${p.nombre}<br>DNI: ${p.dniCert}<br>Edad: ${p.edadCert}<br>Procedencia: ${p.origen.n}<br>Salud declarada: ${p.sintomas ? 'con síntomas' : 'sin síntomas'}`],
    ['PERMISO DE CIRCULACIÓN', `Tipo: ${p.permiso}<br>Motivo: ${p.motivo}<br>Destino: ${p.destino}`],
    ['TEST SANITARIO', `Resultado: ${p.res === 'POSITIVO' ? '<span class="mal">POSITIVO</span>' : 'NEGATIVO'}<br>Fecha: ${fechaDe(E.diaActual - p.hace)}<br>(hace ${p.hace} día/s)`]
  ];
  window.Escena3D.documentos(docs.map(d => [tr(d[0]), tr(d[1]).replace(/<br>/g, '\n').replace(/<[^>]+>/g, '')]));
  $('#docs').innerHTML = docs.map((d, i) => `<div class="doc abierto" data-i="${i}"><h4>${d[0]}<span>Nº ${1000 + rnd(9000)}</span></h4><div class="cont">${d[1].replace(/: ([^<]+)/g, ': <span class="f">$1</span>')}</div></div>`).join('');
  $('#ficha').innerHTML = tr($('#ficha').innerHTML); $('#docs').innerHTML = tr($('#docs').innerHTML);
  document.querySelectorAll('.doc').forEach(arrastrable);
  if (p.cameo) { noticia('★ Visitante inesperado: ' + p.nombre, 'b-ev'); beep(880, .12); }
  actualizarBotones(); actualizarUI(); guardar();
}
function arrastrable(el) {
  let x0, y0, dx = 0, dy = 0, mov = false;
  el.addEventListener('pointerdown', e => {
    if (e.target.classList.contains('f')) e.target.classList.toggle('marca');
    revisados.add(el.dataset.i); actualizarBotones(); beep(300, .04);
    document.querySelectorAll('.doc').forEach(d => d.style.zIndex = 1); el.style.zIndex = 5;
    if (innerWidth < 860) return;
    mov = true; x0 = e.clientX - dx; y0 = e.clientY - dy; el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', e => { if (!mov) return; dx = e.clientX - x0; dy = e.clientY - y0; el.style.transform = `translate(${dx}px,${dy}px)`; });
  el.addEventListener('pointerup', () => { mov = false; });
}
function citacion(t, m) {
  const c = document.createElement('div'); c.className = 'cita'; c.innerHTML = tr(`<b>CITACIÓN · ${t}</b><br>${m}`);
  document.body.appendChild(c); setTimeout(() => c.remove(), 4500);
}
function actualizarBotones() {
  const ok = !bloqueado && !puertaActiva; if (escenaLista) window.Escena3D.puerta(puertaActiva);
  document.querySelectorAll('.acciones .btn').forEach(b => b.disabled = !ok);
  $('#ayuda').textContent = L('Compará los documentos con el reglamento. Teclas: WASD moverte, flechas o arrastrar para mirar, E interactuar, 1/2/3 sellar.', 'Compare the documents with the rulebook. Keys: WASD move, arrows or drag to look, E interact, 1/2/3 stamp.');
}
function mostrarReglas(sigue) {
  const d = E.diaActual;
  modal(`JORNADA ${d} · ${fechaDe(d)}`, `<p class="hist">${HISTORIA[d - 1]}</p><p>Nivel de alerta: <b class="a${E.nivelAlerta}">${NOMBRE_ALERTA[E.nivelAlerta]}</b></p><p>Objetivo: procesar ${E.cola.length} personas con al menos ${metaDia(d)}% de aciertos.</p><ul>${reglasDelDia(d).map(r => `<li>${r}</li>`).join('')}</ul>`, [{ t: 'ENTENDIDO', f: sigue }]);
}

/* ===================== DECISIONES ===================== */
const TXT_ACCION = { permitir: 'ingreso permitido', rechazar: 'ingreso rechazado', cuarentena: 'enviado a cuarentena' };
function decidir(acc) {
  if (bloqueado || puertaActiva) return;
  const p = E.cola[E.idx], d = E.diaActual, ev = evaluar(p, d);
  if (acc === 'cuarentena' && E.recursosCuarentena < 8) { noticia('SIN CUPOS DE CUARENTENA: decidí otra opción.', 'b-ev'); beep(150, .2); return; }
  bloqueado = true; actualizarBotones();
  const ok = acc === ev.accion;
  if (acc === 'permitir') {
    E.personasAceptadas++; E.dia.acep++;
    if (p.soborno) { E.salario = (E.salario || 0) + p.soborno; E.corrupcion = (E.corrupcion || 0) + 1; ajustar('confianza', -2); noticia('Aceptaste el sobre de $' + p.soborno + '.', 'b-mal'); } ajustar('economia', 3);
    if (p.infectado) { ajustar('contagios', 5 + d); ajustar('confianza', -5); ajustar('recursosMedicos', -3); }
    if (ev.accion !== 'permitir') { ajustar('confianza', -3); if (!p.infectado) ajustar('contagios', 1); }
  } else if (acc === 'rechazar') {
    E.personasRechazadas++; E.dia.rech++;
    if (ev.accion === 'rechazar') ajustar('confianza', 1);
    else if (ev.accion === 'permitir') { ajustar('economia', -4); ajustar('confianza', -4); }
    else { ajustar('economia', -2); ajustar('confianza', -1); }
  } else {
    E.personasEnCuarentena++; E.dia.cuar++; ajustar('recursosCuarentena', -8);
    if (p.infectado) { ajustar('contagios', -2); ajustar('confianza', 2); }
    else if (ev.accion === 'permitir') { ajustar('economia', -2); ajustar('confianza', -2); }
    else ajustar('confianza', 1);
  }
  E.personasProcesadas++; E.dia.proc++;
  if (ok) { E.aciertos++; E.dia.aciertos++; E.salario = (E.salario || 0) + 5; }
  else { E.errores++; E.dia.err = (E.dia.err || 0) + 1;
    if (E.dia.err > 2) { E.salario = (E.salario || 0) - 5; citacion('MULTA -$5', ev.motivos[0]); } else citacion('ADVERTENCIA', ev.motivos[0]); }
  E.nivelAlerta = alertaPara(E.contagios);
  noticia(`${ok ? '✔' : '✖'} ${p.nombre}: ${TXT_ACCION[acc]}.${ok ? '' : ' Correcto: ' + TXT_ACCION[ev.accion] + ' (' + ev.motivos[0] + ').'}`, ok ? 'b-ok' : 'b-mal');
  beep(90, .14, 'sawtooth'); beep(ok ? 660 : 140, .15); sello(acc); if (!ok) { document.body.classList.add('sacudir'); setTimeout(() => document.body.classList.remove('sacudir'), 400); } E.idx++; actualizarUI(); guardar();
  if (hayDerrota()) return setTimeout(terminarPartida, 900);
  setTimeout(mostrarPersona, 800);
}
function sello(acc) {
  const t = { permitir: 'APROBADO', rechazar: 'RECHAZADO', cuarentena: 'CUARENTENA' }[acc], e = document.createElement('div');
  e.className = 'sello ' + acc; e.textContent = t; (document.querySelector('.doc[data-i="0"]') || $('#ficha')).appendChild(e);
  window.Escena3D.sello(acc, tr(t)); window.Escena3D.despedir(acc);
}
const hayDerrota = () => E.contagios >= 100 || E.economia <= 0 || E.confianza <= 0 || E.recursosMedicos <= 0;

/* ===================== JORNADAS ===================== */
const COSAS = [['Ropa de abrigo', 'Winter clothes', 30], ['Juguetes', 'Toys', 40], ['Bicicleta', 'Bike', 60], ['Videojuegos', 'Video games', 80], ['Tablet', 'Tablet', 100]];
function vender(sigue, msg = '') {
  const libres = COSAS.filter(c => !(E.vendidos || []).includes(c[0]));
  modal(L('LAS COSAS DE TIMMY', "TIMMY'S THINGS"), msg + `<p>${L('Ánimo de Timmy', 'Timmy mood')}: ${E.animo ?? 80}%</p>`,
    libres.map(c => ({ t: `${L(c[0], c[1])} +$${c[2]}`, c: 'mal', f: () => {
      E.vendidos = (E.vendidos || []).concat(c[0]); E.salario = (E.salario || 0) + c[2]; E.animo = Math.max(0, (E.animo ?? 80) - 18); beep(110, .3, 'sawtooth'); guardar();
      if (E.animo <= 0) return terminarPartida();
      vender(sigue, `<p class="hist">${L('Timmy te mira en silencio mientras sacás sus cosas de la pieza. No dice nada.', 'Timmy watches in silence as you take his things from his room. He says nothing.')}</p>`);
    } })).concat([{ t: L('VOLVER', 'BACK'), c: 'warn', f: () => hogar(sigue) }]));
}
function ruleta(sigue, ap = 0, k = 0) {
  const tit = L('RULETA RUSA · EL TUERTO', 'RUSSIAN ROULETTE · EL TUERTO');
  if (!ap) return modal(tit, L('<p>Un revólver, una bala, seis recámaras. Cada tiro sin bala suma tu apuesta al pozo. Podés retirarte cuando quieras. Si sale la bala, perdés todo.</p>', '<p>One revolver, one bullet, six chambers. Each empty pull adds your bet to the pot. Walk away any time. If the bullet comes up, you lose everything.</p>'),
    [100, 250].map(m => ({ t: '$' + m, c: 'mal', f: () => { if ((E.salario || 0) < m) { toast(L('No te alcanza el dinero.', 'Not enough money.')); return ruleta(sigue); } E.salario -= m; E.apuestas = (E.apuestas || 0) + 1; ruleta(sigue, m, 0); } })).concat([{ t: L('VOLVER', 'BACK'), c: 'warn', f: () => hogar(sigue) }]));
  modal(tit, `<p>${L('Pozo', 'Pot')}: $${ap * (k + 1)} · ${L('Tiros salvados', 'Safe pulls')}: ${k}</p>`, [
    { t: L('JALAR EL GATILLO', 'PULL THE TRIGGER'), c: 'mal', f: () => { if (Math.random() < 1 / (6 - k)) { E.murio = true; guardar(); terminarPartida(); } else { beep(300, .1); ruleta(sigue, ap, k + 1); } } },
    { t: L('RETIRARSE Y COBRAR', 'WALK AWAY AND CASH OUT'), c: 'warn', f: () => { E.salario = (E.salario || 0) + ap * (k + 1); guardar(); hogar(sigue); } }]);
}
const SIM = ['🍒', '🔔', '💀', '🃏', '7'];
function apostar(sigue, res = '') {
  const jugar = m => () => {
    if ((E.salario || 0) < m) { toast(L('No te alcanza el dinero.', 'Not enough money.')); return apostar(sigue); }
    const r = [rnd(5), rnd(5), rnd(5)], n = new Set(r).size, g = n === 1 ? m * 10 : n === 2 ? m : 0;
    E.salario = (E.salario || 0) - m + g; E.apuestas = (E.apuestas || 0) + 1; beep(g > m ? 880 : 140, .2); guardar();
    apostar(sigue, `<p style="font-size:34px;text-align:center">${r.map(i => SIM[i]).join(' ')}</p><p>${g > m ? '+$' + (g - m) : g === m ? L('Recuperaste lo apostado.', 'You got your bet back.') : '-$' + m}</p>`);
  };
  modal(L('TRAGAMONEDAS · EL TUERTO', 'SLOT MACHINE · EL TUERTO'), res + `<p>${L('Dinero', 'Money')}: $${E.salario || 0}</p>`,
    [10, 50, 100].map(m => ({ t: L('APOSTAR $', 'BET $') + m, f: jugar(m) })).concat([{ t: L('VOLVER', 'BACK'), c: 'warn', f: () => hogar(sigue) }]));
}
function hogar(sigue) {
  const din = E.salario || 0, ham = E.comio ? L('alimentado', 'fed') : L('con hambre', 'hungry');
  const txt = `<p class="hist">${L('Volvés a casa. Timmy te espera en la mesa. Los acreedores llaman cada noche.', 'You get home. Your son Timmy waits at the table. The lenders call every night.')}</p><table><tr><td>${L('Dinero', 'Money')}</td><td>$${din}</td></tr><tr><td>${L('Deuda (sube 10% por noche)', 'Debt (grows 10% nightly)')}</td><td>$${E.deuda}</td></tr><tr><td>${L('Salud de Timmy', "Timmy's health")}</td><td>${E.hijo}% · ${ham}</td></tr></table>`;
  const gasto = (c, f) => () => { if ((E.salario || 0) < c) { toast(L('No te alcanza el dinero.', 'Not enough money.')); beep(120, .2); } else { E.salario -= c; f(); beep(500, .08); } guardar(); hogar(sigue); };
  modal(L('HOGAR · NOCHE ' + E.diaActual, 'HOME · NIGHT ' + E.diaActual), txt, [
    { t: L('COMPRAR COMIDA ($15)', 'BUY FOOD ($15)'), f: gasto(15, () => { E.comio = true; }) },
    { t: L('COMPRAR MEDICINA ($25)', 'BUY MEDICINE ($25)'), f: gasto(25, () => { E.curo = true; E.hijo = Math.min(100, E.hijo + 25); }) },
    { t: L('PAGAR DEUDA ($25)', 'PAY DEBT ($25)'), f: gasto(25, () => { E.deuda = Math.max(0, E.deuda - 25); }) },
    { t: L('VENDER COSAS DE TIMMY', "SELL TIMMY'S THINGS"), c: 'mal', f: () => vender(sigue) },
    { t: L('RULETA RUSA', 'RUSSIAN ROULETTE'), c: 'mal', f: () => ruleta(sigue) },
    { t: L('APOSTAR 🎰', 'GAMBLE 🎰'), f: () => apostar(sigue) },
    ...(din < 15 ? [{ t: L('PRESTAMISTA (+$150, deuda +$250)', 'LOAN SHARK (+$150, debt +$250)'), c: 'mal', f: () => { E.salario = din + 150; E.deuda += 250; toast(L('Don Zeta sonríe: “Pagá a tiempo, inspector.”', 'Don Zeta smiles: "Pay on time, inspector."')); guardar(); hogar(sigue); } }] : []),
    { t: L('IR A DORMIR', 'GO TO SLEEP'), c: 'warn', f: () => {
      if (!E.comio) E.hijo -= 20; if (E.contagios >= 50) E.hijo -= 8; E.hijo = Math.max(0, E.hijo);
      E.deuda = Math.round(E.deuda * 1.1); E.comio = false; E.curo = false; guardar();
      if ((E.apuestas || 0) >= 5 && Math.random() < .3) E.despedido = true;
      if (E.hijo <= 0 || E.deuda >= 600 || E.despedido) return terminarPartida();
      sigue(); } }]);
}
function iniciarJornada() {
  const d = E.diaActual, n = personasDelDia(d);
  E.cola = Array.from({ length: n }, () => generarPersona(d)); E.idx = 0; E.eventoHecho = false;
  E.eventoEn = Math.random() < .8 ? 1 + rnd(n - 1) : -1;
  E.dia = { proc: 0, acep: 0, rech: 0, cuar: 0, aciertos: 0, c0: E.contagios, e0: E.economia, k0: E.confianza };
  guardar(); mostrar('juego'); construirIndicadores(); actualizarUI();
  noticia(`Comienza la jornada ${d}. Alerta ${NOMBRE_ALERTA[E.nivelAlerta]}.`, 'b-ev');
  mostrarReglas(mostrarPersona);
}
function finDeJornada() {
  window.Escena3D.quitar();
  const dd = E.dia, d = E.diaActual, pct = dd.proc ? Math.round(dd.aciertos * 100 / dd.proc) : 0, cumplido = pct >= metaDia(d);
  ajustar('contagios', Math.round(E.contagios * .06) + rnd(3)); ajustar('recursosMedicos', -Math.round(E.contagios / 10));
  ajustar('recursosCuarentena', 12); ajustar('confianza', cumplido ? 2 : -3); E.nivelAlerta = alertaPara(E.contagios);
  noticia(az(TITULARES[E.nivelAlerta - 1]), 'b-ev'); actualizarUI(); guardar();
  const sg = n => (n > 0 ? '+' : '') + Math.round(n);
  const html = `<table><tr><td>Personas procesadas</td><td>${dd.proc}</td></tr><tr><td>Aceptadas</td><td>${dd.acep}</td></tr><tr><td>Rechazadas</td><td>${dd.rech}</td></tr><tr><td>Enviadas a cuarentena</td><td>${dd.cuar}</td></tr><tr><td>Contagios generados</td><td>${sg(E.contagios - dd.c0)}</td></tr><tr><td>Variación económica</td><td>${sg(E.economia - dd.e0)}</td></tr><tr><td>Variación de confianza</td><td>${sg(E.confianza - dd.k0)}</td></tr><tr><td>Salario acumulado</td><td>$${E.salario || 0}</td></tr><tr><td>Aciertos</td><td>${pct}% (meta ${metaDia(d)}%)</td></tr><tr><td>Resultado</td><td>${cumplido ? 'OBJETIVO CUMPLIDO' : 'OBJETIVO NO CUMPLIDO'}</td></tr></table>`;
  if (hayDerrota()) return terminarPartida();
  modal(`INFORME DE LA JORNADA ${d}`, html, [{ t: d >= TOTAL_DIAS ? 'VER EVALUACIÓN FINAL' : 'CONTINUAR AL DÍA ' + (d + 1), f: () => { if (d >= TOTAL_DIAS) terminarPartida(); else { puertaActiva = true; actualizarBotones(); noticia(L('Jornada terminada: caminá hasta la puerta (atrás) y presioná E.', 'Shift over: walk to the door (behind you) and press E.'), 'b-ev'); } } }]);
}

/* ===================== FINALES Y PUNTUACIÓN ===================== */
function calcularFinal() {
  const cumpl = E.personasProcesadas ? Math.round(E.aciertos * 100 / E.personasProcesadas) : 0;
  const puntaje = Math.round((100 - E.contagios) * .3 + E.economia * .2 + E.confianza * .2 + E.recursosMedicos * .1 + E.recursosCuarentena * .05 + cumpl * .15);
  let t, m;
  if (E.murio) [t, m] = ['RULETA RUSA', L('La bala estaba en la recámara. Timmy se queda solo, y la deuda no se muere con vos.', 'The bullet was in the chamber. Timmy is left alone, and the debt does not die with you.')];
  else if (E.despedido) [t, m] = ['DESPEDIDO POR EL VICIO', L('En la oficina se enteraron de tus apuestas. Te echan sin indemnización.', 'The office found out about your gambling. You are fired without severance.')];
  else if ((E.animo ?? 80) <= 0) [t, m] = ['SIN TIMMY', L('Vendiste todo lo que Timmy quería. Se va a vivir con su tía y no te atiende el teléfono.', 'You sold everything Timmy loved. He goes to live with his aunt and will not take your calls.')];
  else if (E.hijo <= 0) [t, m] = ['FAMILIA ROTA', L('Timmy cayó muy enfermo y quedó internado. Cuando sale, ya no quiere volver con vos.', 'Timmy fell seriously ill and was hospitalized. When he gets out, he no longer wants to come back to you.')];
  else if (E.deuda >= 600) [t, m] = ['LOS ACREEDORES', L('La deuda se volvió impagable. Los acreedores golpean tu puerta.', 'The debt became unpayable. The lenders knock on your door.')];
  else if ((E.corrupcion || 0) >= 4) [t, m] = ['INSPECTOR CORRUPTO', L('Te investigan por los sobres. Perdés la garita y la credencial.', 'You are investigated over the envelopes. You lose the booth and your badge.')];
  else if (E.contagios >= 100 || E.recursosMedicos <= 0) [t, m] = ['COLAPSO SANITARIO', 'El sistema de salud no resistió. La ciudad queda aislada y el puesto es evacuado.'];
  else if (E.economia <= 0) [t, m] = ['CRISIS ECONÓMICA', 'Los comercios cerraron. Sin ingresos, la ciudad no puede sostener la frontera.'];
  else if (E.confianza <= 0) [t, m] = ['ESTADO DE EMERGENCIA PERMANENTE', 'La población perdió la confianza. El gobierno suspende garantías y toma el control.'];
  else if (E.contagios >= 60) [t, m] = ['FRONTERA DESCONTROLADA', 'Sobrevivís los 7 días, pero el virus circula libremente por Chascomús.'];
  else if (E.economia < 30) [t, m] = ['CRISIS ECONÓMICA', 'La ciudad está sana pero arruinada: rechazaste demasiado.'];
  else if (E.confianza < 30) [t, m] = ['ESTADO DE EMERGENCIA PERMANENTE', 'La epidemia se frenó, pero la desconfianza obliga a mantener la emergencia.'];
  else if ((E.apuestas || 0) >= 1) [t, m] = ['LA CASA SIEMPRE GANA', L('Sobreviviste los 7 días, pero apostaste lo que no tenías. No hay vuelta atrás.', 'You survived 7 days, but you gambled what you did not have. There is no way back.')];
  else [t, m] = ['NADIE GANA', L('Cumpliste. Pero el sueldo nunca alcanzó, y Timmy te vio romperte por una frontera.', 'You did your job. But the pay was never enough, and Timmy watched you break for a border.')];
  return { t, m, puntaje, cumpl };
}
function terminarPartida() { cartel(L('FIN', 'END'), 'mal', L('Ningún final es bueno cuando la casa siempre gana.', 'No ending is good when the house always wins.'), mostrarFinal); }
function cartel(t, cls, sub, cb) {
  const c = document.createElement('div'); c.className = 'cartel ' + cls; c.innerHTML = `${t}<small>${sub}</small>`;
  document.body.appendChild(c); beep(cls === 'bien' ? 784 : 98, .6, cls === 'bien' ? 'triangle' : 'sawtooth');
  setTimeout(() => { c.remove(); cb(); }, 2600);
}
function toast(t) {
  const c = document.createElement('div'); c.className = 'cita'; c.style.transform = 'none'; c.textContent = tr(t);
  document.body.appendChild(c); setTimeout(() => c.remove(), 4500);
}
function mostrarFinal() {
  const f = calcularFinal(); borrarGuardado(); beep(f.puntaje > 60 ? 880 : 110, .5);
  modal('FIN: ' + f.t, `<p>${f.m}</p><p class="hist">${L('Apostar parece una salida. Nunca lo es.', 'Gambling looks like a way out. It never is.')}</p><table><tr><td>Contagios</td><td>${Math.round(E.contagios)}</td></tr><tr><td>Economía</td><td>${Math.round(E.economia)}</td></tr><tr><td>Confianza</td><td>${Math.round(E.confianza)}</td></tr><tr><td>Recursos médicos</td><td>${Math.round(E.recursosMedicos)}</td></tr><tr><td>Cumplimiento de reglas</td><td>${f.cumpl}%</td></tr><tr><td>PUNTAJE</td><td>${f.puntaje}/100</td></tr></table>`,
    [{ t: 'VOLVER AL INICIO', f: irAlInicio }]);
}

/* ===================== MENÚS ===================== */
function irAlInicio() { mostrar('inicio'); $('#bContinuar').style.display = hayGuardado() ? '' : 'none'; }
function nuevaPartida() { E = nuevoEstado(); iniciarJornada(); }
function comoJugar() {
  if (LANG === 'en') return modal('HOW TO PLAY', '<ul><li>Tap or drag the 4 documents and compare them with the RULEBOOK.</li><li>Stamp: ALLOW, DENY or SEND TO QUARANTINE (uses slots).</li><li>Keep infections, economy and trust balanced for 7 days.</li><li>At night, feed your son, buy medicine and pay your debt. Envelopes give money but corrupt you.</li><li>Lose if infections hit 100, or economy, trust, supplies or your son hit 0, or debt reaches $600.</li></ul>', [{ t: 'CERRAR' }]);
  modal('CÓMO JUGAR', `<ul><li>Cada persona trae 4 documentos: hacé clic en cada uno para revisarlos.</li><li>Compará los datos con las REGLAS del día (botón REGLAS).</li><li>Elegí: PERMITIR, RECHAZAR o ENVIAR A CUARENTENA (consume cupos).</li><li>Equilibrá contagios, economía y confianza durante ${TOTAL_DIAS} jornadas.</li><li>Si los contagios llegan a 100, o economía, confianza o recursos médicos a 0, perdés.</li><li>El juego se guarda automáticamente.</li></ul>`, [{ t: 'CERRAR' }]);
}
function configuracion() {
  modal('CONFIGURACIÓN', `<p>Sonido: <b>${sonido ? 'activado' : 'desactivado'}</b></p>`, [
    { t: 'LANGUAGE / IDIOMA', f: () => { cambiarIdioma(); configuracion(); } },
    { t: 'ALTERNAR SONIDO', f: () => { sonido = !sonido; guardarConfig(); actualizarUI_segura(); configuracion(); } },
    { t: 'BORRAR PARTIDA GUARDADA', c: 'mal', f: () => { borrarGuardado(); irAlInicio(); } }, { t: 'CERRAR' }]);
}
const actualizarUI_segura = () => { if (E && $('#juego').classList.contains('activa')) actualizarUI(); };
function menuJuego() {
  modal('MENÚ', '<p>La partida se guarda automáticamente.</p>', [
    { t: 'VOLVER AL INICIO', f: () => { guardar(); irAlInicio(); } },
    { t: 'REINICIAR PARTIDA', c: 'mal', f: nuevaPartida }, { t: 'CERRAR' }]);
}

/* ===================== INICIALIZACIÓN ===================== */
$('#bNueva').onclick = () => { beep(); nuevaPartida(); };
$('#bContinuar').onclick = () => {
  try { E = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) { E = null; }
  if (!E) return irAlInicio();
  mostrar('juego'); construirIndicadores(); actualizarUI(); mostrarPersona();
};
$('#bComo').onclick = comoJugar; $('#bConfig').onclick = configuracion; $('#bMenu').onclick = menuJuego;
$('#bReglas').onclick = () => { const d = E.diaActual; modal('REGLAMENTO · JORNADA ' + d, `<ul>${reglasDelDia(d).map(r => `<li>${r}</li>`).join('')}</ul>`, [{ t: 'CERRAR' }]); };
$('#bSonido').onclick = () => { sonido = !sonido; guardarConfig(); actualizarUI(); beep(); };
document.querySelectorAll('.acciones .btn').forEach(b => b.onclick = () => decidir(b.dataset.a));
function aplicarIdioma() {
  document.querySelectorAll('#inicio .btn, .top .btn, .acciones .btn, .sub, .intro, .pista, .panel h3').forEach(el => { if (!el.dataset.es) el.dataset.es = el.innerHTML; el.innerHTML = tr(el.dataset.es); });
  $('#bIdioma').textContent = LANG === 'en' ? 'ESPAÑOL' : 'ENGLISH'; document.documentElement.lang = LANG;
  if (E && $('#juego').classList.contains('activa')) { construirIndicadores(); actualizarUI(); }
}
function cambiarIdioma() { LANG = LANG === 'en' ? 'es' : 'en'; guardarConfig(); aplicarIdioma(); beep(); }
$('#bIdioma').onclick = cambiarIdioma;
/* ===== GARITA 3D: Three.js (ver src/escena.js y escena.bundle.js) ===== */
let puertaActiva = false, escenaLista = false, docsAbiertos = false;
const modalAbierto = () => !$('#modal').classList.contains('oculto');
function construirEscena() {
  window.Escena3D.iniciar($('#lienzo'), {
    bloqueado: () => modalAbierto() || docsAbiertos, sonido: () => sonido,
    pausa: () => { if (!modalAbierto() && !docsAbiertos) menuJuego(); },
    interactuar,
    aviso: n => { $('#aviso').textContent = n ? { click: L('Click para jugar · WASD moverse · E interactuar · Q documentos · 1/2/3 sellar', 'Click to play · WASD move · E interact · Q documents · 1/2/3 stamp'), libro: L('E · Abrir reglamento', 'E · Open rulebook'), docs: L('E · Inspeccionar documentos (Q)', 'E · Inspect documents (Q)'), puerta: puertaActiva ? L('E · Volver a casa con Timmy', 'E · Go home to Timmy') : L('Tu turno todavía no terminó', 'Your shift is not over') }[n] : (puertaActiva ? L('Turno terminado: andá a la puerta (atrás)', 'Shift over: go to the door (behind you)') : ''); }
  });
  escenaLista = true;
}
const ponerViajero = p => window.Escena3D.viajero(p);
function verDocs(v) {
  docsAbiertos = v; $('#verdocs').classList.toggle('oculto', !v); $('#bCerrarDocs').textContent = L('CERRAR (Q)', 'CLOSE (Q)');
  if (v) window.Escena3D.liberar(); else window.Escena3D.capturar();
}
function interactuar(n) {
  if (n === 'libro') $('#bReglas').click();
  else if (n === 'docs') verDocs(!docsAbiertos);
  else if (n === 'puerta') { if (puertaActiva) { puertaActiva = false; actualizarBotones(); hogar(() => { E.diaActual++; iniciarJornada(); }); } else toast(L('Tu turno todavía no terminó', 'Your shift is not over')); }
}
document.addEventListener('keydown', e => {
  if (!$('#juego').classList.contains('activa') || modalAbierto()) return;
  const k = e.key.toLowerCase();
  if (k === 'q') verDocs(!docsAbiertos);
  if (['1', '2', '3'].includes(k) && !docsAbiertos) document.querySelectorAll('.acciones .btn')[Number(k) - 1].click();
});
$('#bCerrarDocs').onclick = () => verDocs(false);
aplicarIdioma();
irAlInicio();
