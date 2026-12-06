# Verificar el PDF, ZIP o impresión

Aplica solo a los formatos solicitados. Un encabezado o botón no prueba un formato de descarga.

- Valida contrato y versión OMR activa en config/omr-version-policy.json y runtime. Compara QR firmado, mapa persistido, PDF fuente, folio, variante y página exactos. Separa recuperación geométrica del QR de lectura de respuestas sobre original; OCR no vincula identidades.
- Comprueba que todas las preguntas autorizadas aparecen una vez, que mapa, reactivos, claves, fuentes, imágenes y posiciones corresponden al PDF y que las reservas de impresión se conservan. Respeta la paginación real del perfil aprobado; no presupongas que el PDF consolidado tiene el límite de un examen individual.
- Lote terminado: folios únicos y orden concordante con el padrón congelado; suma de páginas individuales igual al consolidado. ZIP: MIME y estructura real, nombres únicos, páginas por examen, y comprobación de que los miembros son los mismos PDFs validados. Usa los registros del lote para reconciliar, no una posición inferida al dividir el PDF.
- Contrasta bytes y SHA-256 descargados con la evidencia del lote. Conserva intacto el original válido. Inspección headless, inspección visual y prueba física son evidencias distintas.
- Perfil Epson L1250: si hay autorización de impresión, empieza por Carta, papel normal, color, calidad estándar y escala 100%; verifica alineación, legibilidad, sangrado y duplex manual. Coste por examen usable, nunca a costa de funcionalidad o estética; declara no medido si no hay prueba física.
