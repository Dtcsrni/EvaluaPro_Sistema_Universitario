/**
 * validacionesClassroom
 *
 * Responsabilidad: Contrato de validaciones de entrada/salida del dominio.
 * Limites: No relajar reglas sin actualizar tests y contratos de API.
 */
import { z } from 'zod';
import { esquemaObjectId } from '../../compartido/validaciones/esquemas.js';

export const esquemaMapearClassroom = z
  .object({
    periodoId: esquemaObjectId,
    courseId: z.string().trim().min(1).max(128),
    courseWorkId: z.string().trim().min(1).max(128),
    tituloEvidencia: z.string().trim().min(1).max(180).optional(),
    descripcionEvidencia: z.string().trim().max(600).optional(),
    ponderacion: z.number().min(0).max(100).optional(),
    corte: z.number().int().min(1).max(3).optional(),
    activo: z.boolean().optional(),
    asignacionesAlumnos: z
      .array(
        z
          .object({
            classroomUserId: z.string().trim().min(1).max(128),
            alumnoId: esquemaObjectId
          })
          .strict()
      )
      .max(300)
      .optional(),
    metadata: z.record(z.string(), z.unknown()).optional()
  })
  .strict();

export const esquemaPullClassroom = z
  .object({
    periodoId: esquemaObjectId,
    courseId: z.string().trim().min(1).max(128).optional(),
    courseWorkId: z.string().trim().min(1).max(128).optional(),
    dryRun: z.boolean().optional(),
    limiteSubmissions: z.number().int().min(1).max(500).optional()
  })
  .strict();

export const esquemaActualizarMapeoAlumnosCurso = z
  .object({
    periodoId: esquemaObjectId,
    asignaciones: z
      .array(
        z
          .object({
            classroomUserId: z.string().trim().min(1).max(128),
            alumnoId: esquemaObjectId.nullable().optional()
          })
          .strict()
      )
      .max(500)
  })
  .strict();

export const esquemaActividadClassroomSeleccionada = z
  .object({
    courseId: z.string().trim().min(1).max(128),
    courseWorkId: z.string().trim().min(1).max(128),
    tituloEvidencia: z.string().trim().min(1).max(180).optional(),
    descripcionEvidencia: z.string().trim().max(600).optional(),
    ponderacion: z.number().min(0).max(100).optional(),
    corte: z.number().int().min(1).max(3).optional(),
    destinoColumna: z.enum([
      'Tareas y Ejercicios 1er Parcial', 'Practica 1er Parcial',
      'Tareas y Ejercicios 2do Parcial', 'Practica 2do Parcial',
      'Evaluación Continua Global', 'Excluir'
    ]).nullable().optional(),
    activo: z.boolean().optional(),
    incluirEnPromedio: z.boolean().optional(),
    faltantesConfirmados: z.array(z.string().trim().min(1).max(128)).max(500).optional(),
    reentregasConfirmadas: z.array(z.string().trim().min(1).max(128)).max(500).optional()
  })
  .strict()
  .superRefine((actividad, contexto) => {
    const corteEsperado: Record<string, number> = {
      'Tareas y Ejercicios 1er Parcial': 1,
      'Practica 1er Parcial': 1,
      'Tareas y Ejercicios 2do Parcial': 2,
      'Practica 2do Parcial': 2,
      'Evaluación Continua Global': 3
    };
    const corteDestino = actividad.destinoColumna ? corteEsperado[actividad.destinoColumna] : undefined;
    if (corteDestino !== undefined && actividad.corte !== corteDestino) {
      contexto.addIssue({
        code: 'custom',
        path: ['destinoColumna'],
        message: `El destino ${actividad.destinoColumna} debe corresponder al corte ${corteDestino}.`
      });
    }
  });

export const esquemaPreviewImportacionClassroom = z
  .object({
    periodoId: esquemaObjectId,
    actividades: z.array(esquemaActividadClassroomSeleccionada).min(1).max(100),
    limiteSubmissions: z.number().int().min(1).max(500).optional()
  })
  .strict();

export const esquemaEjecutarImportacionClassroom = esquemaPreviewImportacionClassroom;

export const esquemaIniciarJobImportacionClassroom = esquemaPreviewImportacionClassroom.extend({
  clientRequestId: z.string().uuid(),
  planHash: z.string().regex(/^[a-f0-9]{64}$/i)
}).strict();

export const esquemaImportarAlumnosClassroom = z
  .object({
    periodoId: esquemaObjectId,
    alumnos: z
      .array(
        z
          .object({
            classroomUserId: z.string().trim().min(1).max(128),
            fullName: z.string().trim().min(1).max(180),
            emailAddress: z.string().trim().max(180).optional().nullable(),
            matricula: z.string().trim().max(64).optional().nullable()
          })
          .strict()
      )
      .min(1)
      .max(500)
  })
  .strict();
