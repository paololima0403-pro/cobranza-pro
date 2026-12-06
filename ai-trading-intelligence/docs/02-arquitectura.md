# 2. Arquitectura

## 2.1 Principios

| Principio | Consecuencia en el diseño |
|---|---|
| **Separación cálculo / interpretación** | Núcleo Python determinista (sin LLM) ↔ capa de IA que solo lee resultados con procedencia |
| **Point-in-time por construcción** | Modelo de datos bitemporal; toda consulta lleva `as_of` |
| **Fail-closed** | Datos dudosos, riesgo desconocido o kill switch activo ⇒ no se generan órdenes |
| **Reproducibilidad** | Cada ejecución guarda: hash del código (git SHA), hash de config, hash del snapshot de datos, semilla |
| **Auditabilidad** | Registro append-only encadenado por hash de cada decisión |
| **Paper-only por diseño** | No existe código de ejecución real; el adaptador de broker valida el endpoint |
| **Local-first y gratuito** | Todo corre en un PC Windows sin servicios de pago ni puertos expuestos |

## 2.2 Vista general

```mermaid
flowchart TB
  subgraph EXT[Fuentes externas - solo lectura]
    ALP[Alpaca Data IEX]
    YF[yfinance - validación]
    CCXT[CCXT público]
    FRED[FRED/ALFRED]
    EDGAR[SEC EDGAR]
    NEWS[GDELT / RSS oficiales / Finnhub]
  end

  subgraph CORE[Núcleo determinista - Python]
    ING[Ingesta y conectores]
    DQ[Calidad de datos y frescura]
    STORE[(Almacén bitemporal<br/>Parquet + DuckDB)]
    IND[Librería de indicadores]
    SCAN[Escáner de mercados]
    NI[Inteligencia de noticias<br/>verificación + sentimiento]
    QE[Motor cuantitativo<br/>entradas, SL/TP, tamaño, EV]
    RISK[Motor de riesgo<br/>límites + kill switch]
    TM[Máquina del tiempo<br/>backtest, WF, MC, DSR, PBO]
    PAPER[Broker simulado / Alpaca Paper]
    AUDIT[(Registro de auditoría<br/>SQLite append-only, hash-chain)]
    REG[(Registro de experimentos<br/>pre-registro + conteo de ensayos)]
  end

  subgraph AI[Capa de IA - interpretación]
    MCP[Servidor MCP local stdio<br/>herramientas de solo lectura]
    SK[Skills por módulo]
    GV[Validador de grounding]
  end

  UI[Dashboard Streamlit + Plotly]

  EXT --> ING --> DQ --> STORE
  STORE --> IND --> SCAN
  STORE --> NI
  SCAN --> QE --> RISK --> PAPER
  NI --> QE
  STORE --> TM
  TM --> REG
  RISK --> AUDIT
  PAPER --> AUDIT
  SCAN --> AUDIT
  CORE --> MCP --> SK --> GV --> UI
  CORE --> UI
```

Flujo crítico: **Dato → Calidad → Indicador → Señal → Cálculo cuantitativo → Validación de riesgo → Orden simulada → Auditoría.** La IA está fuera de este camino: puede leerlo todo, pero no puede crear, modificar ni aprobar señales u órdenes.

## 2.3 Stack tecnológico

