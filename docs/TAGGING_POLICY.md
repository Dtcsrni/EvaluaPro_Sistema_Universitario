# Política de tags y releases

La fuente versionada y editable es `package.json` raíz; consulta
[Versionado y evolución](VERSIONADO.md) para decidir el incremento SemVer. Antes
de etiquetar, `npm run version:check` debe validar todos los manifiestos y
lockfiles. El incremento se reserva para un hito significativo con spec y
justificación SemVer; los cambios ordinarios se acumulan sin elevar la versión.
Los tags no definen ni corrigen la versión del código.

- Aplicación: `app-vX.Y.Z`; su workflow publica el canal de aplicación habilitado.
- Installer Hub: `hub-vX.Y.Z`; su workflow construye/publica el instalador Windows.
- En releases nuevas `docente-local`, ambos tags usan la misma versión y commit.
- Prereleases usan `-alpha.N`, `-beta.N` o `-rc.N` y nunca se presentan como
  estables.
- Cada tag referencia un commit inmutable. No se permiten aliases, tags
  reubicados, reutilización de versión ni reemplazo de assets publicados.

## Promoción

1. El trabajo vive en ramas de cambio y primero integra al commit candidato.
2. Verifica que el hito es significativo; verifica SemVer, tag, SHA, changelog,
   specs, contratos y `version:check`.
3. Ejecuta las gates modulares locales afectadas antes de iniciar CI/CD. Una falla
   de CI debe corregirse en la candidata y volver a validarse desde el inicio
   necesario; no se omiten pruebas para acelerar la publicación.
4. La publicación estable exige que todos los gates requeridos estén verdes para
   el mismo SHA, además de artefacto firmado, hashes, manifiesto, pruebas
   aisladas de instalación/actualización/rollback y las evidencias reales de
   integración aplicables, incluida Classroom cuando corresponda.
5. Después de publicar, verifica en GitHub release, assets, checksums, tag y SHA.
   Solo entonces se describe la versión como pública/estable.

Para conocer el estado actual consulta GitHub Releases y
[Estado de releases](RELEASE_STATUS.md); no uses un corte histórico como estado
vigente.
