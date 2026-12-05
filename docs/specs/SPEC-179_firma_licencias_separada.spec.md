---
id: SPEC-179
titulo: Separacion de firma para nuevas licencias
version: 1.0.0
fecha: 2026-12-05
autor: Codex
modulo: seguridad_firmas
estado: approved
---

# SPEC-179: Separacion de firma para nuevas licencias

## Contexto

El diagnóstico de producción confirmó que `LICENCIA_JWT_SECRETO` puede heredar
`JWT_SECRETO` y que el emisor HS256 usa ese fallback. Una clave de sesión no debe
firmar nuevas licencias. La corrección debe impedir esa emisión sin rotar claves
ni cambiar la verificación de licencias históricas.

## Requisitos Funcionales

- **REQ-001:** En producción, la emisión HS256 falla cerrada si la clave de
  licencia está ausente o coincide con la clave JWT de sesión.
- **REQ-002:** En producción, HS256 puede emitir solo con una clave de licencia
  independiente; RS256 conserva su ruta actual.
- **REQ-003:** La verificación de tokens históricos permanece compatible; esta
  corrección no rota claves ni cambia el algoritmo permitido.
- **REQ-004:** El error es estable y no incluye material de clave.

## Criterios de Aceptación

- **AC-001:** Prueba de regresión demuestra que producción no firma HS256 con la
  clave JWT compartida ni cuando la variable de licencia está ausente y hereda
  esa clave.
- **AC-002:** Prueba focal confirma que una clave HS256 independiente puede
  emitir y verificar y que el flujo de prueba existente sigue funcionando.
- **AC-003:** Un token legado válido continúa verificándose según la política
  configurada; errores y salidas no revelan secretos.

## Matriz de Trazabilidad

| Requisito | Prueba | Estado |
| --- | --- | --- |
| REQ-001, REQ-004 | `apps/backend/tests/configuracion.produccion.test.ts` | PASS local: clave compartida y fallback ausente cubiertos; CI pendiente |
| REQ-002, REQ-003 | `apps/backend/tests/configuracion.produccion.test.ts`; `apps/backend/tests/comercial.core.test.ts` | PASS local: 33/33 entre suites focales; CI pendiente |
