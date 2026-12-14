---
id: SPEC-124
titulo: Mejora UX y accesibilidad del Installer Hub
version: 1.2.1
fecha: 2026-12-12
autor: Codex
modulo: modulo_installer_windows
estado: approved
---

## Contexto

El asistente WPF del Installer Hub ya guía instalación, reparación, actualización y desinstalación. La solicitud actual pide mejorar significativamente su GUI con buenas prácticas UX/UI. La pantalla usa superficies translúcidas sobre fondos decorativos, controles compactos y algunos símbolos Unicode en lugares interactivos o informativos; esto aumenta ruido visual y hace menos predecible el contraste y el uso con teclado o lector de pantalla.

## Requisitos Funcionales

- REQ-001: Simplificar el fondo y usar superficies opacas con tokens de color semánticos para conservar legibilidad independiente del fondo de escritorio, blur o composición DWM.
- REQ-002: Reforzar jerarquía y espaciado, usar un tamaño inicial de 1320×880 DIP y ajustar la ventana al área de trabajo disponible sin recortar controles; conservar el mínimo contractual de 980×700 DIP cuando el monitor lo permita y mantener los controles interactivos con un área mínima de 40×40 DIP.
- REQ-003: Hacer visibles los estados de foco de teclado en botones, campos y selectores, y dar nombre accesible descriptivo a los controles de navegación representados solo por un icono.
- REQ-004: Exponer cambios de estado, etapa activa y siguiente acción como avisos accesibles discretos sin cambiar las transiciones del flujo.
- REQ-005: Sustituir emoji usados como iconos por geometría vectorial accesible y preservar el texto informativo adyacente.
- REQ-006: Conservar acciones, términos, destinos, datos, contratos Burn/MSI, automatización y comportamiento de install/repair/update/uninstall.
- REQ-007: El Hub abre directamente en Términos, sin portada ni carruseles. El encabezado identifica el producto y resume instalar, actualizar, reparar y desinstalar; no repite información del paso activo.
- REQ-008: Sustituir las cinco tarjetas de progreso visibles por un indicador único con etapa y avance, sin eliminar la trazabilidad de estados ni los identificadores usados por automatización.
- REQ-009: Mostrar solo las acciones de navegación aplicables a la etapa activa; el paso Revisar no permite saltarse la validación de requisitos mediante Siguiente.

- REQ-010: El selector de modo conserva contraste legible cuando está deshabilitado, con colores explícitos para fondo, texto, borde y opacidad.
- REQ-011: Si Burn detecta un bundle relacionado de versión anterior y el diagnóstico confirma instalación reparable/sana, prerequisitos instalados y cero incidencias, el modo predeterminado es instalar/actualizar; ante cualquier señal de problema, el predeterminado es reparar. Se respetan las acciones Repair/Uninstall explícitas y el modo de reanudación.
- REQ-012: El refresco automático del dashboard no consulta `/api/status` más de una vez cada 30 segundos en primer plano ni más de una vez cada 60 segundos en segundo plano. Configuraciones persistidas anteriores se normalizan a esos mínimos; las acciones manuales siguen pudiendo refrescar de inmediato.
- REQ-013: Una acción del Hub solicita un único refresco inmediato; no programa ráfagas adicionales de refresco a 900, 2400 y 5200 ms. La actualización periódica existente recoge estados posteriores dentro del ciclo normal.
- REQ-014: Los sondeos de `/api/health`, `/api/lifecycle/status` y `/api/continuity/status` esperan 60 segundos en estado ocioso. `/api/update/status` espera 60 segundos en estado ocioso y puede consultarse cada 12 segundos mientras descarga/aplica una actualización para mantener visible el progreso. Las consultas en vuelo no se solapan.
- REQ-015: Tras una acción del Hub, el ciclo de estado reutiliza la lectura de salud reciente; no solicita una segunda lectura forzada inmediatamente después.
- REQ-016: Cada endpoint de estado del dashboard comparte la misma consulta mientras exista una lectura en curso; una llamada automática coincidente no inicia una segunda petición.

## Criterios de Aceptación