| Necesidad | Elección | Motivo / alternativa descartada |
|---|---|---|
| Lenguaje | Python 3.12 | Ecosistema cuantitativo; funciona bien en Windows |
| Entorno y lockfile | `uv` (lock con hashes) | Rápido, reproducible, multiplataforma |
| Cálculo | NumPy, pandas, SciPy | Estándar; Polars opcional más adelante |
| Almacenamiento | Parquet + DuckDB | Sin servidor, columnar, SQL embebido, gratuito |
| Auditoría | SQLite (WAL) con cadena de hashes | Estándar, incluido en Python |
| Calendarios de mercado | `exchange_calendars` | Distinguir festivos de huecos |
| Validación de esquemas | Pydantic v2 | Contratos de datos estrictos |
| Configuración | YAML + Pydantic Settings | Configuración validada y versionada |
| Secretos | `keyring` → Windows Credential Manager | Sin claves en disco ni en `.env` del repo |
| Dashboard | Streamlit + Plotly | Rápido para un laboratorio local; migrable a FastAPI + React después |
| Sentimiento | FinBERT local (`transformers`, CPU) | Gratis y offline; Claude solo para explicaciones |
| IA | Claude vía Skills + servidor MCP (SDK `mcp`, stdio) | Requisito del proyecto |
| Pruebas | pytest, Hypothesis, pytest-cov | Unitarias, de propiedades, regresión |
| Calidad | ruff, mypy (strict en el núcleo) | |
| Seguridad | pip-audit, gitleaks, CycloneDX SBOM, pip-licenses | Auditoría de dependencias y secretos |
| CI | GitHub Actions (`windows-latest` + `ubuntu-latest`) | Gratuito para el volumen previsto |

## 2.4 Estructura del proyecto

```
ai-trading-intelligence/
├── pyproject.toml / uv.lock
├── config/
│   ├── settings.yaml          # parámetros globales (no secretos)
│   ├── sources.yaml           # fuentes permitidas + fecha de verificación de términos
│   ├── risk_limits.yaml       # límites de riesgo (cambios auditados)
│   └── universes/             # universos congelados con fecha
├── src/ati/
│   ├── core/                  # tipos, reloj simulado, ids de procedencia, errores
│   ├── data/                  # conectores, calidad, almacén bitemporal
│   ├── indicators/            # funciones puras de indicadores
│   ├── scanner/               # reglas de detección y ranking
│   ├── news/                  # ingesta, verificación, deduplicación, sentimiento, calendario
│   ├── quant/                 # entradas/salidas, SL/TP, sizing, R:R, EV, exposición
│   ├── risk/                  # límites, kill switch, gates de datos
│   ├── backtest/              # motor event-driven, costes, WF, MC, métricas, DSR, PBO
│   ├── research/              # pre-registro, registro de ensayos, holdout sellado
│   ├── broker/                # broker simulado + adaptador Alpaca **paper**
│   ├── audit/                 # registro hash-chain y verificador
│   ├── mcp_server/            # servidor MCP de solo lectura
│   └── dashboard/             # app Streamlit
├── skills/                    # una Skill por módulo (SKILL.md + references/)
├── strategies/                # estrategias como código + ficha de pre-registro YAML
├── tests/                     # unit, property, integration, invariance, canary, security
└── docs/
```

## 2.5 Módulos

### 2.5.1 Datos (`ati.data`)

**Modelo bitemporal.** Cada registro tiene:

| Campo | Significado |
|---|---|
| `event_time` | Momento al que se refiere el dato (cierre de la barra, fecha del indicador macro) |
| `available_at` | Momento en que el dato era conocible (cierre de barra + latencia; hora de publicación de la noticia; `realtime_start` en ALFRED) |
| `ingested_at` | Momento en que lo descargamos |
| `source`, `source_version` | Proveedor y versión/endpoint |
| `content_hash` | SHA-256 del registro normalizado |

Regla de oro: **`get(..., as_of=t)` solo devuelve filas con `available_at <= t`.** Es la única API de lectura que usa el motor; no existe acceso directo al DataFrame completo desde estrategias.

**Calidad de datos** (cada lote produce un `DataQualityReport`):
- Huecos frente al calendario de la sesión, duplicados, timestamps no monótonos.
- Coherencia OHLC (`low ≤ open,close ≤ high`, volumen ≥ 0).
- Saltos atípicos (retorno > k·σ) marcados, nunca corregidos silenciosamente.
- Conciliación entre fuentes (Alpaca vs yfinance): diferencias > umbral → bandera.
- **Frescura**: edad del último dato vs. umbral por temporalidad (p. ej. 1D: < 1 sesión; 1H: < 2 barras).
- Estado resultante: `OK`, `DEGRADED` (se puede investigar, no operar), `BLOCKED`.

