# 4. Gestión de riesgos y seguridad

## 4.1 Motor de riesgo

Toda orden simulada atraviesa una cadena de controles **en este orden**; el primer fallo la rechaza con motivo auditado. Si un control no puede evaluarse (error, dato ausente), el resultado es **rechazo** (fail-closed).

| # | Control | Regla por defecto (`config/risk_limits.yaml`) |
|---|---|---|
| 1 | Kill switch | Inactivo |
| 2 | Modo | `PAPER` (cualquier otro valor aborta el proceso) |
| 3 | Frescura de datos | Último dato dentro del umbral de la temporalidad |
| 4 | Completitud de datos | `quality_status == OK` para el instrumento y la ventana del indicador |
| 5 | Ventana de evento macro | Sin nuevas entradas ±30 min de eventos de alto impacto (configurable) |
| 6 | Riesgo por operación | ≤ 0.5 % del equity paper |
| 7 | Exposición por activo | ≤ 10 % del equity |
| 8 | Exposición por sector / clúster de correlación | ≤ 25 % |
| 9 | Exposición bruta total | ≤ 100 % (sin apalancamiento) |
| 10 | Riesgo agregado (todos los stops) | ≤ 3 % del equity |
| 11 | Nº máximo de posiciones abiertas | 10 |
| 12 | Pérdida diaria | ≤ 2 % → bloqueo de nuevas entradas hasta el día siguiente |
| 13 | Pérdida semanal | ≤ 4 % → bloqueo hasta revisión manual |
| 14 | Drawdown desde máximo | ≤ 10 % → **activa kill switch** |
| 15 | Liquidez | Cantidad ≤ 1 % del volumen medio de 20 sesiones |
| 16 | Coherencia de la orden | Stop presente, lado correcto, precio dentro de ±x % del último |

Los límites son configuración versionada; cada cambio se registra en auditoría con valor anterior y nuevo. Endurecer límites es inmediato; relajarlos exige confirmación explícita y queda auditado.

## 4.2 Interruptor de emergencia (kill switch)

- **Activadores:** manual (CLI `ati kill on`, botón del dashboard, archivo `KILL` en el directorio de estado), automático (drawdown, errores repetidos del broker, fallo de verificación de auditoría, reloj del sistema desincronizado, datos bloqueados durante > N minutos).
- **Efecto:** cancela órdenes pendientes paper, bloquea nuevas órdenes, mantiene la ingesta y el registro.
- **Desactivación:** solo manual, por CLI, con motivo obligatorio. La IA no tiene ninguna herramienta para hacerlo.
- **Comprobación:** se evalúa antes de *cada* orden (no solo al arrancar).

## 4.3 Bloqueo por datos

| Situación | Acción |
|---|---|
| Fuente no responde | Reintentos con backoff; tras umbral → `BLOCKED` para esa fuente |
| Dato atrasado (stale) | `BLOCKED` para nuevas entradas en ese instrumento |
| Huecos en la ventana del indicador | Indicador `NaN` → sin señal |
| Discrepancia entre fuentes > umbral | `DEGRADED` → solo informativo |
| Precio fuera de rango plausible | Rechazo de orden y alerta |

## 4.4 Seguridad: modelo de amenazas (resumen)

| Amenaza | Control |
|---|---|
| Conexión accidental a cuenta real | No existe código para live; allowlist de endpoint paper en código + config + test; claves paper separadas |
| Fuga de API keys | `keyring` (Windows Credential Manager); `.env` en `.gitignore`; `gitleaks` en pre-commit y CI; claves con permisos mínimos y rotación |
| Dependencia vulnerable o maliciosa | Lockfile con hashes (`uv lock`); `pip-audit` en CI (bloqueante); revisión manual de cada dependencia nueva (mantenimiento, licencia, nº de mantenedores); SBOM CycloneDX por release; Dependabot |
| Prompt injection vía noticias | Texto de noticias tratado como dato, nunca como instrucción; la IA no tiene herramientas con efectos; validador de grounding |
| IA inventa datos | Validador de grounding bloquea respuestas no respaldadas |
| Manipulación de resultados / logs | Auditoría con cadena de hashes y verificación periódica; resultados con hash de código, config y datos |
| Ejecución de código arbitrario en reglas | Reglas YAML parseadas a AST con gramática cerrada, sin `eval` / `exec` / `pickle` de fuentes externas |
| Exposición en red | Sin servicios escuchando en interfaces públicas; Streamlit en `127.0.0.1`; MCP por stdio |
| GitHub Actions comprometidas | Acciones fijadas por SHA; permisos mínimos de `GITHUB_TOKEN` |

## 4.5 Política de dependencias

1. Preferir la biblioteca estándar y pocas dependencias maduras.
2. Antes de añadir una dependencia: licencia compatible (evitar GPL/AGPL en código distribuido), actividad del repositorio, vulnerabilidades conocidas, tamaño del árbol transitivo.
3. Dependencias de solo pruebas (p. ej. `backtesting.py` como oráculo) en grupo `dev` separado.
4. `pip-audit` y `pip-licenses` deben pasar en CI; excepciones documentadas con fecha de caducidad.

## 4.6 Cumplimiento y ética

- Respetar los términos de cada proveedor de datos (uso personal, límites de peticiones, `User-Agent` en SEC).
- No redistribuir datos de terceros desde el dashboard ni el repositorio.
- Toda pantalla y todo informe incluye el aviso de paper trading y ausencia de asesoría.
