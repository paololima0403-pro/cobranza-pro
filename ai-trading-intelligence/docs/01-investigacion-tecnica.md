# 1. Investigación técnica

Fecha de la investigación: 2026-12-06. Las condiciones de servicio, límites y precios de proveedores
cambian con frecuencia: **cada dato marcado "verificar" debe confirmarse en la documentación oficial
antes de implementarse**, y la verificación debe quedar registrada en `config/sources.yaml`
(fecha, URL, persona que verificó).

Leyenda de confianza: **[O]** documentación oficial consultada · **[S]** fuente secundaria · **[V]** verificar antes de usar.

---

## 1.1 Fuentes de datos de mercado (gratuitas)

| Fuente | Cobertura | Ventajas | Limitaciones | Uso propuesto |
|---|---|---|---|---|
| **Alpaca Market Data (plan gratuito)** | Acciones/ETF EE. UU., cripto | API oficial y documentada; misma cuenta que paper trading; real-time IEX vía WebSocket [O] | Plan gratuito solo **IEX** (un único exchange, ~2–3 % del volumen consolidado → volumen y OHLC no representativos del mercado completo); no se puede consultar los últimos 15 min del feed SIP [O]; límite de peticiones (~200/min según fuentes secundarias) [S][V] | Fuente primaria de barras para acciones EE. UU. y para paper trading |
| **yfinance** (librería no oficial sobre Yahoo Finance) | Global, acciones, ETF, índices, FX | Gratis, cobertura amplia, histórico largo | No oficial: Yahoo cerró su API en 2017; límites no publicados, errores 429 frecuentes; la propia librería indica uso personal y remite a los términos de Yahoo [S]; los endpoints pueden cambiar sin aviso; ajustes de splits/dividendos aplicados retroactivamente | **Solo investigación personal y validación cruzada**. Nunca fuente única. Con caché y pausas obligatorias |
| **CCXT** (endpoints públicos de exchanges cripto) | Cripto spot | Sin claves para OHLCV público; muchos exchanges | Cada exchange tiene su propio límite y calidad; mercado 24/7 con huecos | Fuente para cripto (solo lectura pública) |
| **FRED / ALFRED** (Fed de St. Louis) | Macro EE. UU. | Oficial, gratuita con API key; **ALFRED guarda vintages** (`realtime_start`, `realtime_end`, `fred/series/vintagedates`) [O] | Requiere API key; algunas series tienen licencias de terceros | Datos macro **point-in-time** (evita usar cifras revisadas que no existían en la fecha simulada) |
| **SEC EDGAR** | Filings EE. UU. (8-K, 10-Q, 10-K) | Oficial y gratuita; máx. **10 req/s** y `User-Agent` declarado obligatorio [O] | Sin `User-Agent` correcto devuelve 403 | Eventos corporativos verificables con fecha de publicación exacta |

### Hallazgos críticos sobre datos

1. **Sesgo de supervivencia.** Ninguna fuente gratuita ofrece de forma fiable el universo histórico con empresas deslistadas. Consecuencia: los backtests sobre acciones individuales sobreestiman resultados. Mitigación: (a) preferir universos fijos y amplios (ETF líquidos, índices), (b) congelar el universo con fecha, (c) marcar todo informe con la bandera `survivorship_bias: uncorrected`.
2. **Precios ajustados retroactivamente.** Un precio "ajustado" hoy no es el que se veía en la fecha simulada. Se almacenan precios brutos + eventos corporativos y el ajuste se calcula en el instante simulado.
3. **IEX ≠ mercado consolidado.** El volumen del plan gratuito de Alpaca no debe usarse como volumen de mercado en indicadores de volumen sin advertencia; se valida contra otra fuente.
4. **Zona horaria y calendarios.** Todo se almacena en UTC; los calendarios de sesión se obtienen de `exchange_calendars` (open source) para no confundir festivos con huecos de datos.

## 1.2 Noticias y calendario económico

