# Diagnóstico de Windows en modo de lectura

Usa valores documentados por el manifiesto o la configuración del entorno que estás verificando. Filtra campos; la línea de comandos, eventos y volcado de configuración pueden incluir secretos.

| Señal observada | Sonda mínima | Qué no prueba |
| --- | --- | --- |
| Consola no inicia o la herramienta deniega su uso | Mensaje y código de la herramienta; distinguir si hubo PID y salida del proceso | No dice que el archivo sea ilegible para el usuario ni que Xadiva haya caído. |
| Puerto ocupado o health no responde | Get-NetTCPConnection para puerto esperado, estado Listen y OwningProcess; Get-Process para el PID identificado; revisar salud definida por el runbook | No prueba que el listener sea el correcto, ni que la app esté lista. |
| Servicio reportado como parado | Get-Service por nombre exacto y manifiesto/versionado; correlaciona con hora y PID | Un cierre previo no explica la causa actual. No reinicies el servicio por inferencia. |
| Archivo/ruta no disponible | Test-Path -LiteralPath; Get-Item o Get-Acl sólo si necesarios y autorizados | Ruta incorrecta, permisos insuficientes y límite del sandbox son causas distintas. |
| Fallo en arranque o actualización | Estado y código del launcher/Hub; Get-WinEvent con registro, intervalo y límite acotados cuando el runbook lo pida | Evento más reciente sin correlación temporal no acredita causa ni justifica reparación. |

Ejemplo defensivo en QA: Get-NetTCPConnection -State Listen -LocalPort $puertoVerificado | Select-Object LocalAddress,LocalPort,OwningProcess. Identifica el PID y coteja el ejecutable antes de concluir. Cierra la investigación o deriva si falta autorización, identidad de instancia o evidencia del proceso.

Referencia del cmdlet: [Microsoft Learn: Get-NetTCPConnection](https://learn.microsoft.com/en-us/powershell/module/nettcpip/get-nettcpconnection?view=windowsserver2025-ps).
