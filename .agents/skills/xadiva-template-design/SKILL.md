---
name: xadiva-template-design
description: "Diseña o modifica plantillas de Xadiva Pro, paginación exacta o perfiles de impresión. No genera lotes docentes ni cambia el motor de notas."
---

# xadiva-template-design

Consulta SPEC-068, SPEC-156 y el contrato vigente de geometría QR/OMR. Distingue rediseño de plantilla de `evaluapro-exam-batch-qa`, que verifica un lote concreto.

1. Confirma formato, caras objetivo por examen y contenido fijo vs selección del banco autorizada. Define una escena versionada única para preview, PDF y mapa QR/OMR/OCR. Mide el render final con fuentes realmente embebidas, imágenes, enunciados y todas las opciones; no estimes por número de caracteres.
2. Optimiza distribución y los niveles tipográficos permitidos. El mínimo legible se decide con impresión a escala real, no con zoom; si no cabe, reporta el máximo y el motivo, sin truncar, eliminar preguntas ni cambiar dificultad por inferencia. Protege marcas, nombres, escritura/grapa e independencia entre QR y OMR.
3. Color por defecto con acentos visibles; reduce área de tinta antes de quitar adornos. Monocromo solo contingencia opcional, desactivado por defecto. Aísla decoraciones del contraste y las zonas del lector. No publiques ahorros hipotéticos como medidos.
4. Prueba extremos de longitud, overflow, consistencia preview/PDF/mapa y geometría. En Epson L1250 verifica Carta, escala 100%, papel/perfil efectivos, reverso dúplex, legibilidad y lectura de muestras. Si no se imprimió, declara qué falta; no autorices impresión física por el solo diseño.
