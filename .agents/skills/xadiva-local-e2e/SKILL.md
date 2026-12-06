---
name: xadiva-local-e2e
description: "Diseña o ejecuta E2E transversales de Xadiva Pro en escritorio o CI y diagnostica gates lentos, inestables o incompletos. No sustituye pruebas OMR ni release."
---

# xadiva-local-e2e

Empieza con `docs/QA_GATE_CRITERIA.md`, SPEC-165 y comandos vigentes en package.json. Un test que arranca servicios no necesariamente es seguro en Tezkatli: revisa scripts, rutas, perfiles y flags antes de correr; los E2E que mutan el equipo van a VM o máquina de QA, no a la instalación docente.

1. Congela commit/build, dependencias y fixture. Separa local QA/CI/instalado; puertos, BD, directorios, cuentas y almacenamiento propios por worker. Falla temprano si detectas un recurso compartido o de producción.
2. Usa las entradas reales del usuario y verifica efectos de negocio en lectura posterior. Empieza por una ruta vertical corta: banco → lote → entrega/calificación sintética → lista oficial. Classroom real se verifica solo en lectura separada; fixture de conector no equivale a Classroom verificado.
3. Clasifica suites por frontera (API, interfaz, PDF, recursos externos, Windows). Paraleliza donde no haya estado compartido; conserva gates requeridos, timeouts explícitos, estado por shard y selección completa visible. Las pruebas lentas tienen puntos de progreso, no una espera muda.
4. Conserva primer fallo y ejecución reproducible, logs saneados y cobertura real. Distingue fallido, no ejecutado, omitido y aprobado; no trates retry como corrección ni mezcles evidencias de builds. Deriva OMR profundo a `xadiva-omr-e2e` y promoción a `xadiva-release-validation`.
