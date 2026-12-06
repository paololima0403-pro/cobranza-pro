# ADR-0002: Motor de backtest propio con oráculos de prueba

- **Estado:** Aceptada · 2026-12-06

## Contexto
Backtrader está prácticamente sin mantenimiento y es GPL; vectorbt favorece barridos masivos de parámetros y errores de look-ahead por desplazamientos olvidados; NautilusTrader y LEAN son potentes pero sobredimensionados para la fase inicial. Ninguno incluye conteo de ensayos, DSR, PBO ni holdout sellado.

## Decisión
Construir un motor **event-driven** pequeño (objetivo < 2 000 líneas en `ati.backtest`) cuya única API de datos sea `as_of(t)`, con ejecución en `t+1` y modelo de costes obligatorio. Usar `backtesting.py` solo como dependencia de desarrollo para conciliar resultados en tests, sin distribuirla.

## Consecuencias
- Más trabajo inicial, pero el código es auditable de punta a punta y las garantías anti-look-ahead son estructurales.
- Rendimiento menor que un motor vectorizado; aceptable porque el protocolo limita el número de ensayos.
- Si el volumen crece (datos intradía multi-año), se reevaluará NautilusTrader como motor de ejecución en una nueva ADR.
