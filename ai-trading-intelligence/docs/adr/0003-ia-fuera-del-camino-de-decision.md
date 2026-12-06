# ADR-0003: La IA queda fuera del camino de decisión

- **Estado:** Aceptada · 2026-12-06

## Contexto
Los modelos de lenguaje pueden producir cifras, noticias o resultados plausibles pero falsos, y son susceptibles a prompt injection a través de textos externos (noticias).

## Decisión
- Señales, tamaños, controles de riesgo y órdenes se deciden solo por código determinista.
- Claude accede al sistema a través de un servidor MCP local (stdio) con herramientas exclusivamente de lectura y con procedencia en cada respuesta.
- Un validador de grounding bloquea cualquier respuesta con números, tickers, fechas o URLs no presentes en las salidas de herramientas.
- No existen herramientas MCP para enviar órdenes, cambiar límites, desactivar el kill switch ni abrir el holdout.

## Consecuencias
- La IA aporta explicación y síntesis, no "predicciones".
- Usar salidas de IA como variable de una estrategia exige tratarlas como cualquier otra variable: versionadas, point-in-time y validadas con el protocolo completo.