| Fuente | Tipo | Notas |
|---|---|---|
| **GDELT DOC 2.0 API** | Agregador global de noticias | Abierta, sin autenticación [S]; ventana por defecto de 3 meses ampliable con `timespan` [O blog GDELT]; calidad heterogénea de medios → requiere lista de dominios permitidos |
| **RSS/comunicados oficiales** (Fed, BLS, BEA, BCE, SEC) | Fuente primaria | Máxima fiabilidad, fecha de publicación oficial; formatos distintos por organismo |
| **Finnhub (plan gratuito)** | Noticias por empresa | ~60 llamadas/min, uso personal no comercial [S][V]; **el calendario económico figura como Premium** [S][V] |
| **FRED `releases/dates`** | Calendario de publicaciones macro | Oficial; sirve para construir el calendario económico gratis [V] |
| **Alpha Vantage** | Noticias + sentimiento | Plan gratuito muy limitado (cifras contradictorias en fuentes) [V] |

**Decisión:** el calendario económico se construye a partir de **calendarios oficiales** (FOMC, BLS, BEA, FRED releases) y no de un proveedor de pago. Las noticias pasan por un pipeline de verificación (ver Arquitectura §2.5).

### Análisis de sentimiento

- **FinBERT (ProsusAI)**: modelo local open source entrenado en Financial PhraseBank/FiQA [O paper arXiv:1908.10063]. Limitaciones documentadas por terceros: solo inglés, textos cortos, sensible a erratas (cambios de predicción del 6–10 % al introducir typos según escaneos Giskard) [S]. Licencia a **[V]**.
- **Claude**: útil para resumir y explicar, **no** como fuente de señales numéricas. Toda salida de sentimiento usada en una estrategia debe pasar por el mismo protocolo científico que cualquier otra variable.
- Regla: el sentimiento es una **variable candidata**, no una señal. No se le concede valor predictivo hasta que se demuestre fuera de muestra.

## 1.3 Frameworks de backtesting y trading open source

| Proyecto | Lenguaje / licencia | Fortalezas | Limitaciones relevantes para nosotros |
|---|---|---|---|
| **Backtrader** | Python / GPL-3.0 | Event-driven, muy conocido, live trading | Desarrollo prácticamente detenido [S]; GPL condiciona la distribución; lento en barridos grandes |
| **vectorbt** (open source) | Python / Apache-2.0 + Commons Clause [V] | Muy rápido (vectorizado, Numba) para barridos de parámetros | Facilita probar miles de combinaciones → **multiplica el riesgo de sobreajuste** si no se cuentan los ensayos; el modelo vectorizado facilita el look-ahead accidental (desplazamientos olvidados); sin ejecución live nativa [S] |
| **backtesting.py** | Python / AGPL-3.0 [V] | API simple, buena para validar resultados | Un activo por vez; AGPL |
| **NautilusTrader** | Rust + Python / LGPL-3.0 | Motor event-driven de grado producción, mismo código backtest/live, multi-activo [S] | Curva de aprendizaje alta; sobredimensionado para la Fase 1 |
| **LEAN (QuantConnect)** | C# + Python / Apache-2.0 | Muy completo; datos minuto multi-año | Pesado de ejecutar en local; orientado a su nube; datos locales a cargo del usuario |
| **Freqtrade** | Python / GPL-3.0 | Solo cripto; incluye `lookahead-analysis` y `recursive-analysis` para detectar sesgos [O código] | Limitado a cripto; su detector solo valida las operaciones que analiza y exige un mínimo de señales [O] |
| **Qlib (Microsoft)** | Python / MIT | Plataforma de investigación ML cuantitativa | Centrada en ML sobre acciones chinas por defecto; compleja; [V] estado de mantenimiento |

### Lecciones extraídas

1. **Ninguno impone disciplina estadística.** Todos permiten optimizar hasta encontrar un backtest bonito. Ninguno cuenta los ensayos ni aplica Deflated Sharpe Ratio o PBO por defecto. Esa es la principal brecha que cubrirá este laboratorio.
2. **El detector de look-ahead de Freqtrade** (recalcular con datos truncados y comparar) es una idea excelente; la adoptamos como **test de invariancia por truncamiento** aplicable a cualquier indicador/estrategia.
3. **Velocidad vs. corrección.** Los motores vectorizados son rápidos pero propensos a errores sutiles; los event-driven son más lentos pero más fieles. Decisión: motor event-driven propio, pequeño y auditable, y uso de `backtesting.py` solo como **oráculo de pruebas** (no se distribuye) para conciliar resultados.

## 1.4 Fundamentos estadísticos (literatura)

