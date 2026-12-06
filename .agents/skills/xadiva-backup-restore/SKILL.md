---
name: xadiva-backup-restore
description: "Crea o verifica respaldos restaurables de Xadiva Pro, ensaya recuperación de SQLite y adjuntos o valida migraciones de datos en un entorno aislado. No instala ni publica."
---

# xadiva-backup-restore

Separa **inventario → exportación → validación → restauración aislada → recuperación real**. Ningún paso autoriza el siguiente. Lee SPEC-147, `docs/INSTANCE_LIFECYCLE.md` y los contratos de instantáneas del build activo.

1. Confirma instancia, versión/esquema, alcance (materias activas e historial, adjuntos, configuración y archivos requeridos), espacio y destino privado. No incluyas credenciales crudas ni subas datos reales a servicios externos. Si el alcance requiere un secreto, usa el mecanismo documentado y nunca lo muestres.
2. Obtén una instantánea consistente usando la exportación admitida. No copies el .sqlite de un proceso activo ignorando WAL; no ejecutes checkpoint, reparación ni borrado en la instancia original para facilitar la copia. Inventaría tamaño y hashes, y conserva intacto el artefacto.
3. Verifica autenticidad/propietario, checksum y legibilidad antes de importar. Restaura en instancia desechable, sin conexiones salientes a Classroom/Portal, con DB/artefactos/puertos propios. Un dry-run no es una restauración.
4. Comprueba integridad SQLite sobre la copia, claves foráneas y esquema según contrato; compara recuentos de materias, padrón, exámenes, notas, adjuntos y relaciones con evidencia agregada. Arranca el build de recuperación y prueba lecturas clave. Ensaya rechazo de paquete truncado o de dueño incorrecto en QA. Para migraciones, ensaya versión origen→candidata y la vuelta desde la copia previa.
5. Declara restaurable solo si arranca y mantiene datos y relaciones. Registra qué se comprobó y tiempo medido. Nunca sobreescribas datos reales ni deseches el respaldo previo por una prueba aprobada.
