---
name: evaluapro-exam-grading
description: "Revisa o calcula resultados de hojas contestadas en Xadiva Pro con variante, clave y evidencia OMR. No publica ni escribe notas sin alcance explícito."
---

# evaluapro-exam-grading

1. Verifica build, lote, folio, examId, alumno, páginas y variante contra la página original y el mapa firmado. QR identifica; OMR lee; OCR solo sugiere. No reutilices la rotación de rescate QR como imagen OMR ni uses IA externa para decidir identidad o notas.
2. Exige clave de la revisión independiente ligada al hash de cada reactivo congelado. Si falta o hay discordancia, detén confirmación y revisa la clave sin verla primero.
3. Separa opción inequívoca, blanco legible, doble/tachada según política vigente y evidencia no observable. No conviertas dudas en aciertos ni un error de página en cero. Incompleta, identidad incierta o bono que no puede leerse: revisión. Sin bajar umbrales, verifica regla, escala y bono vigentes.
4. Autocalificar solo si el gate real del build está abierto. Sintéticos no lo abren; la evidencia ciega real y cero discordancias son indispensables. Para reglas de puntaje, bono y piloto lee [protocolo OMR](references/protocolo-omr.md).
5. Calculado, registrado, exportado y publicado son estados separados. Si autorizado, verifica permiso, versión y UUID estable; ante timeout lee estado antes de repetir. Relee y concilia identidad, variante, aciertos, total, bono y valor antes de exportar. Deriva a `evaluapro-lista-academica` para lista. No envíes notas a Classroom.

## Bono manuscrito de guía de estudio

- El bono es independiente por examen parcial o Global: suma `+0.25` a la calificación del examen, nunca a fórmulas de la lista institucional, y el resultado no supera `5.00`.
- La GUI solicita una vista previa del OCR local del área impresa de calificación. Solo dos lecturas coincidentes que superen la confianza mínima del detector proponen el bono; muestra el recorte, lecturas, página y confianza para revisión docente.
- Si el OCR queda incierto, no otorgues puntos automáticamente. La confirmación manual solo está disponible cuando existe un recorte visible que el docente pueda inspeccionar. Sin recorte, no la ofrezcas.
- El backend vuelve a leer la captura al guardar. No confíes en `bonoSolicitado` ni en el OCR del navegador. Conserva nota base, decisión, método, exclusión o confirmación, página/región, lecturas, confianza y versión del detector en auditoría interna.
- Si la nota base es `5.00`, no agregues bono. Para validar el detector en un lote, compara positivos y negativos con adjudicación visual independiente de escaneos reales; tests sintéticos y consenso OCR no demuestran precisión del lote.
