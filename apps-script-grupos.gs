// HIRI PRO · Grupos de sensores y reporte diario por correo
// Planilla propia con tres pestañas, que crea configurar():
//   GRUPOS: grupo | equipos (hp44,hp29,...) | correo | activo (SI/NO)
//           correo: uno o varios, separados por coma. Lo escribe solo el dueño en la planilla; la página nunca lo ve.
//           subgrupos (opcional): "Grupo A: hp30,hp27; Grupo B: hp44,hp29". Cada sensor va en un solo subgrupo.
//   CONFIG: clave_edicion (para crear o editar grupos desde la página)
//   HOJAS:  mes (AAAA-MM) | id de la planilla de datos de ese mes (si hay más de una, separadas por coma)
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
// Los demás equipos (los que registra HIRI PRO Connect) escriben en su pestaña HP<número>, con los mismos títulos que HP29.
const esEquipo = c => /^hp[1-9]\d{0,5}$/.test(c);
const equipoDe = c => EQUIPOS[c] || { ...EQUIPOS.hp29, nombre: c.toUpperCase(), pestana: c.toUpperCase() };
const NOMBRE_OK = /^[\p{L}\p{N} _-]{1,30}$/u;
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
  const yo = Session.getEffectiveUser().getEmail();
  const g = hoja("GRUPOS", ["grupo", "equipos", "correo", "activo"], [["terreno", "hp44,hp29", yo, "SI"]]);
  // Migración desde la versión con WhatsApp (grupo | equipos | whatsapp | apikey | activo)
  const cab = g.getRange(1, 1, 1, Math.max(5, g.getLastColumn())).getValues()[0];
  if (cab[2] === "whatsapp") {
    const n = g.getLastRow() - 1;
    const filas = n > 0 ? g.getRange(2, 1, n, 5).getValues().map(r => [r[0], r[1], yo, r[4] || "SI"]) : [];
    g.getRange(1, 1, n + 1, 5).clearContent();
    g.getRange(1, 1, 1, 4).setValues([["grupo", "equipos", "correo", "activo"]]).setFontWeight("bold");
    if (filas.length) g.getRange(2, 1, filas.length, 4).setValues(filas);
  }
  hoja("CONFIG", ["clave", "valor"], [["clave_edicion", ""]]);
  hoja("HOJAS", ["mes", "id"], [["'2026-12", "1UkMZR-fa1tvm1yXvDQWCZFLMsyE575j6MraSK2qdVmA"]]);
  const vacia = ss.getSheetByName("Hoja 1") || ss.getSheetByName("Sheet1");
  if (vacia && ss.getSheets().length > 1) ss.deleteSheet(vacia);
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "reporteDiario").forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("reporteDiario").timeBased().atHour(12).nearMinute(30).everyDays(1).inTimezone(TZ).create();
}

// ---------- Web: la página lee y edita los grupos ----------
function doGet() {
  return json({ ok: true, subgrupos: true, grupos: leerGrupos().map(g => ({ grupo: g.grupo, equipos: g.equipos, subgrupos: g.subgrupos })) });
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
    if (!NOMBRE_OK.test(nombre)) return json({ ok: false, error: "Nombre de grupo no válido (máximo 30 letras, números, espacios, - o _)." });
    const h = libro().getSheetByName("GRUPOS");
    const datos = h.getDataRange().getValues();
    const buscar = n => datos.findIndex((r, i) => i > 0 && String(r[0]).trim().toLowerCase() === n.toLowerCase());
    const anterior = String(p.anterior || nombre).trim();
    const i = buscar(anterior);
    if (p.accion === "borrar") {
      if (i > 0) h.deleteRow(i + 1);
      return json({ ok: true });
    }
    const equipos = [...new Set((p.equipos || []).filter(esEquipo))];
    if (!equipos.length) return json({ ok: false, error: "Elige al menos un sensor." });
    const otro = buscar(nombre);
    if (otro > 0 && otro !== i) return json({ ok: false, error: "Ya existe un grupo con ese nombre." });
    let subs = null;   // null: la página no los mandó y se dejan como están
    if (Array.isArray(p.subgrupos)) {
      const vistos = new Set(), nombres = new Set();
      subs = [];
      for (const s of p.subgrupos) {
        const n = String(s.nombre || "").trim(), eq = (s.equipos || []).filter(c => equipos.includes(c));
        if (!NOMBRE_OK.test(n)) return json({ ok: false, error: "Nombre de subgrupo no válido (máximo 30 letras, números, espacios, - o _)." });
        if (nombres.has(n.toLowerCase())) return json({ ok: false, error: `El subgrupo "${n}" está repetido.` });
        if (!eq.length) return json({ ok: false, error: `Elige al menos un sensor para el subgrupo "${n}".` });
        if (eq.some(c => vistos.has(c))) return json({ ok: false, error: "Un sensor no puede estar en dos subgrupos." });
        eq.forEach(c => vistos.add(c)); nombres.add(n.toLowerCase()); subs.push(`${n}: ${eq.join(",")}`);
      }
    }
    let fila = i + 1;
    if (i > 0) h.getRange(fila, 1, 1, 2).setValues([[nombre, equipos.join(",")]]);
    else { h.appendRow([nombre, equipos.join(","), Session.getEffectiveUser().getEmail(), "SI"]); fila = h.getLastRow(); }   // por defecto, al dueño
    if (subs) {
      let col = datos[0].findIndex(t => String(t).trim() === "subgrupos") + 1;
      if (!col && subs.length) { col = datos[0].length + 1; h.getRange(1, col).setValue("subgrupos").setFontWeight("bold"); }
      if (col) h.getRange(fila, col).setValue(subs.join("; "));
    }
    return json({ ok: true });
  } finally { lock.releaseLock(); }
}
const json = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

