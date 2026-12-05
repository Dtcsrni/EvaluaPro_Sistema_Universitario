# Firmas y claves criptográficas

EvaluaPro mantiene cuatro dominios de firma separados porque autentican datos distintos:

| Dominio | Uso | Configuración principal | Diagnóstico |
| --- | --- | --- | --- |
| JWT de sesión | Autenticar sesiones docentes y credenciales API delegadas | `JWT_SECRETO` | `signing:doctor --profile=local` |
| HMAC OMR | Firmar/verificar QR de exámenes y sus keyIds | `OMR_QR_HMAC_KEY_ID`, `OMR_QR_HMAC_SECRET` o `OMR_QR_HMAC_SECRETS_JSON` | `signing:doctor --profile=local` |
| JWT de licencia | Emitir y verificar licencias | `LICENCIA_JWT_*` | `signing:doctor --profile=license` |
| Authenticode | Identificar el editor de bundles y binarios Windows | `EVALUAPRO_SIGN_CERT_*` | `signing:doctor --profile=release` |

Las claves no deben intercambiarse ni reutilizarse entre dominios. El legado HS256 puede compartir o heredar `JWT_SECRETO` en desarrollo; en producción, el emisor rechaza nuevas licencias HS256 si falta una clave propia o coincide con la de sesión. La verificación de tokens históricos conserva la política `LICENCIA_JWT_PERMITIR_LEGACY_HS256`. `signing:doctor --profile=license` detecta la configuración compartida. El QR OMR necesita su keyring para verificar lotes históricos; Authenticode depende de la confianza Windows y del certificado público distribuido. Un JWT de sesión no reemplaza ninguna de esas pruebas.

## Revisión local

El doctor es de solo lectura. Para revisar el archivo que usa una instalación:

```powershell
npm run signing:doctor -- --profile=local --env-file="C:\ruta\EvaluaPro\.env"
```

Para una vista única de los cuatro dominios usa `npm run signing:doctor -- --profile=all`;
`--profile=local`, `license` y `release` sirven para revisar solo la parte que
se está preparando. La unificación reduce los pasos de diagnóstico, mientras
cada dominio conserva sus propias claves, algoritmos y verificaciones.

Para revisar un archivo de entorno de licencias o la preparación de firma de release, usa `--profile=license` o `--profile=release`. `--profile=all` requiere configuración presente para los cuatro dominios. Si se omite `--env-file`, inspecciona únicamente el entorno del proceso.

La salida muestra estados y nombres de configuración, nunca secretos, contraseñas, PEM, PFX ni contenido del keyring. Un resultado `OK` confirma presencia y consistencia de configuración; no prueba que un token o ejecutable concreto tenga una firma válida.

En `EvaluaPro-release-manifest.json`, `signed=true` indica que Authenticode verificó la integridad del artefacto con el certificado público exacto del release. Para certificados autofirmados esto no equivale a confianza instalada en Windows: esa confianza sigue siendo una decisión separada del usuario.

## Verificación que produce la firma

- JWT de sesión: verificar en el backend que emitió el token y comprobar issuer/expiración según el endpoint.
- QR OMR: verificar contra el keyring instalado y el `keyId` incluido en cada QR; ante clave ausente o firma inválida el flujo se abstiene de calificar.
- Licencias: `servicioComercialCore` fija algoritmos permitidos, issuer, audience y `kid`; no se debe habilitar un algoritmo diferente desde el encabezado del token.
- Paquete Windows: `npm run installer:release:prepare` firma, regenera hashes/manifiesto y comprueba Authenticode. Un diagnóstico previo no sustituye esa validación.

El ciclo de vida de claves (generación, almacenamiento, rotación, retención histórica y revocación) sigue perteneciendo al servicio/artefacto correspondiente. El doctor no genera ni rota claves y no modifica el almacén de certificados.
