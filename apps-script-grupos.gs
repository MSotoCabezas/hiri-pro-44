// HIRI PRO · Grupos de sensores y reporte diario por WhatsApp (CallMeBot)
// Planilla propia con tres pestañas, que crea configurar():
//   GRUPOS: grupo | equipos (hp44,hp29,...) | whatsapp | apikey | activo (SI/NO)
//           whatsapp y apikey los escribe solo el dueño en la planilla; la página nunca los ve.
//           Varios destinatarios: números y claves separados por coma, en el mismo orden.
//   CONFIG: clave_edicion (para crear o editar grupos desde la página)
//   HOJAS:  mes (AAAA-MM) | id de la planilla de datos de ese mes
// Reporte: todos los días entre 12:15 y 12:45 (hora de Chile) resume de 12:00 de ayer a 12:00 de hoy.
// Se espera hasta pasado 12:15 porque HP44 y HP29 envían sus datos en bloques cada 15 minutos.

// Planilla "HIRI PRO - Grupos y reportes" (cuenta msotocabezas). El proyecto es independiente: la abre por su ID.
const ID_LIBRO = "1Vt0pgDqsWWZI_QOL5KTkF1XZh_chOw3tNUS-d5eCySw";
const libro = () => SpreadsheetApp.openById(ID_LIBRO);
const TZ = "America/Santiago";
const EQUIPOS = {
  hp44: { nombre: "HP44", pestana: null, pm25: "pm25_media", temp: "temp_sht31_media", hum: "hum_sht31_media" },
  hp30: { nombre: "HP30", pestana: "HP30_ANTIGUO", pm25: "pm25", temp: "temp_sht31", hum: "hum_sht31" },
  hp29: { nombre: "HP29", pestana: "HP29", pm25: "pm25_media", temp: "temp_sht31_media", hum: "hum_sht31_media" },
};
const FILAS_A_LEER = 4000;   // filas del final de cada pestaña (24 h = 1440 minutos)

// ---------- Instalación: ejecutar una vez desde el editor ----------
function configurar() {
  const ss = libro();
  const hoja = (nombre, cab, filas) => {
    let h = ss.getSheetByName(nombre);
    if (!h) {
      h = ss.insertSheet(nombre);
      h.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight("bold");
      if (filas.length) h.getRange(2, 1, filas.length, cab.length).setValues(filas);
      h.setFrozenRows(1);
    }
    return h;
  };
  hoja("GRUPOS", ["grupo", "equipos", "whatsapp", "apikey", "activo"], [["terreno", "hp44,hp29", "", "", "SI"]]);
  hoja("CONFIG", ["clave", "valor"], [["clave_edicion", ""]]);
  hoja("HOJAS", ["mes", "id"], [["'2026-12", "1UkMZR-fa1tvm1yXvDQWCZFLMsyE575j6MraSK2qdVmA"]]);
  const vacia = ss.getSheetByName("Hoja 1") || ss.getSheetByName("Sheet1");
  if (vacia && ss.getSheets().length > 1) ss.deleteSheet(vacia);
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "reporteDiario").forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("reporteDiario").timeBased().atHour(12).nearMinute(30).everyDays(1).inTimezone(TZ).create();
}

// ---------- Web: la página lee y edita los grupos ----------
function doGet() {
  return json({ ok: true, grupos: leerGrupos().map(g => ({ grupo: g.grupo, equipos: g.equipos })) });
}
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const p = JSON.parse(e.postData.contents || "{}");
    const clave = String(config("clave_edicion") || "");
    if (!clave) return json({ ok: false, error: "Falta definir clave_edicion en la pestaña CONFIG." });
    if (String(p.clave || "") !== clave) return json({ ok: false, error: "Clave incorrecta." });
    const nombre = String(p.grupo || "").trim();
    if (!/^[\p{L}\p{N} _-]{1,30}$/u.test(nombre)) return json({ ok: false, error: "Nombre de grupo no válido (máximo 30 letras, números, espacios, - o _)." });
    const h = libro().getSheetByName("GRUPOS");
    const datos = h.getDataRange().getValues();
    const buscar = n => datos.findIndex((r, i) => i > 0 && String(r[0]).trim().toLowerCase() === n.toLowerCase());
    const anterior = String(p.anterior || nombre).trim();
    const i = buscar(anterior);
    if (p.accion === "borrar") {
      if (i > 0) h.deleteRow(i + 1);
      return json({ ok: true });
    }
    const equipos = (p.equipos || []).filter(c => EQUIPOS[c]);
    if (!equipos.length) return json({ ok: false, error: "Elige al menos un sensor." });
    const otro = buscar(nombre);
    if (otro > 0 && otro !== i) return json({ ok: false, error: "Ya existe un grupo con ese nombre." });
    if (i > 0) h.getRange(i + 1, 1, 1, 2).setValues([[nombre, equipos.join(",")]]);
    else h.appendRow([nombre, equipos.join(","), "", "", "SI"]);
    return json({ ok: true });
  } finally { lock.releaseLock(); }
}
const json = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

function leerGrupos() {
  const h = libro().getSheetByName("GRUPOS");
  if (!h) return [];
  return h.getDataRange().getDisplayValues().slice(1).filter(r => r[0].trim()).map(r => ({
    grupo: r[0].trim(),
    equipos: r[1].split(",").map(s => s.trim().toLowerCase()).filter(c => EQUIPOS[c]),
    whatsapp: r[2].split(",").map(s => s.replace(/[^\d+]/g, "")).filter(Boolean),
    apikey: r[3].split(",").map(s => s.trim()).filter(Boolean),
    activo: r[4].trim().toUpperCase() !== "NO",
  }));
}
function config(nombre) {
  const h = libro().getSheetByName("CONFIG");
  const fila = h ? h.getDataRange().getDisplayValues().find(r => r[0].trim() === nombre) : null;
  return fila ? fila[1].trim() : "";
}

