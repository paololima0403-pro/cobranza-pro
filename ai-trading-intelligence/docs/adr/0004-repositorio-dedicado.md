# ADR-0004: Repositorio dedicado

- **Estado:** Propuesta · 2026-12-06

## Contexto
La documentación inicial se ha creado en la carpeta `ai-trading-intelligence/` del repositorio `cobranza-pro`, que contiene una aplicación de cobranza sin relación con este proyecto (React/Vite, otras dependencias y otro ciclo de vida).

## Decisión propuesta
Antes de la Fase 1, mover `ai-trading-intelligence/` a un repositorio privado propio (conservando el historial con `git subtree split` o `git filter-repo`), con su propio CI, sus propias reglas de protección de rama y su propia política de secretos.

## Consecuencias
- CI, auditoría de dependencias y permisos aislados de la otra aplicación.
- Hasta la migración, ningún archivo de esta carpeta debe depender de la aplicación de cobranza ni viceversa.
