---
name: xadiva-skill-evals
description: "Audita o mejora las skills del proyecto Xadiva Pro con controles de activación, seguridad, calidad y tokens por tarea validada."
---

# xadiva-skill-evals

Consulta la política del repo y el descriptor del recurso activo. Antes de editar, inventaría definición, duplicados, referencias, fixtures, owner y alcance. Las skills en la rama son fuente de proyecto; no edites dependencias fijadas ni copies instrucciones con IDs de cursos, secretos o historial privado.
- Una intención dominante por skill. Descripción corta que distingue solicitudes vecinas. En `SKILL.md` deja origen, decisión, límites y evidencia; solo abre referencias para condiciones específicas. Automatiza verificaciones deterministas y no conviertas casos históricos en defaults.
- Corre `node --test scripts/tests/xadiva-skills.contract.test.mjs`. Compara ejecuciones aisladas con la versión anterior: activación explícita, implícita y negativas cercanas; salida verificable, no solo fraseo. Usa casos sintéticos, sin tráfico de Classroom ni escrituras reales y sin pagar evaluaciones externas sin alcance.
- Reporta versión/modelo, selección observada, comportamiento, falsos positivos/negativos, reintentos, tiempo y tokens por resultado validado (no experimentalmente inferidos del tamaño de archivos). Datos faltantes son “no medido”. Si falta evidencia, no reemplaces los ejemplares activos.