// ---------- Reporte diario ----------
function reporteDiario() {
  const fin = mediodiaDeHoy(new Date()), ini = new Date(fin.getTime() - 864e5);
  enviarReportes(ini, fin);
}
// Prueba manual: resume las últimas 24 h hasta la última hora en punto y lo envía ahora.
function probarReporte() {
  const fin = new Date(Math.floor(Date.now() / 3600e3) * 3600e3), ini = new Date(fin.getTime() - 864e5);
  enviarReportes(ini, fin);
}
function enviarReportes(ini, fin) {
  const grupos = leerGrupos().filter(g => g.activo && g.equipos.length && g.whatsapp.length);
  const cache = {};
  for (const g of grupos) {
    const lineas = g.equipos.map(c => {
      const s = cache[c] || (cache[c] = resumen(c, ini, fin));
      const pct = Math.round(100 * s.minutos / 1440);
      return `${EQUIPOS[c].nombre}: ${s.minutos}/1440 datos (${pct} %)\n` +
        `  PM2.5 ${num(s.pm25, 1)} µg/m³ · T ${num(s.temp, 1)} °C · HR ${num(s.hum, 0)} %` + (s.error ? `\n  (${s.error})` : "");
    });
    const f = d => Utilities.formatDate(d, TZ, "dd/MM HH:mm");
    const texto = `HIRI PRO · grupo ${g.grupo}\nPromedios del ${f(ini)} al ${f(fin)} (hora de Chile)\n\n${lineas.join("\n")}`;
    g.whatsapp.forEach((tel, k) => enviarWhatsApp(g.grupo, tel, g.apikey[k] || g.apikey[0], texto));
  }
}
function enviarWhatsApp(grupo, tel, apikey, texto) {
  let estado;
  try {
    const url = "https://api.callmebot.com/whatsapp.php?phone=" + encodeURIComponent(tel) +
      "&text=" + encodeURIComponent(texto) + "&apikey=" + encodeURIComponent(apikey || "");
    const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    estado = r.getResponseCode() + " " + r.getContentText().replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  } catch (e) { estado = "error: " + e.message; }
  const ss = libro();
  const h = ss.getSheetByName("REGISTRO") || ss.insertSheet("REGISTRO");
  if (h.getLastRow() === 0) h.appendRow(["fecha", "grupo", "destino", "respuesta"]);
  h.appendRow([Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm"), grupo, "…" + tel.slice(-4), estado]);
}
function mediodiaDeHoy(ahora) {
  const dia = Utilities.formatDate(ahora, TZ, "yyyy-MM-dd"), off = Utilities.formatDate(ahora, TZ, "XXX");
  return new Date(`${dia}T12:00:00${off}`);
}
const num = (v, d) => v == null ? "—" : v.toFixed(d).replace(".", ",");

// Minutos con PM2.5 y promedios de PM2.5, temperatura y humedad de un equipo entre ini y fin (fecha_utc).
function resumen(clave, ini, fin) {
  const eq = EQUIPOS[clave], porMin = {}, errores = [];
  for (const id of hojasEntre(ini, fin)) {
    try {
      const ss = SpreadsheetApp.openById(id);
      const h = eq.pestana ? ss.getSheetByName(eq.pestana) : ss.getSheets()[0];
      if (!h) continue;
      const ultima = h.getLastRow(), nCol = h.getLastColumn();
      if (ultima < 2) continue;
      const cab = h.getRange(1, 1, 1, nCol).getDisplayValues()[0].map(s => s.trim());
      const iF = cab.indexOf("fecha_utc"), iP = cab.indexOf(eq.pm25), iT = cab.indexOf(eq.temp), iH = cab.indexOf(eq.hum);
      if (iF < 0 || iP < 0) { errores.push("faltan columnas"); continue; }
      const desde = Math.max(2, ultima - FILAS_A_LEER + 1);
      const filas = h.getRange(desde, 1, ultima - desde + 1, nCol).getDisplayValues();
      for (const r of filas) {
        const t = Date.parse(r[iF].trim().replace(" ", "T") + "Z");
        if (!(t >= ini.getTime() && t < fin.getTime())) continue;
        const m = Math.floor(t / 60000);
        if (porMin[m]) continue;                       // un valor por minuto
        const v = i => { if (i < 0) return null; const s = r[i].trim().replace(",", "."); return s === "" || isNaN(+s) ? null : +s; };
        porMin[m] = { pm25: v(iP), temp: v(iT), hum: v(iH) };
      }
    } catch (e) { errores.push(e.message); }
  }
  const vals = Object.values(porMin), media = k => {
    const xs = vals.map(x => x[k]).filter(x => x != null);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  return { minutos: vals.filter(x => x.pm25 != null).length, pm25: media("pm25"), temp: media("temp"), hum: media("hum"),
    error: errores.length ? errores.join("; ") : "" };
}
function hojasEntre(ini, fin) {
  const h = libro().getSheetByName("HOJAS");
  const mapa = {};
  if (h) h.getDataRange().getDisplayValues().slice(1).forEach(r => { if (r[0].trim() && r[1].trim()) mapa[r[0].trim()] = r[1].trim(); });
  const meses = [...new Set([ini, fin].map(d => Utilities.formatDate(d, TZ, "yyyy-MM")))];
  return [...new Set(meses.map(m => mapa[m]).filter(Boolean))];
}
