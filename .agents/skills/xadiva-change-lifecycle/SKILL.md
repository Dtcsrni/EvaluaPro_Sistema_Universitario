---
name: xadiva-change-lifecycle
description: "Coordina un cambio Xadiva Pro de varias etapas: especificación, diseño, implementación, construcción, pruebas, evidencia y entrega. No sustituye skills focalizadas."
---

# Ciclo de un cambio Xadiva Pro

Aplica la [política de ingeniería asistida por IA](../../../docs/POLITICA_INGENIERIA_IA_DORA.md) para aceptar cambios con evidencia y medir el costo total, sin reducir los gates vigentes.

Usa este flujo si el cambio atraviesa etapas o necesita traspaso; para una tarea puntual, elige solo su skill de especialidad. No conviertas una petición de diseño en autorización de construir, instalar o publicar.

1. **Especificar:** fija resultado observable, alcance/no alcance, responsables, interfaces, riesgos, recuperación y casos de aceptación. Usa la spec versionada y el formato SDD vigente; liga requisitos a pruebas. Cuando no hay evidencia de aceptación, conserva el estado de borrador.
2. **Diseñar y desarrollar:** explica la decisión y alternativa descartada. Ubica contrato, rutas y consumidores canónicos antes de cambiar código. Usa worktree separado, cambios pequeños y fixtures ficticios. No rompas compatibilidad o cambies bases/formatos sin un plan de migración y reversión.
3. **Construir y verificar:** congela commit/base, dependencias y build. Reproduce el fallo y prueba casos positivos y negativos; ejecuta checks por impacto sin omitir los gates obligatorios. Para suite transversal deriva a `xadiva-local-e2e`; para un motor OMR, a `xadiva-omr-e2e`.
4. **Integrar y entregar:** presenta diff, evidencia, exclusiones, origen y estado por etapa; actualiza la spec y el handoff versionado. Solo `xadiva-release-validation` gobierna instalar/promover el mismo artefacto. Una prueba verde no equivale a una instalación, ni build a despliegue. Para respaldo/migración usa `xadiva-backup-restore`; para publicación académica usa `xadiva-portal-publication`, que no es una release de software.
