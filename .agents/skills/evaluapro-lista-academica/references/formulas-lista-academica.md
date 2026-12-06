# Fórmulas de referencia para listas académicas

Se inspeccionó el libro indicado como referencia, `ejemplo.xlsx`, hoja **LIBRO DE CALIFICACIONES**. El XML del libro contiene **44 celdas con fórmula**, organizadas en **11 patrones** compartidos para las filas 11 a 14. Se guardan todos los patrones y sus rangos: las fórmulas compartidas de Excel se expanden cambiando las referencias relativas por fila, mientras las referencias con `$` permanecen fijas.

Estas fórmulas son las expresiones exactas del archivo consultado; no convierten su esquema en universal. Antes de reutilizarlas, confirma que la lista actual tenga los mismos encabezados, significados, escalas y filas.

## Fórmulas exactas y rangos

Las expresiones se muestran en sintaxis interna de Excel (funciones en inglés, comas y `=` inicial). Cada patrón aplica a la celda y al rango indicados; al copiarlo hacia abajo, las referencias relativas se desplazan y las absolutas se conservan.

| Celda inicial | Rango observado | Fórmula exacta en la fila 11 |
|---|---|---|
| `E11` | `E11:E14` | `=CONCATENATE(D11,"@example.invalid")` |
| `AL11` | `AL11:AL14` | `=IF(OR(AJ11="",AK11="",$AJ$7<=0),"",(((AJ11*10/$AJ$7)*0.6+AK11*0.4)/1)*5/10)` |
| `AN11` | `AN11:AN14` | `=IF(OR(AL11="",AM11=""),"",AL11+AM11)` |
| `AQ11` | `AQ11:AQ14` | `=IF(OR(AO11="",AP11="",$AJ$8<=0),"",(((AO11*10/$AJ$8)*0.6+AP11*0.4)/1)*5/10)` |
| `AS11` | `AS11:AS14` | `=IF(OR(AQ11="",AR11=""),"",AQ11+AR11)` |
| `AV11` | `AV11:AV14` | `=IF(OR(AT11="",AU11=""),"",AT11+AU11)` |
| `AW11` | `AW11:AW14` | `=IF(AV11="","",(AV11*5/10)*60/5)` |
| `AX11` | `AX11:AX14` | `=IF(OR(AN11="",AS11=""),"",(AN11*5)/10+(AS11*5)/10)` |
| `AY11` | `AY11:AY14` | `=IF(AX11="","",(AX11*5/10)*40/5)` |
| `AZ11` | `AZ11:AZ14` | `=IF(OR(AW11="",AY11=""),"",AW11+AY11)` |
| `BA11` | `BA11:BA14` | `=IF(AZ11="","",AZ11/10)` |

## Reglas de uso

- La lista de arriba conserva las 11 expresiones de fórmula del libro de referencia. En Excel hay 44 celdas formuladas porque cada patrón cubre cuatro filas; no sustituir las expresiones compartidas vacías del XML por celdas vacías en el archivo de trabajo.
- Las fórmulas `AL` y `AQ` devuelven vacío si faltan entradas o si el denominador fijo (`AJ7` o `AJ8`) no es positivo. Conserva esas guardas y los pesos `0.6` y `0.4` al replicar este esquema.
- `AN`, `AS` y `AV` suman dos componentes y devuelven vacío cuando cualquiera está vacío. `AW`, `AX`, `AY`, `AZ` y `BA` forman la cadena de cálculo posterior exactamente como aparece arriba; no reconstruyas ni sustituyas sus expresiones con una fórmula aproximada.
- En la lista de Legalidad y Marketing corregida, no debe existir dependencia de `BB` (bono) en las fórmulas. El bono se aplica directamente al examen global solo si este es menor que 5. EvaluaPro puede guardar la calificación del examen con el bono ya aplicado: comprueba el registro fuente para no duplicarlo. No lo sumes otra vez en la cadena de fórmulas.
- Si los encabezados, las dependencias, la escala o el curso no coinciden, usa estas expresiones solo como antecedente y determina el cálculo desde el esquema real y la regla confirmada por el docente.

## Comprobación tras editar

1. Comprueba la expresión de cada celda afectada y el valor calculado que verá el lector.
2. Recalcula las celdas dependientes con una herramienta compatible y reabre el libro para verificar resultados.
3. Confirma que se preservaron las demás fórmulas, los datos fuente y el formato; informa por separado cambios de fórmula y cambios de valores almacenados/cacheados.
