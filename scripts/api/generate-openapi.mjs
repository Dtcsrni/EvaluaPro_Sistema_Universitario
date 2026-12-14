import { readFile, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { aplicarContratosClassroomGrades } from './classroom-grading-openapi.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const delegatedScopesSource = await readFile(path.join(root, 'apps/backend/src/modulos/modulo_autenticacion/servicioApiDelegado.ts'), 'utf8');
const delegatedScopesBlock = delegatedScopesSource.match(/export const PERMISOS_API_DELEGABLES = \[([\s\S]*?)\] as const;/)?.[1] ?? '';
const delegatedScopes = [...delegatedScopesBlock.matchAll(/'([a-z][a-z0-9:-]+)'/g)].map((match) => match[1]);
if (!delegatedScopes.length) throw new Error('No se pudo leer el catálogo de scopes delegables desde el servicio de autorización API.');
const entryPath = path.join(root, 'apps/backend/src/rutas.ts');
const entry = await readFile(entryPath, 'utf8');
const imports = new Map();
for (const match of entry.matchAll(/import\s+([^;\n]+?)\s+from\s+['"]([^'"]+)['"]/g)) {
  const importClause = match[1].trim();
  const moduleSpecifier = match[2];
  if (moduleSpecifier.includes('/rutas')) {
    const defaultName = importClause.match(/^([A-Za-z_$][\w$]*)/)?.[1];
    if (defaultName) imports.set(defaultName, moduleSpecifier.replace(/^\./, 'apps/backend/src').replace(/\.js$/, '.ts'));
  }
  if (moduleSpecifier.endsWith('/composition.js')) {
    const compositionPath = path.resolve(root, moduleSpecifier.replace(/^\.\//, 'apps/backend/src/').replace(/\.js$/, '.ts'));
    const composition = await readFile(compositionPath, 'utf8');
    const routeExports = new Map([...composition.matchAll(/export\s+\{\s*default\s+as\s+([A-Za-z_$][\w$]*)\s*\}\s+from\s+['"]([^'"]+)['"]/g)]
      .map((exportMatch) => [exportMatch[1], path.relative(root, path.resolve(path.dirname(compositionPath), exportMatch[2].replace(/\.js$/, '.ts'))).replaceAll('\\', '/') ]));
    const namedImports = importClause.match(/\{([^}]+)\}/)?.[1] ?? '';
    for (const imported of namedImports.split(',')) {
      const localName = imported.trim().split(/\s+as\s+/).at(-1);
      if (localName && routeExports.has(localName)) imports.set(localName, routeExports.get(localName));
    }
  }
}

const mounts = [];
let authRequired = false;
for (const line of entry.split(/\r?\n/)) {
  if (line.includes('router.use(requerirDocente)')) authRequired = true;
  const mount = line.match(/router\.use\(['"]([^'"]+)['"],\s*([A-Za-z_$][\w$]*)\)/);
  if (mount && imports.has(mount[2])) mounts.push({ prefix: mount[1], file: imports.get(mount[2]), secured: authRequired });
}
mounts.push({ prefix: '/', file: 'apps/backend/src/rutas.ts', secured: false, inline: true });

const openapiPath = path.join(root, 'scripts/api/openapi.json');
const catalogPath = path.join(root, 'scripts/api/CRUD_CATALOG.md');
const spec = JSON.parse(await readFile(openapiPath, 'utf8'));
const packageJson = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
spec.info.version = packageJson.version;
spec.components.schemas.OmrReviewCandidate = {
  type: 'object',
  required: ['opcion', 'score', 'fillRatioCore', 'estadoMarca'],
  properties: {
    opcion: { type: 'string', enum: ['A', 'B', 'C', 'D', 'E'] },
    score: { type: 'number', minimum: 0, maximum: 1 },
    fillRatioCore: { type: 'number', minimum: 0, maximum: 1 },
    estadoMarca: { type: 'string', enum: ['no_marcada', 'parcial', 'marcada', 'tachada'] }
  },
  additionalProperties: false
};
spec.components.schemas.OmrReviewResponse = {
  type: 'object',
  required: ['numeroPregunta', 'opcion', 'opcionDetectada', 'confianza', 'flags', 'candidatas'],
  properties: {
    numeroPregunta: { type: 'integer', minimum: 0 },
    opcion: { type: ['string', 'null'], enum: ['A', 'B', 'C', 'D', 'E', null] },
    opcionDetectada: { type: ['string', 'null'], enum: ['A', 'B', 'C', 'D', 'E', null] },
    confianza: { type: 'number', minimum: 0, maximum: 1 },
    estadoRespuesta: { type: 'string', enum: ['respondida', 'sin_marca', 'ambigua', 'doble_marca', 'tachada', 'manual_review'] },
    flags: { type: 'array', items: { type: 'string', enum: ['doble_marca', 'bajo_contraste', 'fuera_roi', 'parcial_detectada', 'tachada_detectada'] }, uniqueItems: true },
    candidatas: { type: 'array', maxItems: 3, items: { $ref: '#/components/schemas/OmrReviewCandidate' } }
  },
  additionalProperties: false
};
const responseOmrJob = {
  description: 'Job OMR con progreso y resultado de calificación automática canónica. Las respuestas nulas verificadas cuentan como incorrectas; identidad, páginas incompletas o calidad insuficiente quedan en revisión.',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        required: ['job'],
        properties: {
          job: {
            type: 'object',
            required: ['pages'],
            properties: {
              summary: {
                type: 'object',
                properties: {
                  automaticGrades: {
                    type: 'object',
                    properties: Object.fromEntries(['processing', 'saved', 'alreadyRecorded', 'failed', 'needsReview'].map((key) => [key, { type: 'integer', minimum: 0 }]))
                  }
                },
                additionalProperties: true
              },
              automaticGrade: {
                type: 'object',
                properties: {
                  status: { type: 'string', enum: ['processing', 'saved', 'already_recorded', 'needs_review', 'failed'] },
                  calificacionId: { type: 'string' },
                  aciertos: { type: 'integer', minimum: 0 },
                  totalReactivos: { type: 'integer', minimum: 0 },
                  calificacionExamen: { type: 'string' },
                  reasonCodes: { type: 'array', items: { type: 'string' } }
                },
                additionalProperties: false
              },
              pages: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    responses: { type: 'array', items: { $ref: '#/components/schemas/OmrReviewResponse' } }
                  },
                  additionalProperties: true
                }
              }
            },
            additionalProperties: true
          }
        },
        additionalProperties: true
      }
    }
  }
};
const responseOmrPagePreview = {
  description: 'Imagen PNG de la página del PDF original asociada al índice de la ingesta; respuesta sin caché y protegida por docente.',
  content: { 'image/png': { schema: { type: 'string', format: 'binary' } } }
};
const responsePeriodoPortada = {
  description: 'Imagen WebP privada de la materia, normalizada y sin metadatos.',
  content: { 'image/webp': { schema: { type: 'string', format: 'binary' } } }
};
const responseHistorialClassroomCapture = {
  description: 'Ficha comprimida WebP privada del promedio Classroom confirmado para el alumno y parcial.',
  content: { 'image/webp': { schema: { type: 'string', format: 'binary' } } },
  headers: {
    'Cache-Control': { schema: { type: 'string', const: 'private, no-store' } },
    ETag: { schema: { type: 'string' } }
  }
};
const classroomHistoryQueryParameters = [
  { name: 'periodoId', in: 'query', required: true, schema: { type: 'string' } },
  { name: 'limite', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 } },
  { name: 'cursor', in: 'query', required: false, schema: { type: 'string' } }
];
const responseOmrReferencePreview = {
  description: 'Imagen PNG de la página equivalente del PDF de referencia, validada por QR firmado y examen/página del lote; sin caché y protegida por docente.',
  content: { 'image/png': { schema: { type: 'string', format: 'binary' } } }
};
const responseOmrReferencePrevalidation = {
  description: 'Resultado de comparar todos los QR firmados del PDF de referencia con lotes generados del docente. No persiste el archivo ni crea jobs o calificaciones.',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        required: ['reference', 'candidatesEvaluated', 'matches'],
        properties: {
          reference: {
            type: 'object', required: ['pages', 'pagesWithSignedQr', 'sha256'],
            properties: {
              pages: { type: 'integer', minimum: 1, maximum: 600 },
              pagesWithSignedQr: { type: 'integer', minimum: 0, maximum: 600 },
              sha256: { type: 'string', pattern: '^[a-f0-9]{64}$' }
            }, additionalProperties: false
          },
          candidatesEvaluated: { type: 'integer', minimum: 1, maximum: 100 },
          matches: {
            type: 'array',
            items: {
              type: 'object', required: ['assessmentId', 'loteId', 'examCount', 'expectedPages', 'matchedPages'],
              properties: {
                assessmentId: { type: 'string' }, loteId: { type: 'string' },
                examCount: { type: 'integer', minimum: 1 }, expectedPages: { type: 'integer', minimum: 1 }, matchedPages: { type: 'integer', minimum: 1 }
              }, additionalProperties: false
            }
          }
        }, additionalProperties: false
      }
    }
  }
};
const requestOmrReferencePrevalidation = {
  required: true,
  content: {
    'multipart/form-data': {
      schema: {
        type: 'object', required: ['assessmentIds', 'referencia'], additionalProperties: false,
        properties: {
          assessmentIds: { type: 'string', description: 'JSON array de 1 a 100 IDs únicos de exámenes/lotes candidatos del docente.' },
          referencia: { type: 'string', format: 'binary', description: 'PDF generado para cotejar; máximo 120 MiB y 600 páginas.' }
        }
      }
    }
  }
};
const responseJson = { description: 'Respuesta JSON definida por el controlador; ver validador y servicio indicados en metadatos.', content: { 'application/json': { schema: { type: 'object', additionalProperties: true } } } };
const responseError = { description: 'Error HTTP con envelope de aplicación, código y mensaje.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } } };
const safeId = (method, route) => `${method}_${route}`.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
const toOpenApiPath = (route) => route.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
const mergeParameters = (base, additions) => {
  const byKey = new Map();
  for (const parameter of base) byKey.set(`${parameter.in}:${parameter.name}`, parameter);
  for (const parameter of additions) byKey.set(`${parameter.in}:${parameter.name}`, parameter);
  return [...byKey.values()];
};
const omrReferencePreviewParameters = [
  { name: 'generatedAssessmentId', in: 'query', required: false, description: 'Examen del lote y página requeridos si la página de origen aún no está vinculada.', schema: { type: 'string' } },
  { name: 'examPage', in: 'query', required: false, description: 'Página del examen generado; debe enviarse junto con generatedAssessmentId cuando se requiere selección manual.', schema: { type: 'integer', minimum: 1 } }
];
const queryParametersByValidator = {
  esquemaListarCodigosAcceso: [
    { name: 'periodoId', in: 'query', required: false, schema: { type: 'string' } },
    { name: 'estado', in: 'query', required: false, schema: { type: 'string', enum: ['vigente', 'expirado', 'usado'] } },
    { name: 'limite', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
    { name: 'cursor', in: 'query', required: false, schema: { type: 'string', minLength: 1, maxLength: 256, pattern: '^[A-Za-z0-9_-]+$' } }
  ],
  esquemaListarEntregas: [
    { name: 'examenGeneradoId', in: 'query', required: false, schema: { type: 'string' } },
    { name: 'alumnoId', in: 'query', required: false, schema: { type: 'string' } },
    { name: 'periodoId', in: 'query', required: false, schema: { type: 'string' } },
    { name: 'loteId', in: 'query', required: false, schema: { type: 'string', minLength: 1, maxLength: 100 } },
    { name: 'estado', in: 'query', required: false, schema: { type: 'string', enum: ['pendiente', 'entregado'] } },
    { name: 'limite', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
    { name: 'cursor', in: 'query', required: false, schema: { type: 'string', minLength: 1, maxLength: 256, pattern: '^[A-Za-z0-9_-]+$' } }
  ],
  esquemaListarExamenesGenerados: [
    { name: 'periodoId', in: 'query', required: false, schema: { type: 'string' } },
    { name: 'alumnoId', in: 'query', required: false, schema: { type: 'string' } },
    { name: 'plantillaId', in: 'query', required: false, schema: { type: 'string' } },
    { name: 'folio', in: 'query', required: false, schema: { type: 'string', minLength: 1, maxLength: 100 } },
    { name: 'archivado', in: 'query', required: false, schema: { type: 'string', enum: ['1', 'true', 'si', 's', '0', 'false', 'no', 'n'], default: 'false' } },
    { name: 'limite', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 200, default: 100 } },
    { name: 'cursor', in: 'query', required: false, schema: { type: 'string', minLength: 1, maxLength: 256, pattern: '^[A-Za-z0-9_-]+$' } }
  ],
  esquemaListarLotesExamenes: [
    { name: 'plantillaId', in: 'query', required: false, schema: { type: 'string' } },
    { name: 'limite', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
    { name: 'cursor', in: 'query', required: false, schema: { type: 'string', minLength: 1, maxLength: 256, pattern: '^[A-Za-z0-9_-]+$' } }
  ],
  esquemaListarEvidenciasEvaluacion: [
    { name: 'periodoId', in: 'query', required: false, schema: { type: 'string' } },
    { name: 'alumnoId', in: 'query', required: false, schema: { type: 'string' } },
    { name: 'limite', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 400, default: 120 } },
    { name: 'cursor', in: 'query', required: false, schema: { type: 'string', minLength: 1, maxLength: 256, pattern: '^[A-Za-z0-9_-]+$' } }
  ],
  esquemaListarAuditoriaPolitica: [
    { name: 'limite', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 } },
    { name: 'cursor', in: 'query', required: false, schema: { type: 'string', minLength: 1, maxLength: 256, pattern: '^[A-Za-z0-9_-]+$' } }
  ],
  esquemaProgresoGeneracionLote: [
    { name: 'plantillaId', in: 'query', required: false, schema: { type: 'string', minLength: 1 } },
    { name: 'grupo', in: 'query', required: false, schema: { type: 'string', minLength: 1, maxLength: 64 } },
    { name: 'totalEsperado', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 500 } }
  ]
};

