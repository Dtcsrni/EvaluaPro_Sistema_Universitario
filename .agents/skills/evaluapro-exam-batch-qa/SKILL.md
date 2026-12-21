---
name: evaluapro-exam-batch-qa
description: "Previsualiza, genera, recupera o verifica lotes PDF/ZIP de exámenes Xadiva Pro y su preparación para impresión. No califica capturas."
---

# evaluapro-exam-batch-qa

Usa SPEC-068, plantilla activa y política OMR del mismo build. Genera y descarga solo con Xadiva Pro, no remiendes el PDF final con un renderizador alterno.
1. Confirma plantilla compatible con parcial/global, versiones publicadas, claves verificadas, padrón e IDs, límite por examen, papel y opciones de impresión. No uses un badge como evidencia de compatibilidad.
2. Mide el PDF real con la misma geometría que preview/mapa; exige todas las preguntas y opciones, sin recortes ni invasión de zonas QR, marcas, escritura o grapa. Ajusta primero la redacción y el diseño sin perder significado, con enunciados de longitud variada; reduce la tipografía por pasos hasta el menor tamaño que siga claramente legible a escala de impresión. Inspecciona cada página Carta renderizada. Color por defecto; monocromo solo contingencia manual. Si no cabe de forma legible, informa el máximo y no omitas preguntas en silencio.
3. Previsualiza sin escribir. Si está autorizado, congela huellas de plantilla/blueprint/padrón y `loteId` estable; ante fallo, consulta y reanuda ese ID, sin duplicar.
4. Verifica bytes y hash, páginas por examen, orden/folio/padrón, variantes y QR firmado, sin duplicados. ZIP si se pidió: MIME, integridad y un PDF verificado por folio; si esa ruta no está disponible, dilo. Reporta generado, descargado, inspeccionado y físicamente probado por separado.

Para el detalle de PDF, paquetes y evidencia física lee [verificación de artefactos](references/verificacion-artefactos.md).

Si el trabajo es rediseñar la plantilla, el cálculo de páginas o el perfil Epson, usa `xadiva-template-design`; aquí solo se verifica el lote.
