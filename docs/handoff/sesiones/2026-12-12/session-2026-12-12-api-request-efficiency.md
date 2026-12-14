# Reducción de solicitudes API

- Sesión: `session-2026-12-12-api-request-efficiency` (`final`, perfil `quick`).
- Base observada: `main` en `d3646d4a801475606c511a2209af5b2ad1023bcf`; cambios locales previos preservados.
- Implementación: sondeo OMR con espera creciente de 5/10/15 s; un GET para materias activas y archivadas.
- Validación: frontend periodos 9/9; frontend OMR 16/16; backend integración 2 pasaron/2 filtradas; API contract y SDD audit pasaron; E2E docente aislado 1/1 pasó.
- Medición E2E comparable: 220→214 solicitudes correlacionadas en 116→117 s; GET de periodos 13→7; cero HTTP 429. Los recorridos completos incluyen acciones explícitas y no representan una sesión inactiva.
- Cuota: se conserva en 10,000/15 min, máximo local configurado; sin evidencia de 429.
- Sin instalación, empaquetado, publicación ni cambios académicos reales. La medición postinstalación sigue pendiente.
- Especificación: [SPEC-183](../../../specs/SPEC-183_eficiencia_solicitudes_api.spec.md).