- **Deflated Sharpe Ratio (DSR)** — Bailey & López de Prado (2014), *Journal of Portfolio Management*. Corrige el Sharpe por sesgo de selección bajo pruebas múltiples y por no-normalidad (asimetría, curtosis). SSRN 2460551.
- **Probability of Backtest Overfitting (PBO) mediante CSCV** — Bailey, Borwein, López de Prado & Zhu, *Journal of Computational Finance*. PBO = probabilidad de que la configuración mejor in-sample quede por debajo de la mediana fuera de muestra. SSRN 2326253.
- **Walk-forward / purged & embargoed CV** — López de Prado, *Advances in Financial Machine Learning* (2018): purga de solapamientos y embargo entre train/test.
- **White's Reality Check / Hansen SPA** — contraste de si la mejor estrategia supera a un benchmark tras considerar todas las probadas (fase posterior).

## 1.5 Integración con Claude

- **Agent Skills**: carpeta con `SKILL.md` (frontmatter con `name` ≤64 caracteres en minúsculas/guiones y `description`), y opcionalmente `scripts/`, `references/`, `assets/`; cuerpo recomendado < 500 líneas [O agentskills.io, platform.claude.com].
- **Model Context Protocol (MCP)**: revisión estable más reciente 2026-07-28 [S][V]; transporte HTTP+SSE marcado como obsoleto a favor de Streamable HTTP [O changelog]. Para uso local en Windows usaremos **transporte stdio** (sin puertos abiertos). SDK oficial de Python (`mcp`).
- Principio de diseño: las Skills orquestan y explican; los **cálculos viven en el servidor MCP / librería Python** y se devuelven con identificador de procedencia.

## 1.6 Seguridad de dependencias

- **pip-audit** (PyPA): audita vulnerabilidades conocidas contra PyPI/OSV; no detecta paquetes maliciosos ni analiza código [O]. Se complementa con: lockfile con hashes, revisión manual de dependencias nuevas, `gitleaks` para secretos, SBOM CycloneDX, y licencias verificadas.

## 1.7 Fuentes consultadas

- Alpaca — [About Market Data API](https://docs.alpaca.markets/docs/market-data), [Paper Trading](https://docs.alpaca.markets/us/v1.1/docs/paper-trading)
- yfinance — [Repositorio y README](https://github.com/ranaroussi/yfinance), [discusión de rate limit #2431](https://github.com/ranaroussi/yfinance/discussions/2431)
- SEC — [Accessing EDGAR Data](https://www.sec.gov/os/accessing-edgar-data)
- FRED — [series/observations](https://fred.stlouisfed.org/docs/api/fred/series_observations.html), [real-time periods](https://fred.stlouisfed.org/docs/api/fred/realtime_period.html), [vintagedates](https://fred.stlouisfed.org/docs/api/fred/series_vintagedates.html), [FRED vs ALFRED](https://fred.stlouisfed.org/docs/api/fred/fred_vs_alfred.html)
- GDELT — [DOC 2.0 API debuts](https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/), [actualizaciones de ventana temporal](https://blog.gdeltproject.org/doc-2-0-updates-1-5-year-searching-and-updated-mobile-interface/)
- Finnhub — [Pricing](https://finnhub.io/pricing)
- FinBERT — [arXiv:1908.10063](https://arxiv.org/pdf/1908.10063.pdf)
- Freqtrade — [lookahead-analysis](https://codeclimate.com/github/freqtrade/freqtrade/docs/lookahead-analysis.md/source)
- NautilusTrader — [nautilus-backtest](https://docs.rs/crate/nautilus-backtest/0.56.0)
- Comparativas (secundarias) — [Python backtesting libraries 2026](https://rmbell09-lang.github.io/tradesight/blog/python-backtesting-libraries-2026.html), [QuantConnect vs Backtrader vs vectorbt](https://dev.to/pickuma/quantconnect-vs-backtrader-vs-vectorbt-which-to-start-with-in-2026-4954)
- Estadística — [The Deflated Sharpe Ratio (SSRN 2460551)](https://papers.ssrn.com/abstract=2460551), [The Probability of Backtest Overfitting (SSRN 2326253)](https://papers.ssrn.com/abstract=2326253)
- Claude — [Agent Skills overview](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview), [Skill authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices), [Agent Skills spec](https://agentskills.io/specification), [MCP specification](https://modelcontextprotocol.io/specification/latest), [MCP changelog](https://modelcontextprotocol.io/specification/latest/changelog)
- Seguridad — [pip-audit](https://pypi.org/project/pip-audit)
