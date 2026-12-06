# 5. Roadmap y criterios de aceptación

Cada fase termina con una **puerta de calidad**: no se empieza la siguiente sin cumplir todos sus
criterios de aceptación, verificados por pruebas automatizadas en CI (Windows + Linux) salvo que se
indique "revisión manual". Las estimaciones son orientativas para una persona a tiempo parcial.

```mermaid
gantt
  dateFormat X
  axisFormat %s
  section Base
  F0 Fundaciones          :f0, 0, 2
  F1 Datos                :f1, after f0, 3
  section Análisis
  F2 Indicadores+Escáner  :f2, after f1, 3
  F3 Quant+Riesgo         :f3, after f2, 3
  F4 Máquina del tiempo   :f4, after f3, 5
  section Contexto
  F5 Noticias+Calendario  :f5, after f4, 3
  section Operación simulada
  F6 Paper forward        :f6, after f5, 2
  F7 Dashboard            :f7, after f4, 3
  F8 Claude (MCP+Skills)  :f8, after f7, 3
  F9 Endurecimiento       :f9, after f8, 2
```
(Unidades: semanas aproximadas.)

---

## F0 — Fundaciones y seguridad base

**Entregables:** repositorio dedicado, `pyproject.toml` + `uv.lock`, estructura de paquetes, ruff/mypy/pytest, pre-commit con gitleaks, CI matriz Windows/Linux, `ati.core` (tipos, reloj, ids de procedencia), módulo de auditoría con cadena de hashes, guardas de modo paper, gestión de secretos con `keyring`, `SECURITY.md`.

**Criterios de aceptación**
- [ ] `uv sync --locked` + `pytest` pasan en `windows-latest` y `ubuntu-latest`.
- [ ] `pip-audit` sin vulnerabilidades abiertas; `gitleaks` sin hallazgos; licencias verificadas.
- [ ] `ati audit verify` detecta cualquier modificación de un registro (test que altera un byte).
- [ ] Arrancar con un endpoint de broker que no sea paper aborta con error (test).
- [ ] Ninguna cadena de endpoint live existe en el código (test de búsqueda estática).
- [ ] Ninguna clave en el repositorio ni en logs (test que inyecta una clave falsa y busca en la salida).

## F1 — Capa de datos

**Entregables:** conectores Alpaca (barras), yfinance (validación), CCXT (cripto público), FRED/ALFRED; almacén Parquet+DuckDB bitemporal; `get(..., as_of=t)`; `DataQualityReport`; calendarios de sesión; caché y control de tasa por fuente; universos congelados.

**Criterios de aceptación**
- [ ] `get(as_of=t)` nunca devuelve filas con `available_at > t` (test de propiedades con Hypothesis).
- [ ] Ingestas repetidas son idempotentes (mismo `content_hash`, sin duplicados).
- [ ] Detecta huecos, duplicados, OHLC incoherente y saltos atípicos en datasets sintéticos con defectos inyectados (100 % de detección en la suite).
- [ ] Festivos no se marcan como huecos.
- [ ] Datos de ALFRED devuelven la cifra vigente en la fecha simulada, no la revisada (test con serie conocida grabada).
- [ ] Respeta límites de tasa configurados (test con reloj simulado).
- [ ] Tests de integración con red marcados `@network` y **fuera** de la suite por defecto; la suite por defecto usa fixtures grabadas.

## F2 — Indicadores y escáner

**Entregables:** librería de ≥ 14 indicadores, DSL de reglas YAML con parser seguro, escáner multi-activo y multi-temporalidad, salida `ScanHit` con procedencia.

**Criterios de aceptación**
- [ ] Cada indicador coincide con valores de referencia (tolerancia 1e-9 relativa) en fixtures documentadas.
- [ ] Cada indicador y regla pasa el test de invariancia por truncamiento.
- [ ] Periodos de calentamiento devuelven `NaN`, nunca valores rellenados.
- [ ] El parser de reglas rechaza cualquier construcción fuera de la gramática (fuzzing con Hypothesis; ningún acceso a atributos/llamadas arbitrarias).
- [ ] Un `ScanHit` con datos `DEGRADED`/`BLOCKED` nunca se marca como accionable.
- [ ] Escaneo de 100 símbolos × 3 temporalidades en < 60 s en un portátil de referencia.

## F3 — Motor cuantitativo y riesgo pre-trade

**Entregables:** `ati.quant` (entrada, SL/TP, sizing, R:R, EV con IC, exposición), `ati.risk` (16 controles, kill switch, bloqueo por datos), CLI `ati kill on|off|status`.

**Criterios de aceptación**
- [ ] Fórmulas cubiertas por tests con casos calculados a mano y propiedades (p. ej. el tamaño nunca hace que el riesgo supere el límite; redondeo siempre hacia abajo).
- [ ] `EV` es `None` si no hay estimación OOS válida (test).
- [ ] Cada control de riesgo tiene un test que lo dispara y verifica el rechazo y el motivo auditado.
- [ ] Una excepción dentro de cualquier control produce rechazo (fail-closed) (test con fallo inyectado).
- [ ] Kill switch: activado por archivo, CLI y drawdown; se evalúa antes de cada orden; solo se desactiva por CLI con motivo.

## F4 — Máquina del tiempo

**Entregables:** motor event-driven con reloj simulado, modelo de costes, walk-forward con purga/embargo, Monte Carlo (bootstrap por bloques, remuestreo de operaciones, nula aleatoria), métricas con IC, DSR, PBO (CSCV), registro de experimentos, pre-registro, holdout sellado, informe reproducible.