### 2.5.2 Indicadores (`ati.indicators`)

- Funciones **puras** `f(serie, params) -> serie`, sin estado global, causales (solo usan el pasado).
- Conjunto inicial: SMA, EMA, WMA, RSI, MACD, ATR, Bollinger, Donchian, ADX, OBV, VWAP, volatilidad realizada, z-score, rango relativo de volumen.
- Parámetros validados por esquema (rangos permitidos) y versionados.
- Cada indicador tiene: test de valores de referencia, test de invariancia por truncamiento y período de calentamiento declarado (las primeras N barras devuelven `NaN`, nunca valores inventados).

### 2.5.3 Escáner de mercados (`ati.scanner`)

- Entrada: universo congelado × temporalidades (1D, 4H, 1H…) × reglas.
- Las reglas son **declarativas y verificables** (YAML → AST evaluado de forma segura, sin `eval`), p. ej.:
  ```yaml
  id: breakout_donchian_20_v1
  timeframe: 1D
  conditions:
    - close > donchian_high(20).shift(1)
    - volume_rel(20) > 1.5
    - adx(14) > 20
  regime_filter: realized_vol(20) < percentile(realized_vol(20), 252, 90)
  ```
- Salida: `ScanHit` con regla, valores de cada condición, `data_snapshot_id` y estado de calidad. Si el estado no es `OK`, el hit se emite como **informativo** y no puede pasar al motor cuantitativo.
- Detección de tendencia, volumen, volatilidad y patrones (rupturas, cruces, compresión de volatilidad, divergencias) implementada como reglas, no como juicio de la IA.

### 2.5.4 Inteligencia de noticias (`ati.news`)

Pipeline:
1. **Ingesta** solo desde dominios en `sources.yaml` (lista blanca con nivel de confianza: primaria oficial, agencia, medio, agregador).
2. **Normalización**: URL canónica, título, `published_at` (de la fuente), `ingested_at`, idioma, entidades (tickers por diccionario, no por IA).
3. **Verificación**:
   - `published_at` presente y plausible (no en el futuro, no anterior al evento referido).
   - Antigüedad máxima configurable; noticias viejas re-publicadas se detectan por hash de contenido/título similar (deduplicación por *simhash*).
   - Corroboración: un evento "de alto impacto" requiere fuente primaria **o** ≥ 2 fuentes independientes.
   - Estado: `VERIFIED`, `UNVERIFIED`, `REJECTED` (con motivo).
4. **Relevancia**: coincidencia de entidad + tipo de evento + cercanía temporal.
5. **Sentimiento**: FinBERT (score + confianza) solo sobre `VERIFIED`; se guarda versión del modelo.
6. **Calendario económico**: construido de calendarios oficiales; genera ventanas de "evento de alto impacto" que el motor de riesgo puede usar para bloquear nuevas entradas.

En backtests, una noticia solo es visible a partir de su `available_at` (= `max(published_at, ingested_at real si se descargó en vivo)`); para histórico, se usa `published_at` + latencia conservadora configurable.

### 2.5.5 Motor cuantitativo (`ati.quant`)

Funciones deterministas, documentadas con su fórmula:

| Cálculo | Definición |
|---|---|
| Entrada hipotética | Próxima apertura tras la señal (por defecto) o precio límite; nunca el cierre de la barra que generó la señal |
| Stop loss | Por ATR (`entry − k·ATR`), estructura (mínimo de N barras) o % fijo — declarado en la estrategia |
| Take profit | Múltiplo de R, nivel técnico o trailing — declarado |
| Riesgo por operación | `R = |entry − stop| × cantidad + costes estimados` |
| Tamaño de posición | Fraccional fijo: `qty = floor((equity × risk_pct) / |entry − stop|)`, recortado por límites de exposición y liquidez (≤ x % del volumen medio) |
| Relación R:B | `|tp − entry| / |entry − stop|` (informativa; no implica probabilidad) |
| Valor esperado | `EV = p̂·G − (1−p̂)·P − costes`, con `p̂`, `G`, `P` **estimados solo desde backtest fuera de muestra** y reportados con intervalo de confianza; si no hay estimación válida, `EV = desconocido` |
| Exposición acumulada | Bruta, neta, por activo, sector y factor de correlación; riesgo agregado si todos los stops se ejecutan |

