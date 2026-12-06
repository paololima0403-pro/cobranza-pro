# ADR-0001: Paper trading exclusivo

- **Estado:** Aceptada · 2026-12-06

## Contexto
El proyecto empieza sin capital para operar y su objetivo es investigar, no operar. Un error de configuración que conecte a una cuenta real tendría consecuencias irreversibles.

## Decisión
- No se implementa ningún adaptador de ejecución real.
- El único adaptador externo (`AlpacaPaperBroker`) valida el endpoint de paper en tres capas: constante en código, validación de configuración y comprobación al arrancar.
- Un test estático falla si aparece en `src/` cualquier endpoint de trading real conocido.
- El modo `PAPER` es un control de riesgo: cualquier otro valor aborta el proceso.

## Consecuencias
- Pasar a dinero real exigiría una nueva ADR, una revisión de seguridad completa y cambios deliberados en varios sitios, lo cual es intencionado.
- Los fills simulados son optimistas; se documenta esa limitación en cada informe forward.
