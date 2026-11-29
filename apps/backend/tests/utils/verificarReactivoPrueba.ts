import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import request from 'supertest';

export async function verificarReactivoPrueba(
  app: Express,
  auth: { Authorization: string },
  reactivoId: string,
  respuestaDerivada = 'A'
) {
  const detalle = await request(app)
    .get(`/api/banco-preguntas/reactivos/${reactivoId}`)
    .set(auth)
    .expect(200);
  const opciones = detalle.body.reactivo.version.opciones as Array<{ clave: string }>;

  return request(app)
    .post(`/api/banco-preguntas/reactivos/${reactivoId}/verificaciones`)
    .set(auth)
    .send({
      clientRequestId: randomUUID(),
      contentHash: detalle.body.reactivo.version.contentHash,
      respuestaDerivada,
      razonamiento: `La respuesta ${respuestaDerivada} es la solución derivada del reactivo de control.`,
      opcionesRevision: opciones.map((opcion) => ({ clave: opcion.clave, evaluacion: `Evaluación de control de ${opcion.clave}.` })),
      fuentes: [{ titulo: 'Referencia de fixture', referencia: 'Solución de control conocida, preparada para pruebas automatizadas.' }]
    })
    .expect(201);
}
