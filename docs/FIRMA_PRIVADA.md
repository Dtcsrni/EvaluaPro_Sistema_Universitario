# Xadiva Pro · Firma de versiones para Windows

El único canal oficial es [GitHub Releases del repositorio](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases). No se usan tiendas, servidores alternativos de descarga ni servicios externos de sellado de tiempo. Windows necesita confianza local y puede mostrar advertencias. La raíz privada no confiere reputación pública.

## Prueba sin confianza permanente

Desde la raíz del repositorio y con Node 24 y PowerShell 7.4 o posterior en Windows, ejecutar `npm run test:release:integrity`, `npm run test:signing:pki` y `npm run test:update`. Para incluir Authenticode, compilar primero el helper WiX en Release para win-x64 y ejecutar `pwsh -NoProfile -File scripts/tests/private-pki.ps1 -SignTool <ruta-validada-al-SDK>\signtool.exe`. Se firma una copia temporal del helper, se comprueba CMS, se altera un byte y se exige rechazo. La cadena de prueba usa CustomRootTrust en memoria. Al terminar se retira el directorio temporal.

## Alta del editor

1. Preparar un equipo de firma controlado y desconectado. Verificar los binarios de Node y PowerShell. Usar una ubicación nueva en almacenamiento cifrado, fuera del repositorio y de carpetas sincronizadas. Inyectar mediante el gestor de secretos tres contraseñas aleatorias independientes de al menos 20 caracteres en el proceso de alta (`XADIVA_ROOT_PASSWORD`, `XADIVA_PFX_PASSWORD` y `XADIVA_MANIFEST_PASSWORD`). No incluirlas en comandos, archivos de trabajo ni logs.
2. Ejecutar `pwsh -NoProfile -File scripts/signing/new-private-pki.ps1 -OutputDirectory <directorio-nuevo>`. La raíz RSA de 4096 bits dura 15 años, limita la cadena a un nivel y solo admite firma de código. El firmante dura dos años. La clave Ed25519 se cifra como PKCS#8.
3. Mantener `offline-root.pfx` desconectado, con respaldo cifrado y contraseña custodiada aparte. No enviarlo al repositorio, CI ni equipos cliente. Separar también el firmante y su contraseña. Cerrar la sesión de aprovisionamiento. Entregar al integrador únicamente la política pública generada y las huellas verificadas.
4. Verificar de forma independiente SHA-256 de `root.cer` y `signer.cer`, y la clave pública Ed25519. Revisar y versionar exclusivamente los valores públicos de `scripts/release-trust.json` antes de construir. La política inicial vacía bloquea lanzamientos. No confiar en una clave incluida en el mismo manifiesto que se verifica.
5. Solo con autorización, el administrador registra la raíz pública verificada en los equipos de firma y destino según su política de Windows. No importar el certificado del firmante como raíz. La confianza de un usuario puede no extenderse al contexto elevado. Verificar el contexto efectivo antes de una instalación. No relajar SmartScreen, App Control ni WinVerifyTrust.
6. El firmador requiere la clave de firma de código instalada y `EVALUAPRO_SIGN_CERT_THUMBPRINT`, o el PFX del firmante en `EVALUAPRO_SIGN_CERT_BASE64` con `EVALUAPRO_SIGN_CERT_PASSWORD`. Para Ed25519 configurar `XADIVA_MANIFEST_KEY_PATH` al archivo cifrado `manifest-key.pem` o su base64 en `XADIVA_MANIFEST_KEY_BASE64`, junto con `XADIVA_MANIFEST_PASSWORD`. Usar un ejecutor de confianza con el SDK de Windows, WiX y la raíz previamente validada. La raíz privada nunca se necesita en el ejecutor. No compartir secretos con PR ni ramas no revisadas.
7. Ejecutar `npm run installer:release:prepare`. Inspeccionar el resultado y verificar localmente la actualización, la preservación de datos y el rollback antes de promover exactamente los bytes comprobados. No reserializar ni editar el manifiesto. Subir únicamente activos públicos aprobados del canal oficial. Una prueba local no autoriza publicar.

## Formato, renovación y recuperación

La propiedad `integrity` contiene la firma Ed25519 en base64 de los bytes UTF-8 de la cabecera de dominio, el identificador del repositorio y el JSON compacto del resto del documento en el orden de propiedades emitido por Node. El instalador se identifica por la versión y su SHA-256. La URL se deriva del repositorio y de la etiqueta `hub-vX.Y.Z`. Una firma Ed25519 sigue siendo comprobable al vencer el certificado, pero no sustituye la validación Authenticode sin sello de tiempo.

Renovar con antelación al límite de 30 días. Usar una ubicación nueva y `-ExistingRootPfx <ruta-offline>` en el equipo desconectado. Publicar primero una versión puente firmada con las claves actuales que autorice ambos juegos públicos. Después, firmar con las nuevas claves. Retirar las antiguas de `keys` y `signers` e incluir sus valores exactos en `revoked` cuando termine la transición. Mantener `minimum` de forma monotónica. Las instalaciones antiguas que no reciban la versión puente necesitan alta supervisada. La revocación local no es un servicio de revocación remoto.

Ante pérdida o exposición, suspender las publicaciones y retirar la confianza afectada con el administrador. Verificar la identidad de reemplazo fuera del canal afectado antes de reanudar. Conservar una copia probada del último instalador válido y un respaldo restaurable de SQLite y adjuntos. Para recuperar una operación interrumpida seguir el diario de SPEC-176. No reducir el mínimo ni aceptar firmas inválidas para forzar un rollback.

## Revocación en Windows

Windows puede devolver `RevocationStatusUnknown` aunque la raíz esté instalada. El administrador debe comprobar la lista de revocación de certificados (CRL) firmada por esa raíz, su huella SHA-256, el número creciente, las entradas y la fecha `NextUpdate`. Conservar estos valores en el inventario independiente del emisor. Distribuir solo la lista pública. La confianza de este procedimiento se limita al usuario actual.

Para renovar sin cambiar las revocaciones, usar la última CRL aprobada y la contraseña de la raíz en `XADIVA_ROOT_PASSWORD`, en el proceso de firma controlado. No calcular las huellas esperadas desde archivos recibidos sin verificar. El comando crea un archivo nuevo con 30 días de vigencia. No usarlo para incorporar revocaciones nuevas ni en caso de compromiso de claves.

```powershell
pwsh -NoProfile -File scripts/signing/renew-private-crl.ps1 -RootPfx $rootPfx -RootSha256 $rootPin -PreviousCrl $anterior -PreviousSha256 $pinAnterior -OutputPath $nueva
certutil -dump $nueva
```

Una vez verificada la nueva lista y con autorización, registrar mediante `certutil -user -addstore CA $nueva`. Verificar de nuevo la cadena y el instalador con `Get-AuthenticodeSignature`. Si falla la renovación, bloquear la distribución. No desactivar la comprobación de revocación.

La prueba `npm run test:signing:pki` verifica con una raíz efímera que se conservan las revocaciones, aumenta el número y se rechaza una lista de origen alterada.
