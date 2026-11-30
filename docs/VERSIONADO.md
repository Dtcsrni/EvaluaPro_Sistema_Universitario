# Versionado y evolución de EvaluaPro

## Una fuente y varios identificadores

La versión SemVer del producto tiene una única fuente editable: `package.json` en
la raíz del monorepo. Paquetes, lockfiles, `config/app-version.json`,
`config/hub-version.json`, el contrato del host y OpenAPI son proyecciones de esa
versión, no lugares para definirla por separado. Comprueba la coherencia con
`npm run version:check`; repara destinos desde la fuente con `npm run version:sync`;
incrementa todas las proyecciones en una operación con
`npm run version:set -- X.Y.Z --impact=patch --spec=SPEC-NNN --reason="..."`.

El comando `version:set` acepta SemVer estable o prerelease `-alpha.N`, `-beta.N`
o `-rc.N`, pero exige una clasificación explícita (`major`, `minor`, `patch`,
`prerelease` o `promotion`), una spec `approved`/`implemented`, una justificación
de al menos 20 caracteres y un movimiento compatible con esa clasificación. Sin
esa intención falla antes de modificar archivos. No ejecuta publicación ni crea
tags. Cada incremento añade origen, destino, tipo, spec, justificación y fecha a
`docs/release/version-history.json` en la misma operación atómica que las demás
proyecciones. `version:check` valida la secuencia del historial y la alinea con la
versión canónica. La justificación debe ser técnica y no incluir secretos ni
datos personales. Si una sincronización se interrumpe, identifica los archivos
que deben repararse. El registro inicia en la candidata vigente `1.2.32`; no
infiere decisiones históricas anteriores a ese punto.

La versión de producto, el identificador único de build, el contrato OMR, las
versiones de contratos de módulo, un tag, una release y la versión instalada son
identidades distintas. La versión SemVer describe el payload; el ID de build
comprueba que frontend y backend provienen de la misma compilación. El contrato
OMR y los módulos evolucionan según sus políticas específicas y no se igualan a
la versión de la aplicación.

## Cómo evolucionar SemVer

- **MAJOR:** cambio incompatible de interfaces, formatos o comportamiento para
  consumidores que no pueda resolverse en una ventana compatible.
- **MINOR:** capacidad nueva compatible con las interfaces y datos existentes.
- **PATCH:** corrección compatible sin ampliar la superficie funcional.
- **Prerelease:** `-alpha.N`, `-beta.N` y `-rc.N` identifican etapas ordenadas de
  una misma candidata; una release estable elimina el sufijo. Una prerelease no
  es una versión estable.

Los cambios normales de una candidata no incrementan la versión por commit,
spec, documentación, refactor o prueba aislados. Se agrupan dentro del mismo
hito. Solo justifican un incremento los cambios con impacto de producto
observable: capacidad compatible (MINOR), corrección compatible de fiabilidad,
seguridad o comportamiento (PATCH), o ruptura incompatible (MAJOR). La spec y
la justificación hacen auditable esa clasificación. Al congelar el alcance se
eleva una sola vez la candidata; las correcciones de esa candidata no publicada
conservan su número.

Una candidata numerada no equivale a una versión promovida. Antes de publicar,
instalar o anunciar una versión estable deben pasar todos los gates de
[`RELEASE_GATE_STABLE.md`](RELEASE_GATE_STABLE.md) para el mismo SHA y existir
las evidencias exigidas. Si falta o falla un gate, el resultado es No-Go: se
corrige la misma candidata sin otro incremento. No se reutiliza una versión ya
publicada con contenido distinto.

## Canales de publicación

- `app-vX.Y.Z` activa la publicación del producto/cloud cuando ese canal está
  habilitado.
- `hub-vX.Y.Z` activa el build y la publicación del Installer Hub Windows.
- Para todo candidato `docente-local`, app, backend, frontend, portal, Hub,
  manifiestos y lockfiles deben compartir exactamente `X.Y.Z`. Los tags mantienen
  sus nombres históricos por compatibilidad con los workflows; apuntan al mismo
  commit y número cuando se publican ambos canales.
- El MSI informa la versión del producto; el Hub informa su versión. El manifiesto
  conserva los campos separados para los consumidores históricos, y el gate exige
  su igualdad en candidatos nuevos.

Un tag, un commit en `main`, un EXE local o una release en borrador no prueban que
la versión esté publicada o instalada. Una release es pública solo cuando GitHub
muestra el artefacto, manifiesto y checksums esperados y sus gates terminan con
éxito. La instalación local se comprueba en el runtime de ese equipo.

## Antes de publicar

1. Ejecutar `npm run version:check` y confirmar versión/tag/SHA candidato.
2. Confirmar que el alcance amerita un hito SemVer, y revisar changelog, specs,
   compatibilidad de datos y pruebas locales modulares de todos los cambios.
3. Construir desde el commit candidato, sellar frontend/backend con el mismo ID y
   verificar el manifiesto y los hashes del payload.
4. Validar en verde todos los gates del candidato exacto y el instalador en un
   entorno aislado: instalación limpia, actualización,
   preservación de datos, runtime, recuperación y rollback.
5. Ejecutar los gates de release aplicables, incluida evidencia real de Classroom
   cuando el candidato incluya esa integración. Las pruebas simuladas no la
   sustituyen.
6. Publicar una sola vez y comprobar desde GitHub los assets, checksums y estado.

Consulta [política de tags](TAGGING_POLICY.md), [estado de releases](RELEASE_STATUS.md),
[gate estable](RELEASE_GATE_STABLE.md), [versión OMR](POLITICA_VERSIONES_CANONICAS.md)
y [changelog](../CHANGELOG.md).
