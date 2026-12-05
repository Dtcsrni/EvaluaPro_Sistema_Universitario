---
id: SPEC-177
titulo: Revisión unificada y segura de firmas
version: 1.1.0
fecha: 2026-12-05
autor: Codex
modulo: seguridad_firmas
estado: approved
---

# SPEC-177: Revisión unificada y segura de firmas

## Contexto

EvaluaPro usa cuatro dominios criptográficos operativamente distintos: JWT de sesión docente, HMAC de QR OMR, JWT de licencia y Authenticode para artefactos Windows. La preparación y diagnóstico requiere conocer varias variables, scripts y reglas. La mejora debe centralizar la revisión previa sin compartir claves, alterar algoritmos, rotar secretos ni afirmar que un artefacto está firmado por solo detectar configuración.

## Requisitos Funcionales

- **REQ-001:** Un comando `signing:doctor` revisa los cuatro dominios y permite perfiles `local`, `license`, `release` y `all`; cada perfil declara qué controles son requeridos, opcionales o no aplicables.
- **REQ-002:** El comando puede leer un `.env` explícito como fuente autoritativa o el entorno del proceso si no se especifica archivo. No modifica archivos, variables del proceso, almacenes de certificados ni credenciales.
- **REQ-003:** La revisión detecta ausencia/configuración insuficiente de JWT de sesión, keyId/secreto/keyring OMR, claves de firma/verificación de licencias y credencial Authenticode más requisitos de firma local para release.
- **REQ-004:** La salida contiene estados, nombres de variables y acciones; nunca valores, tamaños, fragmentos, hashes ni material de clave. Los errores de configuración no deben incorporar valores secretos.
- **REQ-005:** Se conservan los contratos criptográficos actuales. El diagnóstico distingue configuración presente de firma efectivamente verificada; `installer:release:prepare` y las verificaciones existentes siguen siendo la autoridad de firma del artefacto.
- **REQ-006:** `--profile=all` es la ruta operativa única para revisar los cuatro dominios; reporta cada dominio requerido en orden estable y falla si cualquiera está incompleto, sin combinar claves ni algoritmos.

## Criterios de Aceptación

- **AC-001 (REQ-001):** Pruebas cubren perfiles y la clasificación de requeridos/opcionales/no aplicables.
- **AC-002 (REQ-002):** El `.env` explícito no se contamina con el entorno padre y el flujo queda probado sin modificarlo.
- **AC-003 (REQ-003):** Pruebas cubren sesión, keyring OMR, licencias RS256/HS256 y requisitos Authenticode de release, incluidos casos incompletos/malformados.
- **AC-004 (REQ-004):** Un secreto centinela no aparece en JSON, texto, errores ni salida de proceso.
- **AC-005 (REQ-005):** No se añade código que firme/verifique tokens o artefactos ni se cambia ningún algoritmo o clave.
- **AC-006 (REQ-006):** Una prueba local ejecuta el CLI `--profile=all`, verifica que reporte los cuatro dominios en orden y que falle por separado si falta la configuración principal de cualquiera; la salida no contiene valores secretos.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002 | Selección de perfil y precedencia del archivo de entorno | `scripts/tests/signature-doctor.test.mjs` | Local 11/11 verde; CI pendiente |
| REQ-003 | Estado de los cuatro dominios y casos incompletos | `scripts/tests/signature-doctor.test.mjs` | Local 11/11 verde; CI pendiente |
| REQ-004 | Redacción de salida y errores sin material secreto | `scripts/tests/signature-doctor.test.mjs` | Local 11/11 verde; CI pendiente |
| REQ-005 | Solo diagnóstico; no muta ni sustituye el firmador/verificador real | `scripts/tests/signature-doctor.test.mjs` | Local 11/11 verde; CI pendiente |
| REQ-006 | Perfil único de los cuatro dominios y cierre ante configuración faltante | `scripts/tests/signature-doctor.test.mjs` | Local 11/11 verde; CI pendiente |