### 2.5.6 Máquina del tiempo (`ati.backtest`, `ati.research`)

- **Motor event-driven** con reloj simulado: en cada paso la estrategia recibe solo `as_of(t)`. Órdenes generadas en `t` se ejecutan como pronto en `t+1`.
- **Modelo de costes** (obligatorio, nunca a cero por defecto): comisión, spread (mitad por lado), deslizamiento proporcional a volatilidad/ATR y a tamaño relativo al volumen, *gap* en stops (el stop se ejecuta al peor de stop y apertura), coste de financiación/préstamo para cortos.
- **Walk-forward** (anclado y móvil) con purga y embargo.
- **Monte Carlo**: bootstrap por bloques de retornos, remuestreo de operaciones, permutación de signos y estrategias de entrada aleatoria con la misma frecuencia (distribución nula).
- **Métricas**: CAGR, volatilidad, Sharpe, Sortino, Calmar, drawdown máximo y duración, profit factor, expectancia, tasa de acierto, exposición media, turnover, nº de operaciones, con intervalos de confianza bootstrap.
- **Anti-sobreajuste**: registro de ensayos, DSR, PBO (CSCV), holdout sellado. Detalle en [Protocolo científico](03-protocolo-cientifico.md).

### 2.5.7 Riesgo (`ati.risk`) — ver [documento 4](04-riesgo-y-seguridad.md)

Pre-trade checks en cadena; cualquier fallo rechaza la orden con motivo auditado.

### 2.5.8 Broker (`ati.broker`)

- `SimBroker` (por defecto): llena órdenes contra datos en vivo con el mismo modelo de costes del backtest.
- `AlpacaPaperBroker` (opcional): solo acepta `https://paper-api.alpaca.markets`. Validación en tres capas: constante en código, validación de configuración y comprobación en arranque. Cualquier otra URL ⇒ excepción y arranque abortado.

### 2.5.9 Auditoría (`ati.audit`)

- Tabla append-only: `seq, ts_utc, actor (module|user|ai), event_type, payload_json, prev_hash, hash`.
- `hash = SHA256(prev_hash || canonical_json(registro))`. Comando `ati audit verify` recorre la cadena y detecta manipulación.
- Eventos: señales, rechazos de riesgo, órdenes, ejecuciones, cambios de configuración, activación del kill switch, apertura del holdout, ejecuciones de backtest, respuestas de IA (prompt hash + herramientas usadas).

### 2.5.10 Dashboard (`ati.dashboard`)

Páginas: Estado del sistema (frescura, kill switch, límites) · Escáner · Noticias y calendario · Señales y órdenes simuladas · Cartera paper · Laboratorio (backtests, WF, MC, DSR/PBO) · Auditoría · Asistente IA.

- Gráficos interactivos Plotly (velas + indicadores + señales + SL/TP).
- Curva de equity y *underwater* (drawdown) siempre junto a benchmark (buy & hold) y banda de la distribución nula de Monte Carlo.
- Toda métrica muestra su intervalo de confianza y la bandera de evidencia (ver protocolo).
- El dashboard es de solo lectura salvo: kill switch, aprobación manual de órdenes paper (opcional) y lanzamiento de experimentos pre-registrados.

## 2.6 Integración con Claude

### 2.6.1 Reparto de responsabilidades

| Núcleo determinista | Claude |
|---|---|
| Descarga y valida datos | Explica qué significan los resultados |
| Calcula indicadores, señales, tamaños, métricas | Resume noticias **verificadas** con cita a su URL y fecha |
| Aplica límites de riesgo y kill switch | Señala advertencias (pocas operaciones, PBO alto, datos degradados) |
| Ejecuta backtests y tests estadísticos | Redacta informes a partir de salidas de herramientas |
| Decide (por reglas) | **Nunca** decide, calcula, predice precios ni inventa datos |

