# Dashboard HIRI PRO en vivo (HP44 y HP30) y comparación

**🔗 Ver el dashboard:** https://msotocabezas.github.io/hiri-pro-44/

Página estática con dos pestañas:

- **Mapa en vivo** (`#hp44`, `#hp30` o `#hp29` según el sensor elegido): mapa de sensores con HP44 (firmware nuevo, media y
  mediana de cada minuto), HP30 (firmware antiguo 0.3.9.8, una lectura instantánea por envío, pestaña `HP30_ANTIGUO`)
  y HP29 (firmware nuevo, mismo formato que HP44, pestaña `HP29`). Para sumar otro HIRI: agrégalo en `EQUIPOS`.
- **Comparación HP30 vs HP44** (`#comparar`): completitud, regularidad del envío, calidad de datos (NA, ceros,
  valores pegados, atípicos, orden PM1 ≤ PM2.5 ≤ PM10), concordancia (sesgo, MAE, RMSE, r por minuto y por hora,
  recta de ajuste, % dentro de tolerancia) para PM1, PM2.5, PM10, temperatura y humedad, con series superpuestas,
  dispersión, Bland-Altman, completitud por hora, distribución y diferencia en el tiempo. Se puede elegir si HP44
  aporta su media, su mediana o su PM corregido.

**Referencia SINCA:** la pestaña de comparación incluye la estación SINCA que está junto a los equipos
(PM2.5 horario). Muestra HP44 vs SINCA, HP30 vs SINCA y HP30 vs HP44 en promedios horarios (mínimo 45 de 60 minutos
con dato), con sesgo, MAE, RMSE, r, **R²**, **CCC de Lin**, recta de ajuste y desfase óptimo, y dice qué sensor se
parece más a la referencia (mayor CCC), usando solo las horas en que los tres tienen dato.

**Solo datos SINCA validados o preliminares:** las horas que en el CSV solo traen valor en la columna «no validados»,
y las de valor 0 (dato inválido según el protocolo), quedan fuera de la comparación (se ven como hueco).

**Corrección lineal:** el selector «Valores» (en la comparación y en el mapa) permite ver los equipos con las rectas de
`Correccion_HIRIPRO.xlsx` (segunda tanda, 20-08 al 19-10-2026), guardadas en `CORRECCIONES` dentro de `index.html`
para todos los HIRIPRO de esa tanda:
- Temperatura y humedad: corregido = b0 + b1 · sensor, con recta de día o de noche (día = sol sobre el horizonte).
- PM2.5: corregido = (sensor − b0) / b1, con recta para HR < 85 % o HR ≥ 85 % según la humedad cruda del sensor.
- Sigue el «Protocolo de corrección de sensores» (16-11-2026): PM2.5 corregido negativo = 0, humedad limitada a 0–100 %,
  valores 0 de SINCA excluidos como dato inválido (los 0 del sensor sí son válidos).
- En la comparación se corrige cada promedio horario (como en el Excel); en el mapa, cada minuto con la recta de su hora
  (humedad cruda promedio y día o noche de esa hora).

La pestaña de comparación tiene dos bloques:
1. **Comparación con SINCA** (todas las horas con dato de la estación): veredicto y tabla (R², CCC de Lin, sesgo, RMSE,
   desfase óptimo), serie horaria del periodo SINCA con los tres, dispersión, error de cada sensor vs SINCA, perfil
   diario promedio por hora del día y promedios diarios (gráfico y tabla, día válido con ≥ 18 horas).
2. **HP30 vs HP44** (periodo elegido, por defecto todo): concordancia horaria de PM1, PM2.5, PM10, temperatura y humedad,
   series, dispersión, Bland-Altman, completitud por hora, distribución, diferencia en el tiempo y calidad de datos crudos.

Para agregar más días de referencia: descarga el CSV desde sinca.mma.gob.cl (PM2.5, horario), súbelo a la carpeta
`referencia/` y agrega su nombre en `REFERENCIAS` dentro de `index.html`. La hora del archivo se interpreta como hora
estándar de Chile (UTC−4) y como **inicio** del promedio, "0800" = 08:00–09:00 (`REF_UTC_OFFSET_H`, `REF_HORA_ES_FIN`); el dashboard muestra el
"desfase óptimo" para confirmar que la alineación es correcta (debe dar 0 h).

**Toda la comparación es horaria:** cada equipo se lleva a promedios horarios (mínimo 45 de 60 minutos con dato; la
fila hh:mm de HP44 es el promedio de hh:mm−1 a hh:mm) y se compara hora a hora, igual que con SINCA. Solo la tabla de
calidad de datos (completitud, huecos, ceros, intervalo de envío) se calcula por minuto, porque describe los datos crudos. La comparación parte en `INICIO_COMPARACION_UTC` (14-12-2026 23:38, hora de Chile).

