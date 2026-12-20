/**
 * etapaScoring
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import type { ContextoPipelineOmr } from '../types.js';
import {
  analizarOmr as analizarOmrCv,
  aplicarAbstencionPorOrientacionOmr,
  type ResultadoOmr,
  type RespuestaDetectadaOmr
} from '../../servicioOmrCv.js';
import { debeIntentarMotorCv, describirErrorCv, preprocesarImagenOmrCv } from '../../infra/omrCvEngine.js';
import {
  evidenciaOmrNoDiscriminante,
  opcionParcialDominanteRecuperable,
  parcialDetectadaConFormaCircularFuerte
} from '../../politicaAutoCalificacionOmr.js';
import { resumirRespuestasOmr } from '../decision/estadoRespuesta.js';

function necesitaRescateSinPreproceso(resultado: ResultadoOmr) {
  return (
    resultado.estadoAnalisis !== 'ok' ||
    resultado.respuestasDetectadas.some(
      (respuesta) =>
        respuesta.opcion == null &&
        (respuesta.flags.includes('bajo_contraste') || respuesta.flags.includes('parcial_detectada'))
    )
  );
}

function puedeRescatarDobleMarca(base: RespuestaDetectadaOmr, rescate: RespuestaDetectadaOmr) {
  if (
    rescate.opcion == null ||
    rescate.confianza < 0.75 ||
    rescate.flags.includes('doble_marca') ||
    rescate.flags.includes('tachada_detectada')
  ) {
    return false;
  }
  const orden = [...base.scoresPorOpcion].sort((a, b) => b.score - a.score);
  const dominante = orden[0]?.score ?? 0;
  const segunda = orden[1]?.score ?? 0;
  const relacion = segunda / Math.max(0.0001, dominante);
  const diferencia = dominante - segunda;
  // Se rescata únicamente el patrón observado en una marca válida degradada:
  // segunda señal cercana, pero no casi empatada. Dobles marcas francas y
  // manchas ambiguas conservan la decisión conservadora.
  const rescateConSegundaDebil =
    segunda < 0.3 && dominante >= 0.7 && rescate.confianza >= 0.85;
  return (
    (relacion >= 0.58 && diferencia >= 0.22 && diferencia <= 0.42) ||
    rescateConSegundaDebil
  );
}

function fusionarRespuestasSinPreproceso(
  base: ResultadoOmr,
  rescate: ResultadoOmr,
  permitirRescateDeDobleMarca = false
): ResultadoOmr {
  const rescatePorPregunta = new Map(rescate.respuestasDetectadas.map((respuesta) => [respuesta.numeroPregunta, respuesta]));
  const puntuarEvidencia = (respuesta: RespuestaDetectadaOmr) => {
    const mejorScore = Math.max(0, ...respuesta.scoresPorOpcion.map((item) => Number(item.score) || 0));
    const mejorForma = Math.max(0, ...respuesta.scoresPorOpcion.map((item) => Number(item.markConfidence) || 0));
    return mejorScore + mejorForma * 0.08 + (respuesta.opcion ? 0.01 : 0);
  };
  let cambios = 0;
  const respuestasDetectadas = base.respuestasDetectadas.map((respuestaBase): RespuestaDetectadaOmr => {
    const respuestaRescate = rescatePorPregunta.get(respuestaBase.numeroPregunta);
    const dobleMarcaRescatable = Boolean(
      permitirRescateDeDobleMarca &&
      respuestaBase.flags.includes('doble_marca') &&
      respuestaRescate &&
      puedeRescatarDobleMarca(respuestaBase, respuestaRescate)
    );
    const baseInvalida = respuestaBase.flags.includes('doble_marca') || respuestaBase.flags.includes('tachada_detectada');
    const rescateInvalido = Boolean(
      respuestaRescate?.flags.some((flag) =>
        flag === 'doble_marca' ||
        flag === 'tachada_detectada' ||
        flag === 'bajo_contraste' ||
        flag === 'parcial_detectada' ||
        flag === 'fuera_roi'
      )
    );
    const rescateLimpio = Boolean(respuestaRescate?.opcion != null && !rescateInvalido);
    const baseParcial = respuestaBase.flags.includes('parcial_detectada');
    const rescateMejorEnConflicto = Boolean(
      rescateLimpio &&
      respuestaBase.opcion != null &&
      !baseInvalida &&
      respuestaRescate &&
      respuestaRescate.opcion !== respuestaBase.opcion &&
      (baseParcial || puntuarEvidencia(respuestaRescate) > puntuarEvidencia(respuestaBase) + 0.03)
    );
    if (
      (respuestaBase.opcion != null && !rescateMejorEnConflicto) ||
      (baseInvalida && !dobleMarcaRescatable) ||
      respuestaBase.flags.includes('tachada_detectada')
    ) {
      return respuestaBase;
    }

    if (
      !respuestaRescate ||
      respuestaRescate.opcion == null ||
      respuestaRescate.confianza < 0.75 ||
      rescateInvalido
    ) {
      return respuestaBase;
    }

    cambios += 1;
    return respuestaRescate;
  });

  if (cambios === 0) return base;

  const confianzaPromedioPagina =
    respuestasDetectadas.reduce((acumulado, respuesta) => acumulado + Math.max(0, respuesta.confianza), 0) /
    Math.max(1, respuestasDetectadas.length);
  const ratioAmbiguas =
    respuestasDetectadas.filter((respuesta) => respuesta.opcion == null).length / Math.max(1, respuestasDetectadas.length);

  return {
    ...base,
    respuestasDetectadas,
    advertencias: Array.from(
      new Set([...base.advertencias, `Rescate por imagen original aplicado en ${cambios} preguntas`])
    ),
    confianzaPromedioPagina,
    ratioAmbiguas
  };
}

export async function ejecutarEtapaScoring(contexto: ContextoPipelineOmr) {
  const mapaPagina = contexto.mapaPagina as Parameters<typeof analizarOmrCv>[1];
  const templateVersion =
    Number((mapaPagina as { templateVersion?: unknown })?.templateVersion ?? contexto.debugInfo?.templateVersionDetectada ?? 4);
  const engineVersion = 'omr-cv' as const;
  const perfilHorizontalCompacto = mapaPagina.preguntas.some(
    (pregunta) => Number.isFinite(pregunta.perfilOmr?.pasoX) && Number(pregunta.perfilOmr?.pasoX) > 0.4
  );

  let resultado: ResultadoOmr;
  if (debeIntentarMotorCv(templateVersion)) {
    try {
      // El reescalado/realce externo puede engrosar círculos contiguos del
      // perfil horizontal compacto y mover la dominante a la opción vecina.
      // En este perfil la imagen original conserva mejor la separación; el
      // preprocesado queda como rescate si la lectura inicial es insuficiente.
      const imagenCv = perfilHorizontalCompacto
        ? contexto.imagenBase64
        : await preprocesarImagenOmrCv(contexto.imagenBase64);
      resultado = await analizarOmrCv(
        imagenCv,
        mapaPagina,
        contexto.qrEsperado,
        contexto.margenMm,
        contexto.debugInfo,
        { qrTextoPrevalidado: contexto.qrTexto }
      );
      resultado.engineVersion = engineVersion;

      // El preproceso externo mejora fotos degradadas, pero puede borrar una
      // marca tenue en el panel vertical v4. Solo se hace un segundo análisis
      // cuando hay señales de baja calidad y solo se rescatan respuestas
      // limpias; una doble/tachada detectada por el primer pase conserva
      // siempre prioridad conservadora.
      if (necesitaRescateSinPreproceso(resultado)) {
        const imagenRescate = perfilHorizontalCompacto
          ? await preprocesarImagenOmrCv(contexto.imagenBase64)
          : contexto.imagenBase64;
        const resultadoRescate = await analizarOmrCv(
          imagenRescate,
          mapaPagina,
          contexto.qrEsperado,
          contexto.margenMm,
          contexto.debugInfo,
          // En el perfil horizontal compacto el rescate debe evaluarse sobre
          // la imagen preprocesada, sin entregar además la imagen original al
          // motor, porque eso puede reactivar una doble marca entre burbujas.
          { noRetry: true, qrTextoPrevalidado: contexto.qrTexto }
        );
        // En el panel horizontal compacto una segunda burbuja puede perderse
        // parcialmente por perspectiva. Nunca se permite que ese rescate
        // transforme una doble marca confirmada en una respuesta calificable;
        // solo se rescatan respuestas nulas por bajo contraste.
        resultado = fusionarRespuestasSinPreproceso(resultado, resultadoRescate, false);
      }
    } catch (error) {
      resultado = await analizarOmrCv(
        contexto.imagenBase64,
        mapaPagina,
        contexto.qrEsperado,
        contexto.margenMm,
        contexto.debugInfo,
        { qrTextoPrevalidado: contexto.qrTexto }
      );
      resultado.engineVersion = engineVersion;
      resultado.motivosRevision = Array.from(
        new Set([...(resultado.motivosRevision ?? []), `CV_PREPROCESO_REINTENTO:${describirErrorCv(error)}`])
      ).slice(0, 24);
    }
  } else {
    resultado = await analizarOmrCv(
      contexto.imagenBase64,
      mapaPagina,
      contexto.qrEsperado,
      contexto.margenMm,
      contexto.debugInfo,
      { qrTextoPrevalidado: contexto.qrTexto }
    );
    resultado.engineVersion = engineVersion;
  }

  const respuestasDetectadas = resultado.respuestasDetectadas.map((respuesta) => {
    if (evidenciaOmrNoDiscriminante(respuesta)) {
      return {
        ...respuesta,
        opcion: null,
        confianza: Math.min(respuesta.confianza, 0.5),
        estadoRespuesta: 'ambigua' as const
      };
    }
    if (!respuesta.flags.includes('parcial_detectada')) return respuesta;
    const opcionRecuperada = opcionParcialDominanteRecuperable(respuesta);
    if (opcionRecuperada) {
      const seleccionada = respuesta.scoresPorOpcion.find((score) => score.opcion === opcionRecuperada);
      return {
        ...respuesta,
        // La señal de doble marca se descarta solo cuando la evidencia por
        // opción confirma una única marca clara; las dobles claras siguen
        // sin candidato recuperable y se califican como incorrectas.
        flags: respuesta.flags.filter((flag) =>
          flag !== 'doble_marca' && !(seleccionada?.estadoMarca === 'marcada' && flag === 'parcial_detectada')
        ),
        opcion: opcionRecuperada,
        confianza: seleccionada?.markConfidence ?? respuesta.confianza,
        estadoRespuesta: 'respondida' as const
      };
    }
    if (respuesta.opcion === null || parcialDetectadaConFormaCircularFuerte(respuesta)) return respuesta;
    return {
      ...respuesta,
      opcion: null,
      confianza: Math.min(respuesta.confianza, 0.5),
      estadoRespuesta: 'ambigua' as const
    };
  });
  const confianzaPromedioPagina = respuestasDetectadas.length > 0
    ? respuestasDetectadas.reduce((total, respuesta) => total + Math.max(0, respuesta.confianza), 0) / respuestasDetectadas.length
    : resultado.confianzaPromedioPagina;
  const ratioAmbiguas = respuestasDetectadas.length > 0
    ? respuestasDetectadas.filter((respuesta) => respuesta.opcion == null && respuesta.flags.length > 0).length / respuestasDetectadas.length
    : resultado.ratioAmbiguas;
  resultado = {
    ...resultado,
    respuestasDetectadas,
    confianzaPromedioPagina,
    ratioAmbiguas,
    resumenRespuestas: resumirRespuestasOmr(
      respuestasDetectadas,
      resultado.calidadPagina,
      resultado.geomQuality
    )
  };
  // Los rescates de marcas pueden recuperar una opción después del análisis
  // geométrico. Vuelve a aplicar la barrera de orientación al final del scoring
  // para que esas candidatas no sean calificables sin QR/fiducial direccional.
  contexto.resultado = aplicarAbstencionPorOrientacionOmr(resultado as ResultadoOmr);
  return contexto;
}