- La ventana y tarjetas usan fondos opacos de respaldo; texto principal/secundario conserva contraste legible y la interfaz ya no depende de patrones decorativos ni del backdrop del sistema.
- Los botones principales/secundarios, navegación por icono, checks y selectores tienen objetivo mínimo de 40 DIP y foco distinguible.
- Los controles de navegación por icono tienen nombre y ayuda accesibles; los cambios de estado y siguiente paso se anuncian mediante UI Automation.
- La GUI compilada conserva nombres/IDs observados por el E2E, representa las cinco etapas con un único indicador compacto, inicia en 1320×880 DIP cuando hay espacio, ajusta su tamaño al área de trabajo, conserva un mínimo de 980×700 DIP cuando el monitor lo permite y mantiene los mismos flujos y términos.
- En Revisar no se muestra Siguiente, por lo que no es posible avanzar a Ejecutar sin la acción explícita Iniciar.
- La pantalla inicial presenta Términos directamente, conserva el encabezado compacto y destina el espacio liberado a leer las condiciones y sus aceptaciones.
- El selector de modo deshabilitado usa texto/fondo con contraste mínimo 4.5:1 y borde con contraste mínimo 3:1.
- Con un bundle relacionado anterior, la detección sana sugiere actualizar; con diagnóstico no listo, incidencias del sistema, prerequisitos faltantes o estado distinto de `repairable`, sugiere reparar. La decisión es idéntica en GUI y modo headless; las acciones explícitas Repair/Uninstall y la reanudación prevalecen.
- Los valores por defecto y mínimos visibles del dashboard son 30 000 ms en primer plano y 60 000 ms en segundo plano; una configuración antigua de 3 000/20 000 ms se presenta normalizada y ya no produce más de dos sondeos de estado por minuto visible ni uno por minuto en segundo plano.
- Después de una acción de entorno, reinicio o tarea, el refresco inmediato se ejecuta una vez; las lecturas posteriores dependen del temporizador normal y no de una ráfaga adicional.
- Los sondeos auxiliares de salud, lifecycle y continuidad son como máximo uno por minuto cada uno en reposo; el de actualización es uno por minuto en reposo y cinco por minuto como máximo mientras está activa. El sondeo principal comparte la salud almacenada durante un minuto y las acciones no la duplican. Ninguna lectura de estos estados se solapa consigo misma.
- El contrato de UI y build nativo pasan; se inspeccionan capturas actuales y teclado en runtime cuando el entorno permite abrir el Hub.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002, REQ-005 | Superficies, área de interacción, iconografía y preservación del layout | `scripts/tests/installer-hub-contract.test.mjs`; capturas WPF 980×700 | Verificado por build y contrato |
| REQ-003, REQ-004 | Foco, nombres accesibles y anuncios de estado UIA | `scripts/tests/installer-hub-contract.test.mjs`; `scripts/tests/installer-hub-ui-lifecycle.ps1` | Verificado por contrato; UIA runtime pendiente |
| REQ-006 | Contratos de operación y preservación del flujo | `scripts/tests/installer-hub-lifecycle-contract.test.mjs`; `scripts/tests/installer-hub-e2e-docente.ps1` | Parcial: instalación QA completada; repair/uninstall pendientes |
| REQ-007 | Entrada directa y reducción de contenido repetido | `scripts/tests/installer-hub-contract.test.mjs`; captura WPF del paso Términos | Verificado |
| REQ-010 | Contraste en estado deshabilitado | `scripts/tests/installer-hub-contract.test.mjs` | Implementado; CI pendiente |
| REQ-011 | Modo predeterminado GUI/headless según versión relacionada y diagnóstico | `scripts/tests/installer-hub-contract.test.mjs`; build Burn | Implementado; CI pendiente |
| REQ-008, REQ-009 | Progreso compacto, ajuste al monitor y acciones válidas por etapa | `scripts/tests/installer-hub-contract.test.mjs`; `scripts/tests/installer-upgrade-e2e-contract.test.mjs` | Build y contrato verificados; captura runtime pendiente |
| REQ-012–REQ-016 | Cadencia por estado, normalización de configuración antigua, no solapamiento y un único refresco por acción | `scripts/tests/dashboard-refresh-policy.test.mjs`; `scripts/tests/dashboard-ui.test.mjs` | Validado localmente; runtime pendiente |

## Validación focal de cadencia (2026-12-12)

- El Hub instalado reporta configuración de refresco visible de 3 000 ms y de segundo plano de 20 000 ms. Eso permite, por configuración, hasta 20 sondeos `/api/status` por minuto visible o 3 por minuto en segundo plano; no es un conteo observado de tráfico.
- La candidata de `main` cambia el mínimo y valor predeterminado a 30 000 ms visible y 60 000 ms en segundo plano. Configuraciones anteriores se normalizan al cargar y al guardar; el valor visible permite hasta 2 sondeos por minuto y 1 en segundo plano.
- Lifecycle y continuidad pasan de cinco lecturas automáticas por minuto a una cada 60 s. El estado del actualizador usa una cada 60 s en reposo y conserva hasta cinco por minuto durante descarga/aplicación. Salud se limita a una por minuto en el ciclo normal, se reusa en consultas de estado y ya no se fuerza una segunda vez tras la misma acción.
- Tras una acción manual se conserva el refresco inmediato y se eliminan los tres refrescos diferidos redundantes (900, 2 400 y 5 200 ms). El propio refresco de estado conserva la consulta de salud; se quitó la segunda consulta forzada que se hacía en paralelo lógico desde el mismo ciclo.
- Revalidación focal del 2026-12-12: `npm run test:dashboard:refresh` pasó 10/10; `npm -C apps/frontend run test -- tests/clienteComun.test.ts tests/toastProvider.test.tsx` pasó 52/52, incluyendo coalescencia de GET idénticos concurrentes, no reintento ante 429/fallo de transporte y deduplicación del aviso de desconexión entre proveedores. Frontend typecheck, lint y `git diff --check` también pasaron.
- La instalación activa sigue en 1.2.33 y el chequeo HTTP de este corte confirmó configuración de 3 000/20 000 ms; la UI respondió HTTP 200. La candidata de fuente no está instalada, así que la medición posterior de tráfico real queda pendiente hasta superar el gate local y aplicar el proceso estable.