**No usa servidor ni base de datos**: el navegador lee directo la hoja de Google «HIRI PRO 44 - Mediciones»
(la copia que los equipos mandan cada minuto) y se refresca sola cada 60 s.

El mapa en vivo muestra:
- Cada sensor como un círculo con su valor, coloreado con la escala del índice de calidad del aire de la US EPA
  (puntos de corte de PM2.5 de 2024: 9 / 35,4 / 55,4 / 125,4 / 225,4 µg/m³). Gris = sin datos hace más de 2 h.
- Estado según el intervalo de envío de cada equipo (`envioMin` en `EQUIPOS`): HP44 y HP29 mandan un bloque cada 15 min
  y pasan a «Atrasado» con más de 22 min sin dato nuevo; HP30 envía cada minuto y pasa a «Atrasado» con más de 3 min.
  En los equipos por bloques, los promedios recientes terminan en el último minuto recibido mientras estén al día.
- Grupos de sensores (selector «Grupo» y botón «Editar»): el mapa muestra solo los sensores del grupo elegido. Los grupos
  viven en la pestaña GRUPOS de la planilla «HIRI PRO - Grupos y reportes» (cuenta msotocabezas) y se leen/guardan
  con su Apps Script publicado como aplicación web (`GRUPOS_URL`). Editar desde la página pide la clave de CONFIG.
  El mismo script manda cada día entre 12:15 y 12:45 un correo por grupo (Gmail de la cuenta dueña) con minutos con
  dato /1440, PM2.5, temperatura y humedad medias de 12:00 a 12:00; los correos (columna «correo», separados por coma)
  se escriben solo en la planilla. Cada envío queda en la pestaña REGISTRO.
- Encuadre automático: al abrir o recargar, y cada vez que cambia qué sensores están activos (con dato en las
  últimas 2 h), el mapa ajusta el zoom para mostrarlos a todos.
- Selector de indicador (PM2.5 en µg/m³, temperatura o humedad relativa; colorea el mapa, la tarjeta y el gráfico) y de promedio (último minuto, 10 min, 30 min, 1 h, 6 h, 24 h).
- Tarjeta del sensor elegido, del color de su calidad del aire: valor actual, categoría y su significado, fila de
  promedios (ahora, 10 min, 30 min, 1 h, 6 h, 1 día, semana; atenuado si tiene menos del 75 % de los minutos con dato),
  PM1, PM10, temperatura, humedad, señal, batería y GPS.
- Gráfico flotante de PM2.5, PM10, PM1, temperatura o humedad en 3 h, 24 h, 3 días o 7 días, con franjas de categoría
  y una línea punteada con el promedio del periodo; los minutos sin dato quedan en blanco.
- Estado: En línea / Atrasado (>3 min sin datos) / Inactivo (>2 h).

---

## Configuración

Todo está al inicio del `<script>` de `index.html`, en el bloque `CONFIGURACIÓN`.

### Hoja de cada mes (importante)

Desde enero 2027 el script de la hoja crea **un archivo por mes**. Al empezar un mes hay que agregar su ID
(está en la URL del archivo: `docs.google.com/spreadsheets/d/<ID>/edit`):

```js
const HOJAS = {
  "2026-12": "1UkMZR-fa1tvm1yXvDQWCZFLMsyE575j6MraSK2qdVmA",
  "2027-01": "<ID del archivo HIRI PRO 44 - Mediciones 2027-01>",
};
```

Cada archivo debe estar compartido como **"Cualquier persona con el enlace: Lector"**.
Si falta el mes actual, el dashboard muestra un aviso amarillo.

### Otros ajustes

| Constante | Qué hace |
|---|---|
| `UBICACION_LAB` | Base del equipo (se muestra si no hay fix de GPS en el periodo cargado). |
| `MIN_ACTIVO` / `HORAS_INACTIVO` | Umbrales de "Atrasado" e "Inactivo". |
| `REFRESCO_MS` | Cada cuánto se consulta la hoja (60 s). |
| `EQUIPOS` | Pestaña y nombres de columna de cada equipo (para agregar otro equipo, copiar una entrada). |
| `INICIO_COMPARACION_UTC` | Desde cuándo se compara HP30 con HP44. |

Para editar: en github.com abre `index.html` → lápiz → cambia → **Commit changes**. GitHub Pages lo
publica solo en ~1 minuto (se publica desde la rama `main`, carpeta raíz).

---

## Estructura

```
├── index.html   ← el dashboard (todo en un archivo)
├── README.md
└── LICENSE
```