function leerGrupos() {
  const h = libro().getSheetByName("GRUPOS");
  if (!h) return [];
  const filas = h.getDataRange().getDisplayValues(), iS = filas[0].findIndex(t => t.trim() === "subgrupos");
  const lista = txt => [...new Set(txt.split(",").map(s => s.trim().toLowerCase()).filter(esEquipo))];
  // "Grupo A: hp30,hp27; Grupo B: hp44" -> solo sensores que estén en el grupo
  const subs = (txt, equipos) => txt.split(";").map(s => { const [n, eq] = s.split(":");
    return { nombre: n.trim(), equipos: lista(eq || "").filter(c => equipos.includes(c)) }; }).filter(s => s.nombre && s.equipos.length);
  return filas.slice(1).filter(r => r[0].trim()).map(r => ({
    grupo: r[0].trim(),
    equipos: lista(r[1]),
    subgrupos: iS < 0 ? [] : subs(r[iS], lista(r[1])),
    correos: (r[2] || "").split(",").map(s => s.trim()).filter(s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)),
    activo: (r[3] || "").trim().toUpperCase() !== "NO",
  }));
}
// Sensores del grupo ordenados por subgrupo; los que no están en ninguno van al final.
function enBloques(g) {
  if (!g.subgrupos.length) return [{ titulo: "", equipos: g.equipos }];
  const resto = g.equipos.filter(c => !g.subgrupos.some(s => s.equipos.includes(c)));
  return g.subgrupos.map(s => ({ titulo: s.nombre, equipos: s.equipos })).concat(resto.length ? [{ titulo: "Sin subgrupo", equipos: resto }] : []);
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
  const grupos = leerGrupos().filter(g => g.activo && g.equipos.length && g.correos.length);
  const cache = {}, f = d => Utilities.formatDate(d, TZ, "dd/MM HH:mm");
  for (const g of grupos) {
    const filas = enBloques(g).flatMap(b => b.equipos.map((c, k) => ({ c, titulo: k ? "" : b.titulo, s: cache[c] || (cache[c] = resumen(c, ini, fin)) })));
    const color = p => p >= 90 ? "#12a150" : p >= 75 ? "#e08a00" : "#e5484d";
    const td = 'style="padding:6px 10px;border-bottom:1px solid #e5e7eb;text-align:right"';
    const tabla = filas.map(({ c, titulo, s }) => {
      const pct = Math.round(100 * s.minutos / 1440);
      return (titulo ? `<tr><td colspan="6" style="padding:10px 10px 4px;color:#17706b;font-size:13px">${titulo}</td></tr>` : "") +
        `<tr><td style="padding:6px 10px;border-bottom:1px solid #e5e7eb">${equipoDe(c).nombre}</td>
        <td ${td}>${s.minutos}/1440</td><td ${td}><span style="color:${color(pct)}">${pct} %</span></td>
        <td ${td}>${num(s.pm25, 1)}</td><td ${td}>${num(s.temp, 1)}</td><td ${td}>${num(s.hum, 0)}</td></tr>` +
        (s.error ? `<tr><td colspan="6" style="padding:4px 10px;color:#e5484d;font-size:12px">${equipoDe(c).nombre}: ${s.error}</td></tr>` : "");
    }).join("");
    const th = 'style="padding:6px 10px;text-align:right;color:#555;font-weight:normal;border-bottom:2px solid #17706b"';
    const html = `<div style="font-family:Helvetica,Arial,sans-serif;color:#1f2937;max-width:640px">
      <h2 style="color:#17706b;font-weight:600;margin:0 0 4px">HIRI PRO · grupo ${g.grupo}</h2>
      <p style="margin:0 0 14px;color:#555">Promedios del ${f(ini)} al ${f(fin)} (hora de Chile)</p>
      <table style="border-collapse:collapse;font-size:14px;width:100%">
        <tr><th style="padding:6px 10px;text-align:left;color:#555;font-weight:normal;border-bottom:2px solid #17706b">Sensor</th>
          <th ${th}>Minutos con dato</th><th ${th}>%</th><th ${th}>PM2.5 (µg/m³)</th><th ${th}>Temp. (°C)</th><th ${th}>HR (%)</th></tr>
        ${tabla}
      </table>
      <p style="margin:14px 0 0;font-size:12px;color:#777">Valores crudos de cada minuto. Se esperan 1440 minutos en 24 h.
        <a href="https://msotocabezas.github.io/hiri-pro-44/" style="color:#17706b">Ver el mapa en vivo</a></p></div>`;
    const texto = `HIRI PRO · grupo ${g.grupo}\nPromedios del ${f(ini)} al ${f(fin)} (hora de Chile)\n\n` + filas.map(({ c, titulo, s }) =>
      `${titulo ? titulo + "\n" : ""}${equipoDe(c).nombre}: ${s.minutos}/1440 datos (${Math.round(100 * s.minutos / 1440)} %) · PM2.5 ${num(s.pm25, 1)} µg/m³ · T ${num(s.temp, 1)} °C · HR ${num(s.hum, 0)} %`).join("\n");
    const asunto = `HIRI PRO · ${g.grupo} · ${Utilities.formatDate(fin, TZ, "dd/MM")}`;
    let estado = "enviado";
    try { MailApp.sendEmail({ to: g.correos.join(","), subject: asunto, body: texto, htmlBody: html, name: "HIRI PRO" }); }
    catch (e) { estado = "error: " + e.message; }
    registrar(g.grupo, g.correos.length + " correo(s)", estado);
  }
}
function registrar(grupo, destino, estado) {
  const ss = libro();
  const h = ss.getSheetByName("REGISTRO") || ss.insertSheet("REGISTRO");
  if (h.getLastRow() === 0) h.appendRow(["fecha", "grupo", "destino", "resultado"]);
  h.appendRow([Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm"), grupo, destino, estado]);
}
function mediodiaDeHoy(ahora) {
  const dia = Utilities.formatDate(ahora, TZ, "yyyy-MM-dd"), off = Utilities.formatDate(ahora, TZ, "XXX");
  return new Date(`${dia}T12:00:00${off}`);
}
const num = (v, d) => v == null ? "—" : v.toFixed(d).replace(".", ",");

// Minutos con PM2.5 y promedios de PM2.5, temperatura y humedad de un equipo entre ini y fin (fecha_utc).
function resumen(clave, ini, fin) {
  const eq = equipoDe(clave), porMin = {}, errores = [];
  for (const id of hojasEntre(ini, fin)) {
    try {
      const ss = SpreadsheetApp.openById(id);
      const h = eq.pestana ? ss.getSheetByName(eq.pestana) : ss.getSheets()[0];
      if (!h) continue;
      const ultima = h.getLastRow(), nCol = h.getLastColumn();
      if (ultima < 2) continue;
      const cab = h.getRange(1, 1, 1, nCol).getDisplayValues()[0].map(s => s.trim());
      const iF = cab.indexOf("fecha_utc"), col = k => { const i = cab.indexOf(eq[k]); return i < 0 ? cab.indexOf(EQUIPOS.hp30[k]) : i; },
        iP = col("pm25"), iT = col("temp"), iH = col("hum");   // los de versión antigua llevan los títulos del HP30
      if (iF < 0 || iP < 0) { errores.push("faltan columnas"); continue; }
      const desde = Math.max(2, ultima - FILAS_A_LEER + 1);
      const filas = h.getRange(desde, 1, ultima - desde + 1, nCol).getDisplayValues();
      for (const r of filas) {
        const t = msUTC(r[iF]);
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
// fecha_utc viene como texto "2026-12-20 7:05:00": la planilla muestra las horas 0-9 sin cero inicial.
function msUTC(txt) {
  const m = String(txt).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : NaN;
}
function hojasEntre(ini, fin) {
  const h = libro().getSheetByName("HOJAS");
  const mapa = {};
  if (h) h.getDataRange().getDisplayValues().slice(1).forEach(r => { if (r[0].trim() && r[1].trim()) mapa[r[0].trim()] = r[1].trim(); });
  const meses = [...new Set([ini, fin].map(d => Utilities.formatDate(d, TZ, "yyyy-MM")))];
  return [...new Set(meses.flatMap(m => (mapa[m] || "").split(",").map(s => s.trim())).filter(Boolean))];
}

// Revisión sin enviar: muestra en el registro el resumen de cada equipo (últimas 24 h hasta la última hora en punto).
function verResumen() {
  const fin = new Date(Math.floor(Date.now() / 3600e3) * 3600e3), ini = new Date(fin.getTime() - 864e5);
  Logger.log(ini.toISOString() + ' -> ' + fin.toISOString());
  for (const c of Object.keys(EQUIPOS)) Logger.log(c + ' ' + JSON.stringify(resumen(c, ini, fin)));
}
// Revisión: cuántos correos tiene cada grupo.
function verDestinos() {
  for (const g of leerGrupos()) Logger.log(g.grupo + ': ' + g.correos.length + ' correo(s), activo=' + g.activo + ', equipos=' + g.equipos.join(','));
}
