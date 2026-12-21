---
name: evaluapro-reactivo-review
description: "Redacta, revisa o importa reactivos del banco Xadiva Pro con tema único, distractores plausibles y clave independiente. No diseña lotes."
---

# evaluapro-reactivo-review

Consulta SPEC-061 y, para XLSX, el contrato `docs/contracts/reactivos-xlsx.v1.md`. Usa el banco y API oficiales; nunca SQL/Prisma para operar el flujo.
1. Cada reactivo: un `temaId`, resultado observable, fuente y `externalKey`. En OMR usa las opciones exigidas por la plantilla activa (A–E, una sola correcta en el contrato vigente). No agregues tipos que no puedan calificarse.
2. Resuelve sin mirar la clave, con fuente/derivación y unidades cuando aplique. Justifica por qué cada distractor es plausible pero falso; manténlos en la misma categoría conceptual y similares en plausibilidad, gramática, especificidad, unidades y longitud, sin opciones claramente ajenas o triviales de descartar. No hagas la clave más larga ni más calificada. Mantén enunciados concisos y claros, con longitudes variadas. Rechaza claves dobles, supuestos ausentes, pistas, marcas no admitidas o temas ambiguos. Inspecciona también el conjunto: cobertura, redundancia y patrón de claves. Dificultad estimada no es dificultad medida.
3. Importación: preview de cada fila, tema, versión y conflictos; repite preview tras cambios, y confirma únicamente payload + `planHash` exactos y autorizados. No sobrescribas una versión publicada. Revisa y publica por separado; congela ID, versión, hash y dictamen independiente antes del blueprint.
4. Reporta filas listas, rechazadas y motivos sin datos personales. Una clave sin evidencia ligada a su hash no pasa.

Para el control semántico y su evidencia por versión, sigue también SPEC-152: no apruebes ni uses el reactivo antes de la verificación independiente.