## Evidencia de Validación

- Build Release Burn/MSI v1.2.9 del 2026-10-22: bundle sin firma local; contenedor y hashes verificados.
- Contratos Installer Hub: 165 pass, 0 fail; lifecycle: 31/31 pass.
- La instalación aislada docente-local reportó `Estado completado`, `Operación nativa completada` y hashes presentes para los cuatro archivos críticos. La E2E terminó como fallida porque no pudo traer la ventana al primer plano para capturar el paso Resultado; no se validaron repair ni uninstall.
- Windows Sandbox mostró `0x80370106` y cerró inesperadamente después de esa captura fallida. El host no registró instalación QA ni cambios en la aplicación instalada.
- El smoke UI no destructivo del host no encontró la ventana WPF esperada y abortó en `wait-window`, antes de iniciar acciones de producto.
- Revalidación 1.2.10: compilación Release del proyecto WPF correcta (0 advertencias); contrato del Installer Hub 165 pass, 0 fail, 13 omitidos; lifecycle 31/31 pass; contrato CI 51/51 pass; auditoría de políticas correcta.
- La captura runtime permanece pendiente: la captura recibida muestra Windows Sandbox cerrando con `0x80370106`. El worktree no contiene la pantalla de visita guiada de 21 pasos de esa imagen; la aplicación nativa revisada aquí tiene cinco etapas.

## Contraste de los selectores WPF (2026-10-29)

- Revisión focal: el texto del selector cerrado y las opciones usa `TextBrush` (`#F8FAFC`)
  sobre `#0C1728`; la opción resaltada usa `#263B52`; la selección usa el verde azulado
  `PrimaryButtonBrush` (`#0F766E`). El indicador de foco usa `FocusBrush` (`#2563EB`).
- La prueba de contrato ahora calcula los pares del selector: texto normal mínimo 4.5:1 y
  foco no textual mínimo 3:1, además de verificar que XAML conserve esos fondos y estados.
- Validación runtime WPF pendiente; esta pasada verifica código y ratios declarados, no la
  composición final del tema nativo en pantalla.

## Revalidación focal del selector y estado runtime (2026-10-29)

- Recalculé con la fórmula WCAG de luminancia sRGB los pares usados por el selector:
  texto `#F8FAFC`/fondo `#0C1728` = 17.17:1; texto/fondo resaltado `#263B52` = 10.97:1;
  texto/fondo seleccionado `#0F766E` = 5.23:1; foco `#2563EB`/fondo del selector =
  3.48:1; borde `#70849A`/fondo = 4.67:1. Todos superan el umbral AA aplicable de
  texto (4.5:1) o componente/foco no textual (3:1).
- `node --test --test-name-pattern="Installer Hub usa superficies legibles|Installer Hub cumple contrato DESIGN" scripts/tests/installer-hub-contract.test.mjs`: 2/2 PASS.
- `dotnet build packaging/wix/BurnBootstrapperApp/EvaluaPro.BurnBootstrapperApp.csproj --no-restore -c Release`: PASS, 0 errores; NU1900 advierte que NuGet no pudo consultar el índice de vulnerabilidades por falta de acceso de red.
- La inspección visual/UIA no se cerró: el acceso registrado como «EvaluaPro - Hub» abrió una ventana de actualización de EvaluaPro, no una ventana WPF del Hub. No acepté ni rechacé la actualización. No se encontró un ejecutable Hub dentro de `%LOCALAPPDATA%\\EvaluaPro`; el resultado de código y build no demuestra la composición visual en runtime.
- Siguen pendientes la captura visual nativa, recorrido por teclado y verificación UI Automation en una ventana Hub disponible.

## Riesgos y Decisiones

- El refresh se limita al Bootstrapper WPF. No altera aceptación legal, seguridad, logs, payload, datos de usuario ni operación de instalación.
- La validación visual requiere un entorno Windows donde la ventana WPF y Windows UI Automation puedan iniciarse. Si Sandbox o el host no la exponen, se reporta esa limitación y no se atribuye conformidad runtime.
