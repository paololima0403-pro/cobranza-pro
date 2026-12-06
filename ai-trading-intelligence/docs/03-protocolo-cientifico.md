# 3. Protocolo científico

Este protocolo es el corazón del laboratorio. Su objetivo es que **sea fácil concluir "no hay ventaja"
y muy difícil engañarse a uno mismo**.

## 3.1 Ciclo de vida de una hipótesis

```mermaid
stateDiagram-v2
  [*] --> Borrador
  Borrador --> PreRegistrada: ficha YAML firmada por hash y commit
  PreRegistrada --> Exploracion: solo datos de entrenamiento
  Exploracion --> WalkForward: parámetros congelados
  WalkForward --> Rechazada: no supera criterios
  WalkForward --> Holdout: supera criterios
  Holdout --> Rechazada: no supera criterios
  Holdout --> ForwardPaper: supera criterios
  ForwardPaper --> Rechazada
  ForwardPaper --> EvidenciaPreliminar
  Rechazada --> [*]
  EvidenciaPreliminar --> [*]
```

Una estrategia **rechazada no se "arregla"**: cualquier cambio crea una **nueva versión** con nueva ficha de pre-registro, y los ensayos de la anterior siguen contando para la corrección por pruebas múltiples.

## 3.2 Pre-registro

Antes de mirar resultados se crea `strategies/<id>/preregistration.yaml`:

```yaml
strategy_id: breakout_donchian_20
version: 1
hypothesis: >
  Las rupturas del máximo de 20 sesiones con volumen relativo > 1.5 en ETF líquidos
  generan rendimiento a 10 sesiones superior al de entradas aleatorias de igual frecuencia.
economic_rationale: "Momentum de corto plazo por difusión lenta de información."
universe: universes/us_etf_liquid_2026-12-01.yaml
timeframe: 1D
data_split:
  train: [2010-01-01, 2018-12-31]
  walkforward: [2019-01-01, 2023-12-31]
  holdout_sealed: [2024-01-01, 2025-12-31]
parameter_space:            # todo lo que se va a probar, declarado de antemano
  lookback: [10, 20, 55]
  vol_rel_min: [1.2, 1.5, 2.0]
max_trials: 9
costs_model: costs/us_equities_conservative_v1.yaml
benchmark: [buy_and_hold_universe_eqw, random_entry_same_frequency]
primary_metric: sharpe_net
success_criteria: default_v1   # ver §3.6
```

- El hash SHA-256 de la ficha se registra en auditoría y en el registro de experimentos **antes** de cualquier ejecución.
- El motor se niega a ejecutar combinaciones fuera de `parameter_space` o por encima de `max_trials`.

## 3.3 Registro de ensayos

- Cada ejecución (incluidas las fallidas, abortadas y las de exploración) recibe un `trial_id` y se guarda con su configuración y resultado.
- `N_trials` efectivo por familia de hipótesis alimenta el DSR. Borrar ensayos no es posible (auditoría encadenada).

## 3.4 Prevención de información futura

| Riesgo | Control |
|---|---|
| Usar el cierre de la barra de la señal como precio de entrada | Ejecución como pronto en `t+1` (apertura), forzado por el motor |
| Indicadores que miran adelante (`shift(-1)`, `center=True`, normalizaciones con toda la serie) | Test de **invariancia por truncamiento** obligatorio para cada indicador y estrategia |
| Datos macro revisados | ALFRED con vintages; `available_at = realtime_start` |
| Precios ajustados retroactivamente | Precios brutos + eventos corporativos aplicados `as_of` |
| Noticias publicadas después del evento simulado | Visibilidad desde `available_at`, latencia conservadora |
| Universo elegido con conocimiento actual | Universos congelados con fecha; bandera de sesgo de supervivencia |
| Normalización/estandarización con estadísticos globales | Solo ventanas *expanding/rolling* causales |
| Fuga entre train y test en walk-forward | Purga + embargo ≥ horizonte de la etiqueta |

**Test de invariancia por truncamiento:** para una muestra de instantes `t`, la señal/indicador calculado con datos hasta `t` debe ser **idéntico** al calculado con la serie completa y leído en `t`. Cualquier diferencia ⇒ fallo de CI.

## 3.5 Batería de validación

1. **Backtest in-sample** (solo exploración, nunca se reporta como evidencia).
2. **Walk-forward** anclado y móvil con parámetros re-elegidos solo con datos pasados en cada ventana; se reporta la concatenación de los tramos fuera de muestra.
3. **Sensibilidad a costes**: resultados con costes ×1, ×1.5 y ×2. Una ventaja que desaparece con ×1.5 se etiqueta como frágil.
4. **Sensibilidad a parámetros**: superficie de resultados del vecindario; picos aislados ⇒ alerta de sobreajuste.
5. **Monte Carlo**:
   - Bootstrap por bloques de retornos diarios → IC del Sharpe, del drawdown máximo y del CAGR.
   - Remuestreo del orden de operaciones → distribución del drawdown y de rachas.
   - **Distribución nula**: ≥ 1 000 estrategias de entrada aleatoria con la misma frecuencia, duración y costes. Se reporta el percentil de la estrategia real.
6. **Deflated Sharpe Ratio** con `N_trials`, asimetría y curtosis observadas.
7. **PBO por CSCV** sobre la matriz de rendimientos de todas las configuraciones probadas (S = 16 particiones por defecto).
8. **Holdout sellado**: se abre **una sola vez**, mediante comando explícito que registra quién, cuándo y con qué hash de estrategia. El dato queda inaccesible al motor hasta entonces (lectura bloqueada por rango temporal).
9. **Forward paper trading**: mínimo 3 meses o 30 operaciones (lo que sea mayor); se compara la distribución observada con la esperada del walk-forward.

## 3.6 Criterios de evidencia por defecto (`default_v1`)

Los umbrales se fijan **antes** de ejecutar y no pueden cambiarse para una versión ya pre-registrada.

| Criterio | Umbral |
|---|---|
| Nº de operaciones fuera de muestra | ≥ 100 (o justificación estadística equivalente) |
| Sharpe neto fuera de muestra (walk-forward) | > 0 con IC 95 % bootstrap cuyo límite inferior > 0 |
| Deflated Sharpe Ratio | ≥ 0.95 |
| PBO | ≤ 0.20 |
| Percentil frente a distribución nula aleatoria | ≥ 95 |
| Resultado con costes ×1.5 | Sharpe neto > 0 |
| Profit factor neto OOS | > 1.1 |
| Drawdown máximo | Dentro del límite declarado y del IC Monte Carlo |
| Holdout | Sharpe neto > 0 y dentro del IC del walk-forward |
| Forward paper | Sin desviación significativa respecto al walk-forward (test de dos muestras, α = 0.05) |

**Veredictos posibles:** `SIN_EVIDENCIA`, `EVIDENCIA_DEBIL`, `EVIDENCIA_PRELIMINAR`. No existe el veredicto "rentable". Incluso `EVIDENCIA_PRELIMINAR` solo significa "merece seguir observándose en paper".

## 3.7 Prohibiciones explícitas

- Reajustar parámetros tras ver el walk-forward o el holdout sin crear nueva versión pre-registrada.
- Excluir periodos "anómalos" (p. ej. 2020) a posteriori.
- Cambiar el benchmark, la métrica principal o el modelo de costes tras ver resultados.
- Reportar solo la mejor configuración sin el número total de ensayos.
- Ejecutar con costes cero salvo como análisis explícitamente etiquetado `costes_cero_diagnostico`.