const tagFor = (prefix) => {
  const labels = {
    '/salud': 'Sistema', '/autenticacion': 'Autenticación', '/alumnos': 'Alumnos', '/periodos': 'Periodos',
    '/banco-preguntas': 'Reactivos', '/examenes': 'Exámenes', '/entregas': 'Entregas', '/omr': 'OMR',
    '/calificaciones': 'Calificaciones', '/analiticas': 'Analíticas', '/sincronizaciones': 'Sincronización',
    '/evaluaciones': 'Evaluaciones', '/integraciones/classroom': 'Classroom', '/compliance': 'Cumplimiento',
    '/comercial': 'Comercial', '/admin-negocio': 'Administración comercial', '/recuperacion': 'Recuperación',
    '/asistencias': 'Asistencia', '/temarios': 'Temarios', '/hidratacion-cursos': 'Hidratación',
    '/listas-institucionales': 'Listas institucionales', '/papelera': 'Papelera', '/admin': 'Administración'
  };
  return labels[prefix] ?? 'API';
};

let routeCount = 0;
const missingSources = [];
for (const mount of mounts) {
  const sourcePath = path.join(root, mount.file);
  let source;
  try { source = await readFile(sourcePath, 'utf8'); } catch { missingSources.push(mount.file); continue; }
  const declarations = [...source.matchAll(/router\.(get|post|put|patch|delete|head|options)\(\s*(['"])([^'"]+)\2/g)];
  for (const declaration of declarations) {
    const method = declaration[1].toLowerCase();
    const relative = declaration[3];
    const fullRoute = mount.prefix === '/' ? relative : `${mount.prefix === '/' ? '' : mount.prefix}${relative === '/' ? '' : relative.startsWith('/') ? relative : `/${relative}`}`;
    const fullPath = toOpenApiPath(fullRoute || '/');
    const item = spec.paths[fullPath] ?? (spec.paths[fullPath] = {});
    const nextRoute = source.indexOf('router.', declaration.index + declaration[0].length);
    const definition = source.slice(declaration.index, nextRoute === -1 ? undefined : nextRoute);
    const secured = mount.secured || /requerirDocente\s*,|requerirPermiso\s*\(/.test(definition);
    const permissions = [...definition.matchAll(/requerirPermiso\(([^)]*)\)/g)].flatMap((permissionMatch) => [...permissionMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map((itemMatch) => itemMatch[1]));
    const validators = [...definition.matchAll(/validarCuerpo\((\w+)|validarQueryRobusto\((\w+)/g)].map((itemMatch) => itemMatch[1] ?? itemMatch[2]);
    const uploadFields = [...definition.matchAll(/[A-Za-z_$][\w$]*\.(single|array)\(['"]([^'"]+)['"](?:,\s*(\d+))?/g)];
    const queryParameters = validators.flatMap((validator) => queryParametersByValidator[validator] ?? []);
    if (fullPath === '/periodos' && method === 'get') {
      queryParameters.push({
        name: 'activo', in: 'query', required: false,
        description: 'Filtra materias activas, archivadas o el catálogo completo.',
        schema: { type: 'string', enum: ['1', '0', 'todos'], default: '1' }
      });
    }
    const pathParameters = [...fullPath.matchAll(/\{([^}]+)\}/g)].map((match) => ({
      name: match[1], in: 'path', required: true,
      schema: { type: 'string', ...(match[1] === 'reactivoId' && fullPath.startsWith('/banco-preguntas/reactivos/') ? { format: 'uuid' } : {}) }
    }));
    const uploadProperties = Object.fromEntries(uploadFields.map((match) => [match[2], match[1] === 'array'
      ? { type: 'array', items: { type: 'string', format: 'binary' }, maxItems: Number(match[3] || 1) }
      : { type: 'string', format: 'binary' }]));
    const summary = `${method.toUpperCase()} ${fullPath}`;
    const rutaDeclarada = item[method] ?? {};
    for (const parameter of pathParameters) {
      const existing = rutaDeclarada.parameters?.find((itemParameter) => itemParameter.name === parameter.name && itemParameter.in === 'path');
      if (existing && parameter.schema.format) existing.schema = { ...existing.schema, ...parameter.schema };
    }
    rutaDeclarada['x-evaluapro-router'] = mount.file;
    if (permissions.length) rutaDeclarada['x-evaluapro-permissions'] = [...new Set(permissions)];
    else delete rutaDeclarada['x-evaluapro-permissions'];
    if (validators.length) rutaDeclarada['x-evaluapro-validators'] = [...new Set(validators)];
    else delete rutaDeclarada['x-evaluapro-validators'];
    if (uploadFields.length) rutaDeclarada['x-evaluapro-upload-fields'] = uploadFields.map((match) => match[2]);
    else delete rutaDeclarada['x-evaluapro-upload-fields'];
    const necesitaBearer = mount.secured || /requerirDocente\s*,|requerirPermiso\s*\(/.test(definition);
    if (necesitaBearer) rutaDeclarada.security = [{ bearerAuth: [] }];
    else delete rutaDeclarada.security;
    const respuestaOmrJob = fullPath === '/omr/jobs/{jobId}'
      || fullPath === '/omr/jobs/{jobId}/exceptions/{sheetSerial}/resolve'
      || fullPath === '/omr/ingestas/{jobId}'
      || fullPath === '/omr/ingestas/{jobId}/paginas/{pageIndex}/resolver';
    if (respuestaOmrJob && ['get', 'post'].includes(method)) {
      rutaDeclarada.responses = { ...(rutaDeclarada.responses ?? {}), '200': responseOmrJob };
    }
    if (fullPath === '/omr/ingestas/{jobId}/paginas/{pageIndex}/preview' && method === 'get') {
      rutaDeclarada.responses = { ...(rutaDeclarada.responses ?? {}), '200': responseOmrPagePreview };
    }
    if (fullPath === '/omr/ingestas/{jobId}/paginas/{pageIndex}/reference-preview' && method === 'get') {
      rutaDeclarada.responses = { ...(rutaDeclarada.responses ?? {}), '200': responseOmrReferencePreview };
      rutaDeclarada.parameters = mergeParameters(rutaDeclarada.parameters ?? [], omrReferencePreviewParameters);
    }
    if (fullPath === '/periodos/{periodoId}/portada') {
      if (method === 'get') rutaDeclarada.responses = { ...(rutaDeclarada.responses ?? {}), '200': responsePeriodoPortada };
      if (method === 'put') {
        rutaDeclarada.requestBody = {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object', required: ['archivo'], additionalProperties: false,
                properties: { archivo: { type: 'string', format: 'binary', description: 'JPG/JPEG, PNG o WebP; máximo 20 MiB y 20 MP.' } }
              }
            }
          }
        };
      }
    }
    if (fullPath === '/evaluaciones/v2/classroom/alumnos/{alumnoId}/cortes/{corte}/historial' && method === 'get') {
      rutaDeclarada.parameters = mergeParameters(rutaDeclarada.parameters ?? [], [
        { name: 'corte', in: 'path', required: true, schema: { type: 'integer', enum: [1, 2, 3] } },
        ...classroomHistoryQueryParameters
      ]);
    }
    if (fullPath === '/evaluaciones/v2/classroom/historial-cortes/{snapshotId}/captura' && method === 'get') {
      rutaDeclarada.responses = { ...(rutaDeclarada.responses ?? {}), '200': responseHistorialClassroomCapture };
    }
    if (fullPath === '/omr/jobs' && method === 'post') {
      rutaDeclarada.responses = { ...(rutaDeclarada.responses ?? {}), '200': responseOmrJob, '201': responseOmrJob };
    }
    if (fullPath === '/omr/ingestas' && method === 'post') {
      rutaDeclarada.requestBody = {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              required: ['generatedAssessmentId', 'clientRequestId', 'archivos'],
              properties: {
                generatedAssessmentId: { type: 'string', minLength: 1, maxLength: 200 },
                clientRequestId: { type: 'string', format: 'uuid' },
                archivos: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'string', format: 'binary' } },
                referencia: { type: 'string', format: 'binary', description: 'PDF original del lote, opcional si el artefacto ya fue expurgado; EvaluaPro exige coincidencia exacta de todas las páginas QR firmadas.' }
              }
            }
          }
        }
      };
    }
    if (fullPath === '/omr/ingestas/prevalidar-referencia' && method === 'post') {
      rutaDeclarada.requestBody = requestOmrReferencePrevalidation;
      rutaDeclarada.responses = { ...(rutaDeclarada.responses ?? {}), '200': responseOmrReferencePrevalidation };
    }
    if (fullPath === '/omr/ingestas/{jobId}/dataset-export' && method === 'post') {
      rutaDeclarada.requestBody = {
        required: true,
        content: { 'application/json': { schema: {
          type: 'object', additionalProperties: false,
          required: ['pageIndexes', 'confirmarDatosIdentificables'],
          properties: {
            pageIndexes: { type: 'array', minItems: 1, maxItems: 600, uniqueItems: true, items: { type: 'integer', minimum: 1, maximum: 600 } },
            confirmarDatosIdentificables: { type: 'boolean', const: true }
          }
        } } }
      };
      rutaDeclarada.responses = { ...(rutaDeclarada.responses ?? {}), '200': { description: 'ZIP descargable de QA con fuentes PDF y etiquetas manualmente confirmadas.', content: { 'application/zip': { schema: { type: 'string', format: 'binary' } } }, headers: { 'X-Content-SHA256': { schema: { type: 'string', pattern: '^[a-f0-9]{64}$' } }, 'X-OMR-Source-Count': { schema: { type: 'integer' } }, 'X-OMR-Label-Count': { schema: { type: 'integer' } } } } };
    }
    if (fullPath === '/sincronizaciones/codigo-acceso' && method === 'post') {
      rutaDeclarada.requestBody = {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['periodoId'],
              additionalProperties: false,
              properties: {
                periodoId: {
                  type: 'string',
                  anyOf: [
                    { pattern: '^[0-9a-fA-F]{24}$' },
                    { format: 'uuid' }
                  ]
                },
                clientRequestId: { type: 'string', format: 'uuid' }
              }
            }
          }
        }
      };
      rutaDeclarada.responses = {
        '201': responseJson,
        '400': responseError,
        '401': responseError,
        '403': responseError,
        '404': responseError,
        '409': responseError,
        default: responseError
      };
    }
    if (fullPath === '/examenes/generados' && method === 'post') {
      rutaDeclarada.requestBody = {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['plantillaId'],
              additionalProperties: false,
              properties: {
                plantillaId: { type: 'string', minLength: 1 },
                clientRequestId: { type: 'string', format: 'uuid', description: 'Clave estable opcional; si se envía, también se usa como ID del examen para recuperar reintentos.' }
              }
            }
          }
        }
      };
      rutaDeclarada.responses = {
        '201': responseJson,
        '400': responseError,
        '401': responseError,
        '403': responseError,
        '409': responseError,
        default: responseError
      };
    }
    if (fullPath === '/examenes/generados/lote' && method === 'post') {
      rutaDeclarada.requestBody = {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['plantillaId'],
              properties: {
                plantillaId: { type: 'string', minLength: 1 },
                confirmarMasivo: { type: 'boolean' },
                loteId: { type: 'string', minLength: 4, maxLength: 16, pattern: '^[A-Za-z0-9_-]+$' },
                grupo: { type: 'string', minLength: 1, maxLength: 64 },
                tipoExamen: { type: 'string', const: 'extraordinario' },
                alumnoIds: { type: 'array', minItems: 1, maxItems: 500, uniqueItems: true, items: { type: 'string' } }
              },
              additionalProperties: false
            }
          }
        }
      };
    }
    if (fullPath === '/examenes/generados/lote/{loteId}/zip' && method === 'get') {
      rutaDeclarada.responses = {
        '200': { description: 'Archivo ZIP con los exámenes PDF individuales del lote.', content: { 'application/zip': { schema: { type: 'string', format: 'binary' } } } },
        '401': responseError,
        '403': responseError,
        '404': responseError,
        '409': responseError,
        '410': responseError,
        default: responseError
      };
    }
    if (fullPath === '/examenes/generados/lote/{loteId}/progreso' && method === 'get') {
      rutaDeclarada.responses = {
        ...(rutaDeclarada.responses ?? {}),
        '200': {
          description: 'Progreso de generación del lote y total de exámenes esperados para la cohorte seleccionada.',
          content: { 'application/json': { schema: { type: 'object', required: ['loteId', 'totalEsperado', 'generados', 'fallidos', 'porcentaje', 'completado', 'estado'], properties: {
            loteId: { type: 'string' }, totalEsperado: { type: 'integer', minimum: 0 }, generados: { type: 'integer', minimum: 0 }, fallidos: { type: 'integer', minimum: 0 },
            porcentaje: { type: 'integer', minimum: 0, maximum: 100 }, completado: { type: 'boolean' }, estado: { type: 'string' }, archivadoEn: { type: 'string', format: 'date-time' }
          }, additionalProperties: false } } }
        }
      };
    }
    if (fullPath === '/examenes/generados' && method === 'post') {
      rutaDeclarada.requestBody = {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['plantillaId'],
              additionalProperties: false,
              properties: {
                plantillaId: { type: 'string', minLength: 1 },
                clientRequestId: { type: 'string', format: 'uuid', description: 'Clave estable opcional; también se usa como ID del examen para recuperar reintentos.' }
              }
            }
          }
        }
      };
      rutaDeclarada.responses = {
        '201': responseJson,
        '400': responseError,
        '401': responseError,
        '403': responseError,
        '409': responseError,
        default: responseError
      };
    }
    if (fullPath === '/examenes/generados' && method === 'get') {
      rutaDeclarada.responses = {
        ...(rutaDeclarada.responses ?? {}),
        '200': {
          description: 'Página de exámenes generados del docente con cursor estable.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['examenes', 'nextCursor'],
                properties: {
                  examenes: { type: 'array', items: { type: 'object', additionalProperties: true } },
                  nextCursor: { type: ['string', 'null'] }
                },
                additionalProperties: false
              }
            }
          }
        }
      };
    }
    if (fullPath === '/examenes/generados/lotes' && method === 'get') {
      rutaDeclarada.responses = {
        ...(rutaDeclarada.responses ?? {}),
        '200': {
          description: 'Página de paquetes de examen consolidados del docente.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['lotes', 'nextCursor'],
                properties: {
                  lotes: {
                    type: 'array',
                    items: {
                      type: 'object',
                      required: ['loteId', 'plantillaId', 'sha256', 'totalPaginas', 'totalExamenes', 'pdfUrl', 'progresoUrl'],
                      properties: {
                        loteId: { type: 'string' }, plantillaId: { type: 'string' }, sha256: { type: 'string', pattern: '^[a-f0-9]{64}$' },
                        totalPaginas: { type: 'integer' }, totalExamenes: { type: 'integer' }, pdfUrl: { type: 'string' }, progresoUrl: { type: 'string' },
                        createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' }
                      },
                      additionalProperties: false
                    }
                  },
                  nextCursor: { type: ['string', 'null'] }
                },
                additionalProperties: false
              }
            }
          }
        }
      };
    }
    if (fullPath === '/evaluaciones/evidencias' && method === 'get') {
      rutaDeclarada.responses = {
        ...(rutaDeclarada.responses ?? {}),
        '200': {
          description: 'Página de evidencias de evaluación del docente autenticado.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['evidencias', 'nextCursor'],
                properties: {
                  evidencias: { type: 'array', items: { type: 'object', additionalProperties: true } },
                  nextCursor: { type: ['string', 'null'] }
                },
                additionalProperties: false
              }
            }
          }
        }
      };
    }
    if ((fullPath === '/evaluaciones/politicas/{codigo}/archivar'
      || (fullPath === '/evaluaciones/politicas/{codigo}' && method === 'delete'))
      && ['post', 'delete'].includes(method)) {
      rutaDeclarada.requestBody = {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['motivo', 'clientRequestId', 'confirmarEliminacion'],
              properties: {
                motivo: { type: 'string', minLength: 3, maxLength: 400 },
                clientRequestId: { type: 'string', format: 'uuid' },
                confirmarEliminacion: { type: 'boolean', const: true }
              },
              additionalProperties: false
            }
          }
        }
      };
      rutaDeclarada.responses = {
        '200': responseJson,
        '400': responseError,
        '401': responseError,
        '403': responseError,
        '404': responseError,
        '409': responseError,
        default: responseError
      };
    }
    if (fullPath === '/evaluaciones/politicas/{codigo}/auditoria' && method === 'get') {
      rutaDeclarada.responses = {
        ...(rutaDeclarada.responses ?? {}),
        '200': {
          description: 'Eventos append-only de las políticas del docente, paginados por versión descendente.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['eventos', 'nextCursor'],
                properties: {
                  eventos: {
                    type: 'array',
                    items: {
                      type: 'object',
                      required: ['id', 'docenteId', 'codigo', 'version', 'accion', 'clientRequestId', 'requestHash', 'antes', 'despues', 'createdAt'],
                      properties: {
                        id: { type: 'string' }, docenteId: { type: 'string' }, codigo: { type: 'string' }, version: { type: 'integer', minimum: 1 },
                        accion: { type: 'string', enum: ['crear', 'versionar', 'archivar'] }, motivo: { type: ['string', 'null'] },
                        clientRequestId: { type: 'string' }, requestHash: { type: 'string', pattern: '^[a-f0-9]{64}$' },
                        antes: { type: ['object', 'null'], additionalProperties: true }, despues: { type: 'object', additionalProperties: true },
                        createdAt: { type: 'string', format: 'date-time' }
                      },
                      additionalProperties: false
                    }
                  },
                  nextCursor: { type: ['string', 'null'] }
                },
                additionalProperties: false
              }
            }
          }
        }
      };
    }
    if (queryParameters.length) {
      const existingParameters = rutaDeclarada.parameters ?? pathParameters;
      const existingKeys = new Set(existingParameters.map(({ name, in: location }) => `${location}:${name}`));
      rutaDeclarada.parameters = [...existingParameters, ...queryParameters.filter(({ name, in: location }) => !existingKeys.has(`${location}:${name}`))];
    }
    if (item[method]) {
      item[method] = rutaDeclarada;
      routeCount += 1;
      continue;
    }
    const operation = {
      tags: [tagFor(mount.prefix)],
      operationId: safeId(method, fullPath),
      summary,
      description: 'Operación registrada en el router backend. El schema de entrada estricto, si aplica, se identifica en x-evaluapro-validators; las reglas de negocio y estados los define el controlador/servicio canónico.',
      ...(secured ? { security: [{ bearerAuth: [] }] } : {}),
      ...(pathParameters.length || queryParameters.length ? { parameters: [...pathParameters, ...queryParameters] } : {}),
      ...(['post', 'put', 'patch', 'delete'].includes(method) ? {
        requestBody: {
          required: false,
          content: {
            'application/json': { schema: { type: 'object', additionalProperties: true } },
            ...(uploadFields.length ? { 'multipart/form-data': { schema: { type: 'object', properties: uploadProperties } } } : {})
          }
        }
      } : {}),
      responses: {
        '200': responseJson,
        ...(secured ? { '401': responseError, '403': responseError } : {}),
        default: responseError
      },
      'x-evaluapro-router': mount.file,
      ...(permissions.length ? { 'x-evaluapro-permissions': [...new Set(permissions)] } : {}),
      ...(validators.length ? { 'x-evaluapro-validators': [...new Set(validators)] } : {}),
      ...(uploadFields.length ? { 'x-evaluapro-upload-fields': uploadFields.map((match) => match[2]) } : {})
    };
    if (fullPath === '/omr/ingestas' && method === 'post') {
      operation.requestBody = {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              required: ['generatedAssessmentId', 'clientRequestId', 'archivos'],
              properties: {
                generatedAssessmentId: { type: 'string', minLength: 1, maxLength: 200 },
                clientRequestId: { type: 'string', format: 'uuid' },
                archivos: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'string', format: 'binary' } },
                referencia: { type: 'string', format: 'binary', description: 'PDF original del lote, opcional si el artefacto ya fue expurgado; EvaluaPro exige coincidencia exacta de todas las páginas QR firmadas.' }
              }
            }
          }
        }
      };
    }
    if (fullPath === '/omr/ingestas/prevalidar-referencia' && method === 'post') {
      operation.requestBody = requestOmrReferencePrevalidation;
      operation.responses['200'] = responseOmrReferencePrevalidation;
    }
    if (fullPath === '/omr/ingestas/{jobId}/dataset-export' && method === 'post') {
      operation.requestBody = {
        required: true,
        content: { 'application/json': { schema: {
          type: 'object', additionalProperties: false,
          required: ['pageIndexes', 'confirmarDatosIdentificables'],
          properties: {
            pageIndexes: { type: 'array', minItems: 1, maxItems: 600, uniqueItems: true, items: { type: 'integer', minimum: 1, maximum: 600 } },
            confirmarDatosIdentificables: { type: 'boolean', const: true }
          }
        } } }
      };
      operation.responses['200'] = {
        description: 'ZIP descargable de QA con fuentes PDF y etiquetas manualmente confirmadas.',
        content: { 'application/zip': { schema: { type: 'string', format: 'binary' } } },
        headers: {
          'X-Content-SHA256': { schema: { type: 'string', pattern: '^[a-f0-9]{64}$' } },
          'X-OMR-Source-Count': { schema: { type: 'integer' } },
          'X-OMR-Label-Count': { schema: { type: 'integer' } }
        }
      };
    }
    if (fullPath === '/omr/ingestas/{jobId}/paginas/{pageIndex}/preview' && method === 'get') {
      operation.responses['200'] = responseOmrPagePreview;
    }
    if (fullPath === '/omr/ingestas/{jobId}/paginas/{pageIndex}/reference-preview' && method === 'get') {
      operation.responses['200'] = responseOmrReferencePreview;
      operation.parameters = mergeParameters(operation.parameters ?? [], omrReferencePreviewParameters);
    }
    if (fullPath === '/periodos/{periodoId}/portada') {
      if (method === 'get') operation.responses['200'] = responsePeriodoPortada;
      if (method === 'put') {
        operation.requestBody = {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object', required: ['archivo'], additionalProperties: false,
                properties: { archivo: { type: 'string', format: 'binary', description: 'JPG/JPEG, PNG o WebP; máximo 20 MiB y 20 MP.' } }
              }
            }
          }
        };
      }
    }
    if (fullPath === '/examenes/generados/lote/{loteId}/zip' && method === 'get') {
      operation.responses = {
        ...operation.responses,
        '200': { description: 'Archivo ZIP con los exámenes PDF individuales del lote.', content: { 'application/zip': { schema: { type: 'string', format: 'binary' } } } },
        '404': responseError,
        '409': responseError,
        '410': responseError
      };
    }
    item[method] = operation;
    routeCount += 1;
  }
}

