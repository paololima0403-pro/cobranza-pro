# AI Trading Intelligence — Laboratorio Cuantitativo

> **Aviso:** Este proyecto es un laboratorio de investigación en modo **paper trading exclusivo**.
> No ofrece asesoría financiera, no promete rentabilidad y no se conecta a cuentas con dinero real.
> Un resultado histórico positivo **no** es evidencia de rentabilidad futura.

## Objetivo

No es construir un bot que *parezca* rentable, sino un laboratorio capaz de **demostrar con evidencia
estadística** si una estrategia tiene (o no) una ventaja real, después de costes, fuera de muestra y
corrigiendo por el número de pruebas realizadas. El resultado esperado más frecuente es
**"no hay evidencia de ventaja"**, y el sistema está diseñado para que ese resultado sea fácil de obtener
y difícil de maquillar.

## Estado

**Fase 0 — Diseño.** Todavía no hay código. Esta carpeta contiene la investigación técnica, la
arquitectura, el roadmap, la estrategia de pruebas y el protocolo científico que el código deberá cumplir.

## Documentos

| # | Documento | Contenido |
|---|-----------|-----------|
| 1 | [Investigación técnica](docs/01-investigacion-tecnica.md) | Fuentes de datos, frameworks open source, limitaciones, fuentes consultadas |
| 2 | [Arquitectura](docs/02-arquitectura.md) | Capas, módulos, flujo de datos, modelo bitemporal, integración Claude (Skills + MCP) |
| 3 | [Protocolo científico](docs/03-protocolo-cientifico.md) | Pre-registro, walk-forward, holdout sellado, DSR, PBO, Monte Carlo, criterios de evidencia |
| 4 | [Gestión de riesgos y seguridad](docs/04-riesgo-y-seguridad.md) | Límites, kill switch, bloqueo por datos, auditoría, credenciales, cadena de suministro |
| 5 | [Roadmap y criterios de aceptación](docs/05-roadmap.md) | Fases, entregables y criterios verificables |
| 6 | [Estrategia de pruebas](docs/06-estrategia-de-pruebas.md) | Pirámide de pruebas, tests anti-look-ahead, tests canario estadísticos, CI |
| — | [ADRs](docs/adr/) | Decisiones de arquitectura registradas |

## Reglas no negociables

1. **Paper trading exclusivo.** Ningún adaptador de broker acepta endpoints de dinero real (bloqueo en código, en configuración y en tests).
2. **La IA no calcula ni inventa.** Todo precio, noticia, métrica o resultado procede de un módulo determinista con identificador de procedencia. La IA solo interpreta y explica.
3. **Sin información futura.** Todo dato tiene `available_at`; el motor solo ve lo disponible en el instante simulado.
4. **Sin maquillaje.** Las hipótesis se pre-registran; cada prueba ejecutada se cuenta; el holdout final se abre una sola vez y queda registrado.
5. **Fail-closed.** Ante datos incompletos, desactualizados o un estado de riesgo desconocido, el sistema se bloquea, no improvisa.
6. **Credenciales fuera del repositorio** y dependencias auditadas en cada build.

## Nota sobre el repositorio

Este repositorio (`cobranza-pro`) contiene otra aplicación. El laboratorio vive aislado en esta carpeta
y no comparte dependencias con ella. Se recomienda moverlo a un repositorio propio antes de la Fase 1
(ver [ADR-0004](docs/adr/0004-repositorio-dedicado.md)).
