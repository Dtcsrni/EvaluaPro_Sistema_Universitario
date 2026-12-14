---
id: SPEC-038
titulo: Gestión de Alumnos, Validación de Matrícula e Importación Masiva
version: 1.0.0
fecha: 2026-08-26
autor: Antigravity / EvaluaPro Team
modulo: modulo_alumnos
estado: implemented
---

## Contexto
El control de estudiantes requiere alta individual con validación estricta de matrícula, asignación a grupos específicos e importación masiva por archivo CSV/Excel para el inicio de ciclo escolar.

## Requisitos Funcionales
- **REQ-001 (Alta y Edición de Alumnos)**: Formulario con nombres, apellidos, grupo y matrícula única por materia. Solo se permite asignar materias del docente autenticado. La misma matrícula puede existir en materias distintas. Repetirla en la misma materia devuelve 409, incluso si cambia el grupo.
- **REQ-002 (Importación Masiva)**: Procesamiento de archivos de texto/CSV con vista previa antes de guardar.
- **REQ-003 (Empty State Estandarizado)**: Tarjeta con pasos cuando el grupo no tiene alumnos registrados.
- **REQ-004 (Orden de importación del padrón)**: Cada alumno conserva una posición persistente dentro del periodo. La importación respeta el orden de fila del archivo; las nuevas altas se agregan al final y actualizar alumnos existentes no los reordena. Los lotes imprimibles siguen ese orden.

## Criterios de Aceptación
1. El docente puede registrar y editar alumnos con matrícula única y asignación a un grupo específico.
2. El procesamiento de carga de alumnos valida matrículas duplicadas y formato institucional.
3. Cuando no hay alumnos registrados en el grupo seleccionado, se muestra el Empty State Bento con guía operativa.
4. Los tests automatizados de frontend y backend se ejecutan exitosamente.
5. Reimportar un padrón no cambia posiciones; nuevos alumnos se anexan; lotes completos y por grupo respetan `ordenLista` y el orden de importación del padrón.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001 | Formulario de alta y edición de alumnos | `apps/frontend/tests/seccionAlumnos.test.tsx` | Completado |
| REQ-001 | Alta y edición sin duplicar matrícula ni transferir alumnos a materias ajenas | `apps/backend/tests/integracion/alumnosEdicion.test.ts` y `tests/gui-responsive/journey-docente-integral.spec.ts` | F03 local. Antes 500 y 200, después 409 y 404. Padrón conservado |
| REQ-002 | Procesamiento de listas y CSV | `apps/backend/tests/csv.test.ts` | Parcial. Falta comprobar importación y vista previa del padrón |
| REQ-003 | Estado vacío confirmado y pasos de alta | `apps/frontend/tests/seccionAlumnos.test.tsx` | Cubierto en componente |
| REQ-004 | Migración aditiva del orden y lote en orden de padrón | `scripts/tests/migrate-alumnos-orden-lista-sqlite.test.mjs`; `apps/backend/tests/integracion/plantillasCrudYPreview.test.ts` | En implementación |
