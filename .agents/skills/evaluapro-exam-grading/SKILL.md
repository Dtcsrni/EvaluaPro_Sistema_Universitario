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
