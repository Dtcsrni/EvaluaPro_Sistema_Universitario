---
id: SPEC-184
titulo: Firma privada y distribución de Xadiva Pro por el repositorio oficial
version: 1.0.0
fecha: 2026-12-13
autor: Codex
modulo: modulo_instalador_windows
estado: draft
---

## Contexto

La distribución estable de docente-local usa GitHub Releases. Una suma publicada junto con el binario permite comprobar la descarga, pero por sí sola no autentica al editor. El canal se conserva y el manifiesto incorpora una firma independiente.

## Requisitos Funcionales

- **REQ-001:** Una raíz privada restringida a firma de código emite y renueva certificados. Las claves privadas se cifran fuera del árbol y el aprovisionamiento no instala confianza en Windows.
- **REQ-002:** El manifiesto de la versión única liga el repositorio, commit, versión, flavor, nombre y SHA-256 del EXE a una clave Ed25519 autorizada. Una política vacía bloquea la promoción.
- **REQ-003:** El actualizador y AppHost verifican origen oficial, manifiesto, binario y editor antes de ejecutar. Una rotación exige autorización previa. La recuperación transaccional local mantiene su contrato.
- **REQ-004:** MSI y los verificadores incluyen las dependencias de verificación. El operador revisa las huellas por separado y conserva la raíz privada desconectada.

## Criterios de Aceptación

- Una cadena temporal funciona únicamente bajo confianza explícita. Una raíz distinta, caducidad, revocación local, cambio de un byte, firma desconocida y versión inferior al mínimo producen rechazo.
- La validación automatizada no publica, no instala certificados y no inicia un instalador descargado. El cierre de producción requiere probar actualización y recuperación de un candidato autorizado según SPEC-176.

## Matriz de Trazabilidad

| Requisito | Evidencia | Estado |
| --- | --- | --- |
| REQ-001 | `scripts/tests/private-pki.ps1` | Prueba local con certificados efímeros |
| REQ-002 | `scripts/tests/release-integrity.test.mjs`, `scripts/tests/installer-release-manifest.test.mjs` | Contrato automatizado |
| REQ-003 | `scripts/tests/update-manager.test.mjs`, `scripts/tests/update-api.test.mjs`, `scripts/tests/app-host-health.contract.test.mjs`, `scripts/tests/installer-upgrade-e2e-contract.test.mjs` | La comprobación nativa exige `scripts/verify-update-installer-signature.ps1` y rechaza otras rutas PS1 y VBS. Verificados los cuatro manifiestos de CI 49241694975. Pendiente actualización automática real |
| REQ-004 | `scripts/tests/installer-hub-contract.test.mjs` | Contrato de empaquetado |

## Riesgos y límites

La confianza inicial, la custodia, la rotación, la revocación y la reversión se describen en [la guía de firma](../FIRMA_PRIVADA.md). No se promete reputación pública ni sello de tiempo.