### 2.6.2 Servidor MCP local (`ati.mcp_server`)

- Transporte **stdio** (sin red), proceso local en Windows.
- Herramientas de **solo lectura** que devuelven JSON con `provenance` (`snapshot_id`, `run_id`, `source`, `as_of`, `quality_status`):
  - `get_system_status`, `get_scan_results`, `get_instrument_snapshot`
  - `get_verified_news`, `get_economic_calendar`
  - `compute_position_plan` (determinista, no envía órdenes)
  - `get_backtest_report`, `get_walkforward_report`, `get_montecarlo_report`, `get_evidence_verdict`
  - `get_risk_state`, `get_audit_events`
- **No hay herramientas para enviar órdenes, cambiar límites, desactivar el kill switch ni abrir el holdout.** Esas acciones solo existen en el CLI/dashboard con acción humana.
- Cada llamada queda en auditoría.

### 2.6.3 Skills (una por módulo)

```
skills/
├── market-scanner/SKILL.md        # interpretar hits del escáner
├── news-intelligence/SKILL.md     # resumir noticias verificadas y calendario
├── quant-engine/SKILL.md          # explicar planes de posición y EV
├── time-machine/SKILL.md          # interpretar backtests, WF, MC, DSR, PBO
├── risk-manager/SKILL.md          # explicar estado de riesgo y bloqueos
└── lab-reporter/SKILL.md          # informe de evidencia para el dashboard
```

Reglas comunes en cada `SKILL.md`:
1. Todo número citado debe proceder de una salida de herramienta de esta sesión e incluir su `snapshot_id`/`run_id`.
2. Si un dato no está disponible o `quality_status != OK`, responder "dato no disponible / degradado" y no estimarlo.
3. Prohibido: predecir precios, recomendar comprar/vender, afirmar rentabilidad futura, citar noticias no devueltas por `get_verified_news`.
4. Lenguaje probabilístico y con incertidumbre; mencionar siempre limitaciones (sesgo de supervivencia, tamaño de muestra, costes).

### 2.6.4 Validador de grounding

Capa determinista que procesa cada respuesta de la IA antes de mostrarla:
- Extrae números, tickers, fechas y URLs del texto.
- Comprueba que cada uno aparece en las salidas de herramientas de esa sesión (con tolerancia de redondeo declarada).
- Elementos no respaldados ⇒ la respuesta se marca `UNGROUNDED`, se bloquea y se registra. El usuario ve la salida cruda de las herramientas en su lugar.

## 2.7 Contratos de datos clave (resumen)

```python
class Bar(BaseModel):
    symbol: str; timeframe: str
    event_time: datetime; available_at: datetime
    open: Decimal; high: Decimal; low: Decimal; close: Decimal; volume: Decimal
    source: str; content_hash: str

class Signal(BaseModel):
    signal_id: str; strategy_id: str; strategy_version: str
    symbol: str; side: Literal["long", "short"]
    generated_at: datetime; data_snapshot_id: str
    rule_values: dict[str, float]; quality_status: Literal["OK"]

class PositionPlan(BaseModel):
    signal_id: str; entry: Decimal; stop: Decimal; take_profit: Decimal | None
    qty: Decimal; risk_amount: Decimal; rr_ratio: Decimal
    expected_value: Decimal | None; ev_ci95: tuple[Decimal, Decimal] | None
    cost_estimate: Decimal

class RiskDecision(BaseModel):
    plan_id: str; approved: bool; checks: list[CheckResult]; decided_at: datetime
```

## 2.8 Decisiones registradas

- [ADR-0001 Paper trading exclusivo](adr/0001-paper-trading-exclusivo.md)
- [ADR-0002 Motor de backtest propio con oráculos de prueba](adr/0002-motor-backtest-propio.md)
- [ADR-0003 IA fuera del camino de decisión](adr/0003-ia-fuera-del-camino-de-decision.md)
- [ADR-0004 Repositorio dedicado](adr/0004-repositorio-dedicado.md)
