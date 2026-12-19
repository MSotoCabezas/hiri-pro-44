# Dashboard HIRI PRO en vivo (HP44 y HP30) y comparación

**🔗 Ver el dashboard:** https://msotocabezas.github.io/hiri-pro-44/

Página estática con tres pestañas:

- **HP44 en vivo** (`#hp44`): firmware nuevo, media y mediana de cada minuto.
- **HP30 en vivo** (`#hp30`): firmware antiguo 0.3.9.8, una lectura instantánea por envío (pestaña `HP30_ANTIGUO` de la hoja).
- **Comparación HP30 vs HP44** (`#comparar`): completitud, regularidad del envío, calidad de datos (NA, ceros,
  valores pegados, atípicos, orden PM1 ≤ PM2.5 ≤ PM10), concordancia (sesgo, MAE, RMSE, r por minuto y por hora,
  recta de ajuste, % dentro de tolerancia) para PM1, PM2.5, PM10, temperatura y humedad, con series superpuestas,
  dispersión, Bland-Altman, completitud por hora, distribución y diferencia en el tiempo. Se puede elegir si HP44
  aporta su media, su mediana o su PM corregido.

**Referencia SINCA:** la pestaña de comparación incluye la estación SINCA que está junto a los equipos
(PM2.5 horario). Muestra HP44 vs SINCA, HP30 vs SINCA y HP30 vs HP44 en promedios horarios (mínimo 45 de 60 minutos
con dato), con sesgo, MAE, RMSE, r, **R²**, **CCC de Lin**, recta de ajuste y desfase óptimo, y dice qué sensor se
parece más a la referencia (mayor CCC), usando solo las horas en que los tres tienen dato.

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

La vista en vivo muestra:
- PM2.5, PM10 y PM1 (media y mediana del minuto), con la categoría BUENA/REGULAR/MALA/MUY MALA de la pantalla del equipo.
- Temperatura y humedad (SHT31), señal (CSQ), satélites y batería.
- Estado: En línea / Atrasado (>3 min sin datos) / Inactivo (>2 h).
- Mapa con la posición GPS y el recorrido (sin fix: última posición válida o el laboratorio).
- Gráficos de 3 h, 24 h, 3 días y 7 días; los cortes de datos se ven como huecos.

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
