---
name: xadiva-omr-e2e
description: "Valida autocalificación y regresiones QR/OMR/OCR con lotes sintéticos de Xadiva Pro; no abre el gate real ni toca notas de producción."
---

# xadiva-omr-e2e

Usa un worktree y runtime QA, DB y almacenamiento descartables y puertos reservados. Si no puedes demostrar aislamiento, detente antes de iniciar una escritura. Datos enteramente ficticios. Sigue el contrato vigente de la compilación bajo prueba.
1. Crea un oráculo externo al detector y una lista de folios, variantes y páginas esperadas. Recorre banco → PDF → captura → ingesta real → revisión → nota QA → relectura. Un job precargado sirve para integración, no para marcar este E2E como aprobado.
2. Cubre blanco legible, doble/tachada, página ausente/duplicada/no evaluable, variante distinta, QR inválido, bono ausente/ilegible y reenvío incierto. Afirma que los casos inválidos no escriben notas ni duplican filas; no rebajes umbrales para pasar.
3. Guarda por etapa primer fallo, commit/build, hash de entradas/protocolo y tiempos. Corre grupos aislados en paralelo solo si no comparten puertos, archivos ni BD. Separa cobertura, precisión, throughput y p95; usa fan-out limitado por recursos y provee progreso.
4. Si hay trabajo de piloto real, sepáralo del QA sintético. No exportes identificadores ni capturas reales; no abras el gate con evidencia sintética.