if (missingSources.length) throw new Error(`No se encontraron routers montados: ${[...new Set(missingSources)].join(', ')}`);
aplicarContratosClassroomGrades(spec);
const e2eIdentity = spec.paths['/salud/e2e-identity']?.get;
if (!e2eIdentity) throw new Error('Falta la ruta de identidad E2E de salud en el contrato generado.');
e2eIdentity.summary = 'Identidad del runtime E2E aislado';
e2eIdentity.description = 'Endpoint interno del runner. Solo responde en NODE_ENV=test con EVALUAPRO_E2E_BUILD=1; en otros entornos devuelve 404. El runId permite confirmar que Playwright apunta a la API iniciada por su misma corrida.';
e2eIdentity.responses = {
  '200': {
    description: 'Identidad no secreta de la API E2E aislada.',
    headers: { 'Cache-Control': { schema: { type: 'string', const: 'no-store' } } },
    content: { 'application/json': { schema: {
      type: 'object', additionalProperties: false, required: ['e2e', 'runId'],
      properties: {
        e2e: { type: 'boolean', const: true },
        runId: { type: 'string', pattern: '^[a-zA-Z0-9_-]{8,100}$' }
      }
    } } }
  },
  '404': responseError
};
const document = `${JSON.stringify(spec, null, 2)}\n`;
const methodLabels = { get: 'GET', post: 'POST', put: 'PUT', patch: 'PATCH', delete: 'DELETE', head: 'HEAD', options: 'OPTIONS' };
const catalogRows = [];
for (const [route, pathItem] of Object.entries(spec.paths)) {
  const operations = Object.entries(pathItem).filter(([method]) => methodLabels[method]);
  if (!operations.length) continue;
  const operation = operations[0][1];
  const permissions = [...new Set(operations.flatMap(([, value]) => value['x-evaluapro-permissions'] ?? []))];
  const validators = [...new Set(operations.flatMap(([, value]) => value['x-evaluapro-validators'] ?? []))];
  catalogRows.push({
    tag: operation.tags?.[0] ?? 'API',
    route,
    methods: operations.map(([method]) => methodLabels[method]).join(', '),
    auth: operations.some(([, value]) => value.security?.some((security) => security.bearerAuth)) ? 'Bearer' : 'Público',
    permissions: permissions.join(', ') || '—',
    validators: validators.join(', ') || '—'
  });
}
catalogRows.sort((a, b) => a.tag.localeCompare(b.tag, 'es') || a.route.localeCompare(b.route, 'es'));
const catalog = [
  '# Catálogo de rutas y operaciones API',
  '',
  `Generado desde los routers backend. ${catalogRows.length} rutas documentadas; las operaciones CRUD y de dominio se muestran tal como existen. Este catálogo no inventa endpoints para modelos sin una ruta montada.`,
  '',
  'Los permisos y validadores se leen de los middlewares y llamadas `validarCuerpo` de cada router. Los schemas detallados de flujos críticos están en [`openapi.json`](./openapi.json); un validador `esquema...` apunta a la definición Zod del backend cuando el contrato amplio todavía no exporta campos en JSON Schema.',
  '',
  '### Scopes que pueden concederse a clientes API locales',
  '',
  'La concesión requiere consentimiento del docente y cada ruta conserva su permiso RBAC y su scope específico. `classroom:pull` no permite iniciar ni administrar OAuth.',
  '',
  '| Scope delegable |',
  '| --- |',
  ...delegatedScopes.map((scope) => `| \`${scope}\` |`),
  '',
  '| Módulo | Ruta | Métodos | Sesión | Permisos | Validador de cuerpo |',
  '| --- | --- | --- | --- | --- | --- |',
  ...catalogRows.map((row) => `| ${row.tag} | \`${row.route}\` | ${row.methods} | ${row.auth} | ${row.permissions} | ${row.validators} |`),
  ''
].join('\n');
if (process.argv.includes('--write')) {
  await writeFile(openapiPath, document, 'utf8');
  await writeFile(catalogPath, catalog, 'utf8');
  console.log(`OpenAPI actualizado: ${routeCount} declaraciones inspeccionadas.`);
} else {
  const current = await readFile(openapiPath, 'utf8');
  const currentCatalog = await readFile(catalogPath, 'utf8').catch(() => '');
  if (current !== document || currentCatalog !== catalog) {
    console.error('openapi.json o CRUD_CATALOG.md están desactualizados respecto a routers y permisos. Ejecuta npm run api:openapi:write y revisa el diff.');
    process.exitCode = 1;
  } else {
    console.log(`OpenAPI sincronizado: ${Object.keys(spec.paths).length} rutas; ${routeCount} declaraciones inspeccionadas.`);
  }
}