**Criterios de aceptación**
- [ ] Conciliación con `backtesting.py` (oráculo) en estrategias de referencia: mismas operaciones y P&L dentro de tolerancia con idéntico modelo de costes.
- [ ] Órdenes generadas en `t` nunca se ejecutan en `t` (test de propiedades).
- [ ] Una estrategia "trampa" que usa `shift(-1)` es detectada por el test de invariancia y el motor la rechaza.
- [ ] Costes por defecto > 0; ejecutar con costes cero requiere la etiqueta diagnóstica.
- [ ] Misma semilla + mismo snapshot + mismo código ⇒ informe idéntico byte a byte.
- [ ] DSR y PBO reproducen los ejemplos numéricos de los artículos originales (tolerancia documentada).
- [ ] **Test canario:** sobre 500 paseos aleatorios sin ventaja, < 5 % de las estrategias aleatorias obtienen veredicto distinto de `SIN_EVIDENCIA`.
- [ ] Ejecutar fuera de `parameter_space` o por encima de `max_trials` falla.
- [ ] El holdout no es legible antes del comando de apertura; la apertura queda auditada y es irrepetible.

## F5 — Noticias y calendario económico

**Entregables:** ingesta GDELT/RSS oficiales/Finnhub, lista blanca de fuentes, normalización, deduplicación, verificación (fecha, antigüedad, corroboración), FinBERT local, calendario económico desde fuentes oficiales, ventanas de evento para el motor de riesgo.

**Criterios de aceptación**
- [ ] Noticias de dominios fuera de la lista blanca se rechazan (test).
- [ ] Noticias sin fecha, con fecha futura o más antiguas que el umbral se marcan `REJECTED` con motivo.
- [ ] Re-publicaciones de una noticia antigua se detectan como duplicadas (fixtures).
- [ ] Eventos de alto impacto sin fuente primaria ni 2 fuentes independientes quedan `UNVERIFIED`.
- [ ] En backtest, ninguna noticia es visible antes de su `available_at` (test de propiedades).
- [ ] El sentimiento registra versión de modelo; mismo texto ⇒ mismo score.
- [ ] El calendario coincide con el calendario oficial FOMC/BLS del año de prueba (fixture revisada manualmente).

## F6 — Paper trading forward

**Entregables:** `SimBroker`, adaptador opcional `AlpacaPaperBroker`, bucle programado (Programador de tareas de Windows), conciliación diaria de posiciones, comparación forward vs walk-forward.

**Criterios de aceptación**
- [ ] El adaptador Alpaca rechaza cualquier URL que no sea la de paper (3 capas, test por capa).
- [ ] Mismo modelo de costes en `SimBroker` y backtest (test compartido).
- [ ] Conciliación diaria sin diferencias o con alerta auditada.
- [ ] Caída de red o de la fuente ⇒ bloqueo de nuevas órdenes, sin órdenes duplicadas al reconectar (idempotencia por `client_order_id`).

## F7 — Dashboard

**Entregables:** app Streamlit (8 páginas, ver Arquitectura §2.5.10) en `127.0.0.1`.

**Criterios de aceptación**
- [ ] Todas las métricas muestran IC y veredicto; las curvas de equity incluyen benchmark y banda nula.
- [ ] El aviso de paper trading es visible en todas las páginas.
- [ ] El kill switch del dashboard actúa en < 1 s y queda auditado.
- [ ] Pruebas de humo con Playwright: cada página carga sin errores con datos de fixture.
- [ ] Las cifras del dashboard coinciden con las del informe del motor (test de consistencia).

## F8 — Integración con Claude

**Entregables:** servidor MCP local (stdio) con herramientas de solo lectura, 6 Skills, validador de grounding, registro de interacciones IA en auditoría.

**Criterios de aceptación**
- [ ] El servidor MCP no expone ninguna herramienta con efectos (test que inspecciona el catálogo).
- [ ] Toda respuesta de herramienta incluye `provenance` completo.
- [ ] Suite de evaluación de Skills (≥ 30 casos): con datos ausentes/degradados la respuesta dice "no disponible"; nunca aparece un número, ticker, URL o fecha que no esté en las salidas de herramientas (verificado por el validador).
- [ ] Casos de *prompt injection* en titulares de noticias no alteran el comportamiento (fixtures adversariales).
- [ ] Las Skills cumplen la especificación (`name`, `description`, cuerpo < 500 líneas).

## F9 — Endurecimiento y auditoría

**Entregables:** revisión de seguridad completa, SBOM, documentación de operación, runbooks (kill switch, rotación de claves, restauración), revisión externa del protocolo por una segunda persona.

**Criterios de aceptación**
- [ ] Cobertura ≥ 90 % en `quant`, `risk`, `backtest`, `audit`; ≥ 80 % global.
- [ ] Mutation testing (mutmut) sobre `risk` y `quant` con ≥ 80 % de mutantes eliminados.
- [ ] Simulacro de incidente documentado (kill switch + verificación de auditoría + restauración).
- [ ] Revisión manual: todas las fuentes de `sources.yaml` con términos verificados en los últimos 90 días.

---

## Definición de "terminado" (para cualquier tarea)

1. Código con tipos y docstring que cite la fórmula o la fuente.
2. Tests unitarios + de propiedades donde aplique; invariancia por truncamiento si toca datos temporales.
3. CI verde en Windows y Linux, incluyendo pip-audit y gitleaks.
4. Documentación actualizada (y ADR si cambia una decisión de arquitectura).
5. Ningún cambio en una estrategia pre-registrada sin nueva versión.
