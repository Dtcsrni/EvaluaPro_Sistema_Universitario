/**
 * seccionCalificar.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { SeccionCalificar } from '../src/apps/app_docente/SeccionCalificar';
import { ErrorRemoto } from '../src/servicios_api/clienteApi';
import { emitToast } from '../src/ui/toast/toastBus';
import type { ResultadoOmr } from '../src/apps/app_docente/tipos';

async function previsualizarYGuardar(boton: HTMLElement) {
  fireEvent.click(boton);
  await waitFor(() => expect(boton).toHaveTextContent('Guardar calificación'));
  fireEvent.click(boton);
}

vi.mock('../src/ui/toast/toastBus', () => ({
  emitToast: vi.fn()
}));

describe('SeccionCalificar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const omrResultadoMock: ResultadoOmr = {
    estadoAnalisis: 'ok',
    calidadPagina: 0.95,
    confianzaPromedioPagina: 0.92,
    ratioAmbiguas: 0.0,
    templateVersionDetectada: 4,
    motivosRevision: [],
    qrTexto: 'EX-GEN-001'
  };

  it('bloquea calificación y avisa cuando falta examen o alumno', () => {
    render(
      <SeccionCalificar
        examenId={null}
        alumnoId={null}
        resultadoOmr={null}
        revisionOmrConfirmada={false}
        respuestasDetectadas={[]}
        claveCorrectaPorNumero={{}}
        ordenPreguntasClave={[]}
        onCalificar={vi.fn()}
        puedeCalificar={true}
        avisarSinPermiso={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { name: /Calificar examen/i })).toBeInTheDocument();
    expect(screen.getByText(/selecciona primero examen y alumno/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i })).toBeDisabled();
    expect(screen.queryByText('Tu perfil no tiene permiso para guardar esta calificación.')).not.toBeInTheDocument();
  });

  it('muestra en orden los números incorrectos, sin marca o ambiguos del OMR', () => {
    render(
      <SeccionCalificar
        examenId="ex-omr-incorrectas"
        alumnoId="alu-omr-incorrectas"
        resultadoOmr={omrResultadoMock}
        revisionOmrConfirmada
        respuestasDetectadas={[
          { numeroPregunta: 1, opcion: 'A', confianza: 0.99 },
          { numeroPregunta: 2, opcion: 'D', confianza: 0.96 },
          { numeroPregunta: 3, opcion: null, confianza: 0.21, estadoRespuesta: 'ambigua' },
          { numeroPregunta: 4, opcion: null, confianza: 0.02, estadoRespuesta: 'sin_marca' },
          { numeroPregunta: 5, opcion: 'C', confianza: 0.98 }
        ]}
        claveCorrectaPorNumero={{ 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'C' }}
        ordenPreguntasClave={[5, 4, 3, 2, 1]}
        onCalificar={vi.fn()}
        puedeCalificar
        avisarSinPermiso={vi.fn()}
      />
    );

    expect(screen.getByText('Incorrectas: 2, 3, 4')).toBeInTheDocument();
  });

  it('muestra que no hay reactivos incorrectos cuando todas las respuestas coinciden con la clave', () => {
    render(
      <SeccionCalificar
        examenId="ex-omr-todo-correcto"
        alumnoId="alu-omr-todo-correcto"
        resultadoOmr={omrResultadoMock}
        revisionOmrConfirmada
        respuestasDetectadas={[{ numeroPregunta: 1, opcion: 'A', confianza: 0.99 }]}
        claveCorrectaPorNumero={{ 1: 'A' }}
        ordenPreguntasClave={[1]}
        onCalificar={vi.fn()}
        puedeCalificar
        avisarSinPermiso={vi.fn()}
      />
    );

    expect(screen.getByText('Incorrectas: ninguna')).toBeInTheDocument();
  });

  it('oculta la lista OMR si faltan respuestas detectadas para reactivos oficiales', () => {
    render(
      <SeccionCalificar
        examenId="ex-omr-detalle-parcial"
        alumnoId="alu-omr-detalle-parcial"
        resultadoOmr={omrResultadoMock}
        revisionOmrConfirmada
        respuestasDetectadas={[{ numeroPregunta: 1, opcion: 'A', confianza: 0.99 }]}
        claveCorrectaPorNumero={{ 1: 'A', 2: 'B' }}
        ordenPreguntasClave={[1, 2]}
        onCalificar={vi.fn()}
        puedeCalificar
        avisarSinPermiso={vi.fn()}
      />
    );

    expect(screen.queryByText(/^Incorrectas:/)).not.toBeInTheDocument();
  });

  it('no infiere números incorrectos a partir de una captura manual de aciertos', () => {
    render(
      <SeccionCalificar
        examenId="ex-manual-solo-total"
        alumnoId="alu-manual-solo-total"
        resultadoOmr={null}
        revisionOmrConfirmada
        respuestasDetectadas={[{ numeroPregunta: 1, opcion: null, confianza: 0 }, { numeroPregunta: 2, opcion: null, confianza: 0 }]}
        claveCorrectaPorNumero={{ 1: 'A', 2: 'B' }}
        ordenPreguntasClave={[1, 2]}
        capturaManualAciertos
        onCalificar={vi.fn()}
        puedeCalificar
        avisarSinPermiso={vi.fn()}
      />
    );

    expect(screen.queryByText(/^Incorrectas:/)).not.toBeInTheDocument();
  });

  it('muestra los incorrectos persistidos solo si se cargó el detalle completo por reactivo', () => {
    const props = {
      examenId: 'ex-persistido-omr',
      alumnoId: 'alu-persistido-omr',
      resultadoOmr: null,
      revisionOmrConfirmada: true,
      respuestasDetectadas: [
        { numeroPregunta: 1, opcion: 'A', confianza: 0.99 },
        { numeroPregunta: 2, opcion: null, confianza: 0 }
      ],
      claveCorrectaPorNumero: { 1: 'A', 2: 'B' },
      ordenPreguntasClave: [1, 2],
      soloLectura: true,
      resumenPersistido: {
        aciertos: 1,
        totalReactivos: 2,
        calificacionFinalSobre5: 2.5,
        detalleRespuestasDisponibles: false
      },
      onCalificar: vi.fn(),
      puedeCalificar: true,
      avisarSinPermiso: vi.fn()
    };
    const view = render(<SeccionCalificar {...props} />);

    expect(screen.queryByText('Incorrectas: 2')).not.toBeInTheDocument();
    view.rerender(
      <SeccionCalificar
        {...props}
        resumenPersistido={{ ...props.resumenPersistido, detalleRespuestasDisponibles: true }}
      />
    );
    expect(screen.getByText('Incorrectas: 2')).toBeInTheDocument();
  });

  it('permite guardar OMR legible sin confirmación manual cuando las marcas ambiguas cuentan como incorrectas', () => {
    render(
      <SeccionCalificar
        examenId="ex-omr-auto"
        alumnoId="alu-omr-auto"
        resultadoOmr={{
          ...omrResultadoMock,
          resumenRespuestas: {
            totalReactivos: 1, reactivosRespondidos: 0, reactivosSinMarca: 0,
            reactivosAmbiguos: 1, reactivosInvalidos: 0, examenVacio: false,
            examenVacioProbable: false, estadoExamen: 'con_respuestas'
          }
        }}
        revisionOmrConfirmada={false}
        respuestasDetectadas={[{ numeroPregunta: 1, opcion: null, confianza: 0.2, estadoRespuesta: 'ambigua' }]}
        claveCorrectaPorNumero={{ 1: 'A' }}
        ordenPreguntasClave={[1]}
        onCalificar={vi.fn()}
        puedeCalificar
        avisarSinPermiso={vi.fn()}
      />
    );

    expect(screen.getByText(/Incorrectas automáticamente: 0 sin marca, 1 ambiguas/)).toBeInTheDocument();
    expect(screen.queryByText('Debes confirmar la revisión OMR para habilitar el cálculo y guardado de la calificación.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Analizar marca y previsualizar|Guardar calificación/i })).toBeEnabled();
  });

  it('no muestra la instrucción OMR cuando la calificación es manual y no hay resultado OMR', () => {
    render(
      <SeccionCalificar
        examenId="ex-manual"
        alumnoId="alu-manual"
        resultadoOmr={null}
        revisionOmrConfirmada={true}
        respuestasDetectadas={[]}
        claveCorrectaPorNumero={{ 1: 'A' }}
        ordenPreguntasClave={[1]}
        onCalificar={vi.fn()}
        puedeCalificar={true}
        avisarSinPermiso={vi.fn()}
      />
    );

    expect(screen.getByText(/La calificación final se recalcula automáticamente/i)).toBeInTheDocument();
    expect(screen.getByText('Revisa las respuestas cargadas y el cálculo antes de guardar.')).toBeInTheDocument();
    expect(screen.getByText('La calificación se calcula según las respuestas cargadas y la clave del examen.')).toBeInTheDocument();
    expect(screen.queryByText('La calificación se calcula automáticamente a partir de resultados OMR confirmados.')).not.toBeInTheDocument();
    expect(screen.queryByText('Si se requiere revisión OMR, confirma las respuestas detectadas antes de guardar.')).not.toBeInTheDocument();
  });

  it('permite capturar aciertos manuales sin respuestas OMR y conserva el payload soportado', async () => {
    const mockCalificar = vi.fn().mockResolvedValue({});
    render(
      <SeccionCalificar
        examenId="ex-captura-manual"
        alumnoId="alu-captura-manual"
        resultadoOmr={null}
        revisionOmrConfirmada={true}
        respuestasDetectadas={[1, 2, 3, 4, 5].map((numeroPregunta) => ({ numeroPregunta, opcion: null, confianza: 0 }))}
        claveCorrectaPorNumero={{ 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'E' }}
        ordenPreguntasClave={[1, 2, 3, 4, 5]}
        capturaManualAciertos={true}
        onCalificar={mockCalificar}
        puedeCalificar={true}
        avisarSinPermiso={vi.fn()}
      />
    );

    const campoAciertos = screen.getByRole('spinbutton', { name: /Aciertos obtenidos/i });
    expect(campoAciertos).toHaveAttribute('min', '0');
    expect(campoAciertos).toHaveAttribute('max', '5');
    expect(campoAciertos).toHaveValue(null);
    expect(screen.getByText(/Aciertos: pendiente\/5/i)).toBeInTheDocument();
    expect(screen.getByText(/Calificación final: pendiente/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i })).toBeDisabled();

    fireEvent.change(campoAciertos, { target: { value: '3' } });
    expect(screen.getByText(/Aciertos: 3\/5/i)).toBeInTheDocument();
    expect(screen.getByText(/Calificación final: 3\.00 \/ 5\.00/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i })).toBeEnabled();
    fireEvent.change(campoAciertos, { target: { value: '6' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Captura un número entero entre 0 y 5.');
    expect(screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i })).toBeDisabled();

    fireEvent.change(campoAciertos, { target: { value: '3' } });
    const botonGuardar = screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i });
    await previsualizarYGuardar(botonGuardar);
    await waitFor(() => expect(mockCalificar).toHaveBeenLastCalledWith(expect.objectContaining({
      examenGeneradoId: 'ex-captura-manual',
      alumnoId: 'alu-captura-manual',
      aciertos: 3,
      totalReactivos: 5,
      omitirBonoAcordeon: true
    })));
    const payload = mockCalificar.mock.lastCall?.[0];
    expect(payload).not.toHaveProperty('respuestasDetectadas');
    expect(payload?.omrAnalisis).toBeUndefined();
  });

  it('pide confirmación solo cuando se registran cero aciertos manuales', () => {
    render(
      <SeccionCalificar
        examenId="ex-manual-cero"
        alumnoId="alu-manual-cero"
        resultadoOmr={null}
        revisionOmrConfirmada={true}
        respuestasDetectadas={[{ numeroPregunta: 1, opcion: null, confianza: 0 }]}
        claveCorrectaPorNumero={{ 1: 'A' }}
        ordenPreguntasClave={[1]}
        capturaManualAciertos={true}
        onCalificar={vi.fn()}
        puedeCalificar={true}
        avisarSinPermiso={vi.fn()}
      />
    );

    const campoAciertos = screen.getByRole('spinbutton', { name: /Aciertos obtenidos/i });
    fireEvent.change(campoAciertos, { target: { value: '0' } });
    expect(screen.getByText(/Registraste 0 aciertos\. Se guardará 0\.00 \/ 5\.00/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /Confirmo guardar 0 aciertos/i }));
    expect(screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i })).toBeEnabled();
    fireEvent.change(campoAciertos, { target: { value: '1' } });
    expect(screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i })).toBeEnabled();
    expect(screen.queryByRole('checkbox', { name: /Confirmo guardar 0 aciertos/i })).not.toBeInTheDocument();
  });

  it('limpia los aciertos manuales al cambiar el examen seleccionado', () => {
    const props = {
      examenId: 'ex-cambio-a',
      alumnoId: 'alu-cambio',
      resultadoOmr: null,
      revisionOmrConfirmada: true,
      respuestasDetectadas: [{ numeroPregunta: 1, opcion: null, confianza: 0 }],
      claveCorrectaPorNumero: { 1: 'A' },
      ordenPreguntasClave: [1],
      capturaManualAciertos: true,
      onCalificar: vi.fn(),
      puedeCalificar: true,
      avisarSinPermiso: vi.fn()
    };
    const view = render(<SeccionCalificar {...props} />);
    fireEvent.change(screen.getByRole('spinbutton', { name: /Aciertos obtenidos/i }), { target: { value: '1' } });
    expect(screen.getByText(/Aciertos: 1\/1/i)).toBeInTheDocument();

    view.rerender(<SeccionCalificar {...props} examenId="ex-cambio-b" />);
    expect(screen.getByRole('spinbutton', { name: /Aciertos obtenidos/i })).toHaveValue(null);
    expect(screen.getByText(/Aciertos: pendiente\/1/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i })).toBeDisabled();
  });

  it('exige confirmar el resultado cuando se intenta guardar sin respuestas OMR', async () => {
    const mockCalificar = vi.fn().mockResolvedValue({});
    render(
      <SeccionCalificar
        examenId="ex-manual-vacio"
        alumnoId="alu-manual-vacio"
        resultadoOmr={null}
        revisionOmrConfirmada={true}
        respuestasDetectadas={[{ numeroPregunta: 1, opcion: null, confianza: 0 }, { numeroPregunta: 2, opcion: null, confianza: 0 }]}
        claveCorrectaPorNumero={{ 1: 'A', 2: 'B' }}
        ordenPreguntasClave={[1, 2]}
        onCalificar={mockCalificar}
        puedeCalificar={true}
        avisarSinPermiso={vi.fn()}
      />
    );

    const botonGuardar = screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i });
    expect(screen.getByText(/No hay respuestas cargadas\. Se guardará 0\.00 \/ 5\.00/i)).toBeInTheDocument();
    expect(botonGuardar).toBeDisabled();
    expect(botonGuardar).toHaveAttribute('aria-describedby', 'calificacion-sin-respuestas-ayuda');

    const confirmacion = screen.getByRole('checkbox', { name: /Confirmo guardar la calificación calculada sin respuestas/i });
    fireEvent.click(confirmacion);
    expect(botonGuardar).toBeEnabled();
    const bono = screen.getByRole('checkbox', { name: /Confirmar marca de guía/i });
    expect(bono).toBeDisabled();
    await previsualizarYGuardar(botonGuardar);

    await waitFor(() => expect(mockCalificar).toHaveBeenLastCalledWith(expect.objectContaining({
      examenGeneradoId: 'ex-manual-vacio',
      alumnoId: 'alu-manual-vacio',
      aciertos: 0,
      totalReactivos: 2,
      omitirBonoAcordeon: true
    })));
    const payload = mockCalificar.mock.lastCall?.[0];
    expect(payload).not.toHaveProperty('respuestasDetectadas');
    expect(payload?.omrAnalisis).toBeUndefined();
  });

  it('explica y asocia el permiso faltante al botón de calificación deshabilitado', () => {
    render(
      <SeccionCalificar
        examenId="ex-permiso"
        alumnoId="alu-permiso"
        resultadoOmr={omrResultadoMock}
        revisionOmrConfirmada={true}
        respuestasDetectadas={[{ numeroPregunta: 1, opcion: 'A', confianza: 0.9 }]}
        claveCorrectaPorNumero={{ 1: 'A' }}
        ordenPreguntasClave={[1]}
        onCalificar={vi.fn()}
        puedeCalificar={false}
        avisarSinPermiso={vi.fn()}
      />
    );

    const botonGuardar = screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i });
    const ayuda = screen.getByText('Tu perfil no tiene permiso para guardar esta calificación.');

    expect(botonGuardar).toBeDisabled();
    expect(botonGuardar).toHaveAttribute('aria-describedby', 'calificar-permiso-ayuda');
    expect(ayuda.closest('#calificar-permiso-ayuda')).toContainElement(ayuda);
    expect(ayuda.closest('[role="status"]')).toContainElement(ayuda);
  });

  it('calcula aciertos sobre 5.00 y aplica exactamente +0.25 por guía al seleccionarlo', async () => {
    const previewDetectado = {
      preview: {
        bonoGuiaEstudio: {
          bonoAplicado: '0.25', excluidoPorDocente: false,
          evidencia: {
            estado: 'detectado' as const, bonoSugerido: 0.25, confianza: 94,
            lecturas: [{ texto: '+0.25', confianza: 96, coincide: true }, { texto: '+0,25', confianza: 94, coincide: true }],
            numeroPagina: 1, region: { x: 10, y: 20, width: 100, height: 35 },
            imagenRegionBase64: 'data:image/png;base64,ZmFrZQ==', versionDetector: 'score-zone-ocr-1.0.0',
            motivo: 'Dos lecturas OCR independientes coinciden en +0.25.'
          }
        }
      }
    };
    const mockCalificar = vi.fn().mockResolvedValueOnce(previewDetectado).mockResolvedValueOnce({});

    const respuestas = [
      { numeroPregunta: 1, opcion: 'A', confianza: 0.9 },
      { numeroPregunta: 2, opcion: 'B', confianza: 0.9 },
      { numeroPregunta: 3, opcion: 'C', confianza: 0.9 },
      { numeroPregunta: 4, opcion: 'D', confianza: 0.9 },
      { numeroPregunta: 5, opcion: 'A', confianza: 0.9 } // Incorrecta (clave es E)
    ];

    const clave = {
      1: 'A',
      2: 'B',
      3: 'C',
      4: 'D',
      5: 'E'
    };

    render(
      <SeccionCalificar
        examenId="ex-101"
        alumnoId="alu-202"
        examenEtiqueta="FOL-000101"
        alumnoNombre="María Elena Morales"
        resultadoOmr={omrResultadoMock}
        revisionOmrConfirmada={true}
        respuestasDetectadas={respuestas}
        claveCorrectaPorNumero={clave}
        ordenPreguntasClave={[1, 2, 3, 4, 5]}
        onCalificar={mockCalificar}
        puedeCalificar={true}
        avisarSinPermiso={vi.fn()}
      />
    );

    expect(screen.getByText(/Aciertos: 4\/5/i)).toBeInTheDocument();
    expect(screen.getByText(/Calificación final: 4.00 \/ 5.00/i)).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: /Aciertos obtenidos/i })).not.toBeInTheDocument();

    const checkboxBonus = screen.getByRole('checkbox', { name: /guía/i });
    expect(checkboxBonus).toBeDisabled();
    const botonGuardar = screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i });
    expect(botonGuardar).not.toBeDisabled();
    fireEvent.click(botonGuardar);
    await waitFor(() => expect(checkboxBonus).toBeChecked());
    expect(screen.getByText(/Calificación final: 4.25 \/ 5.00/i)).toBeInTheDocument();
    expect(screen.getByAltText(/Recorte OCR de la zona de guía/i)).toBeInTheDocument();
    fireEvent.click(botonGuardar);

    await waitFor(() => {
      expect(mockCalificar).toHaveBeenLastCalledWith(
        expect.objectContaining({
          examenGeneradoId: 'ex-101',
          alumnoId: 'alu-202',
          aciertos: 4,
          totalReactivos: 5,
          omitirBonoAcordeon: false,
          confirmarBonoAcordeonManual: false
        })
      );
    });

    expect(screen.getByText('Calificación guardada')).toBeInTheDocument();
    expect(emitToast).not.toHaveBeenCalled();
  });

  it('permite confirmar manualmente una marca OCR dudosa al mostrar el recorte', async () => {
    const previewDudoso = {
      preview: {
        bonoGuiaEstudio: {
          bonoAplicado: '0.00', excluidoPorDocente: false,
          evidencia: {
            estado: 'requiere_revision' as const, bonoSugerido: 0, confianza: 72,
            lecturas: [{ texto: '+0.25', confianza: 72, coincide: true }, { texto: '+0.2S', confianza: 68, coincide: false }],
            numeroPagina: 1, region: { x: 10, y: 20, width: 100, height: 35 },
            imagenRegionBase64: 'data:image/png;base64,ZmFrZQ==', versionDetector: 'score-zone-ocr-1.0.0',
            motivo: 'Lectura parcial o confianza insuficiente; el bono no se aplicó automáticamente.'
          }
        }
      }
    };
    const mockCalificar = vi.fn().mockResolvedValueOnce(previewDudoso).mockResolvedValueOnce({});
    render(
      <SeccionCalificar
        examenId="ex-bono-dudoso"
        alumnoId="alu-bono-dudoso"
        resultadoOmr={omrResultadoMock}
        revisionOmrConfirmada={true}
        respuestasDetectadas={[1, 2, 3, 4, 5].map((numeroPregunta) => ({ numeroPregunta, opcion: 'A', confianza: 0.9 }))}
        claveCorrectaPorNumero={{ 1: 'A', 2: 'A', 3: 'A', 4: 'A', 5: 'B' }}
        ordenPreguntasClave={[1, 2, 3, 4, 5]}
        onCalificar={mockCalificar}
        puedeCalificar={true}
        avisarSinPermiso={vi.fn()}
      />
    );
    const boton = screen.getByRole('button', { name: /Analizar marca y previsualizar/i });
    fireEvent.click(boton);
    const confirmacionBono = await screen.findByRole('checkbox', { name: /Confirmar marca de guía/i });
    expect(confirmacionBono).toBeEnabled();
    expect(confirmacionBono).not.toBeChecked();
    expect(screen.getByAltText(/Recorte OCR de la zona de guía/i)).toBeInTheDocument();
    fireEvent.click(confirmacionBono);
    expect(screen.getByText(/Calificación final: 4.25 \/ 5.00/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Guardar calificación/i }));
    await waitFor(() => expect(mockCalificar).toHaveBeenLastCalledWith(expect.objectContaining({
      confirmarBonoAcordeonManual: true,
      omitirBonoAcordeon: false
    })));
  });

  it('mantiene el error de calificación en contexto sin repetirlo en un toast', async () => {
    const mockCalificar = vi.fn().mockRejectedValue(new Error('No se pudo guardar la calificación por un error de red.'));

    render(
      <SeccionCalificar
        examenId="ex-error"
        alumnoId="alu-error"
        resultadoOmr={omrResultadoMock}
        revisionOmrConfirmada={true}
        respuestasDetectadas={[]}
        claveCorrectaPorNumero={{ 1: 'A' }}
        ordenPreguntasClave={[1]}
        onCalificar={mockCalificar}
        puedeCalificar={true}
        avisarSinPermiso={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar la calificación por un error de red.');
    expect(emitToast).not.toHaveBeenCalled();
  });

  it('ofrece renovar la sesión con un toast complementario cuando la calificación falla por 401', async () => {
    const mockCalificar = vi.fn().mockRejectedValue(new ErrorRemoto('La sesión expiró.', { status: 401 }));

    render(
      <SeccionCalificar
        examenId="ex-session"
        alumnoId="alu-session"
        resultadoOmr={omrResultadoMock}
        revisionOmrConfirmada={true}
        respuestasDetectadas={[]}
        claveCorrectaPorNumero={{ 1: 'A' }}
        ordenPreguntasClave={[1]}
        onCalificar={mockCalificar}
        puedeCalificar={true}
        avisarSinPermiso={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(emitToast).toHaveBeenCalledWith(expect.objectContaining({
      level: 'warn',
      title: 'Renueva tu sesión docente',
      message: 'El detalle está en «Revisión y calificación». Cierra sesión y vuelve a entrar para renovar el acceso.',
      action: expect.objectContaining({ label: 'Cerrar sesión' })
    }));
    const aviso = vi.mocked(emitToast).mock.calls[0]?.[0];
    expect(aviso?.message).not.toMatch(/sesión expiró|no se pudo calificar/i);
  });

  it('guarda por defecto el bono cuando el OCR de la vista previa es confiable', async () => {
    const mockCalificar = vi.fn().mockResolvedValue({ preview: { bonoGuiaEstudio: {
      evidencia: { estado: 'detectado', confianza: 94, lecturas: [], numeroPagina: 1, motivo: 'Consenso OCR', imagenRegionBase64: 'data:image/png;base64,AA==', versionDetector: 'score-zone-ocr-1.0.0' }
    } } });
    render(
      <SeccionCalificar
        examenId="ex-bono-auto" alumnoId="alu-bono-auto"
        resultadoOmr={omrResultadoMock} revisionOmrConfirmada={true}
        respuestasDetectadas={[{ numeroPregunta: 1, opcion: 'A', confianza: 0.95 }]}
        claveCorrectaPorNumero={{ 1: 'B' }} ordenPreguntasClave={[1]}
        onCalificar={mockCalificar} puedeCalificar={true} avisarSinPermiso={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Analizar marca y previsualizar/i }));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /Marca de guía detectada: aplicar/i })).toBeChecked());
    fireEvent.click(screen.getByRole('button', { name: /Guardar calificación/i }));
    await waitFor(() => expect(mockCalificar).toHaveBeenLastCalledWith(expect.objectContaining({
      omitirBonoAcordeon: false,
      confirmarBonoAcordeonManual: false
    })));
  });

  it('cuenta blancos y dobles marcas no resueltas como incorrectas y conserva sus estados al guardar', async () => {
    const mockCalificar = vi.fn().mockResolvedValue({ preview: { bonoGuiaEstudio: {
      evidencia: { estado: 'no_detectado', confianza: 0, lecturas: [], numeroPagina: 1, motivo: 'Sin marca', versionDetector: 'score-zone-ocr-1.0.0' }
    } } });
    const respuestas = [
      { numeroPregunta: 1, opcion: 'A', confianza: 0.95, estadoRespuesta: 'respondida' as const },
      { numeroPregunta: 2, opcion: null, confianza: 0.92, estadoRespuesta: 'sin_marca' as const },
      {
        numeroPregunta: 3,
        opcion: null,
        confianza: 0.55,
        estadoRespuesta: 'doble_marca' as const,
        flags: ['doble_marca' as const]
      }
    ];

    render(
      <SeccionCalificar
        examenId="ex-omr-review"
        alumnoId="alu-omr-review"
        resultadoOmr={omrResultadoMock}
        revisionOmrConfirmada={true}
        respuestasDetectadas={respuestas}
        claveCorrectaPorNumero={{ 1: 'A', 2: 'B', 3: 'C' }}
        ordenPreguntasClave={[1, 2, 3]}
        onCalificar={mockCalificar}
        puedeCalificar={true}
        avisarSinPermiso={vi.fn()}
      />
    );

    expect(screen.getByText(/Aciertos: 1\/3/i)).toBeInTheDocument();
    expect(screen.getByText(/Calificación final: 1\.67 \/ 5\.00/i)).toBeInTheDocument();
    expect(screen.getByText('Revisión y calificación')).toBeInTheDocument();
    expect(screen.getByText('Examen: Examen sin folio disponible')).toBeInTheDocument();
    expect(screen.getByText('Alumno: Alumno no disponible')).toBeInTheDocument();
    expect(screen.queryByText('ex-omr-review')).not.toBeInTheDocument();
    expect(screen.queryByText('alu-omr-review')).not.toBeInTheDocument();

    const botonGuardar = screen.getByRole('button', { name: /Guardar calificación|Analizar marca y previsualizar/i });
    await previsualizarYGuardar(botonGuardar);
    await waitFor(() => {
      expect(mockCalificar).toHaveBeenLastCalledWith(
        expect.objectContaining({
          aciertos: 1,
          totalReactivos: 3,
          respuestasDetectadas: [
            expect.objectContaining({ numeroPregunta: 1, opcion: 'A', estadoRespuesta: 'respondida' }),
            expect.objectContaining({ numeroPregunta: 2, opcion: null, estadoRespuesta: 'sin_marca' }),
            expect.objectContaining({
              numeroPregunta: 3,
              opcion: null,
              estadoRespuesta: 'doble_marca',
              flags: ['doble_marca']
            })
          ]
        })
      );
    });
    fireEvent.click(screen.getByRole('button', { name: /Guardar calificación/i }));
    await waitFor(() => expect(mockCalificar).toHaveBeenLastCalledWith(expect.objectContaining({ omitirBonoAcordeon: true })));
  });

  it('renderiza en modo solo lectura para exámenes ya calificados', () => {
    render(
      <SeccionCalificar
        examenId="ex-101"
        alumnoId="alu-202"
        examenEtiqueta="FOL-000101"
        alumnoNombre="María Elena Morales"
        resultadoOmr={omrResultadoMock}
        revisionOmrConfirmada={true}
        respuestasDetectadas={[]}
        claveCorrectaPorNumero={{ 1: 'A', 2: 'B' }}
        ordenPreguntasClave={[1, 2]}
        soloLectura={true}
        resumenPersistido={{
          aciertos: 2,
          totalReactivos: 2,
          calificacionFinalSobre5: 5.0
        }}
        onCalificar={vi.fn()}
        puedeCalificar={true}
        avisarSinPermiso={vi.fn()}
      />
    );

    expect(screen.getByText(/Examen calificado cargado en modo solo lectura/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Calificación registrada \(solo lectura\)/i })).toBeDisabled();
    expect(screen.getByText('Si se requiere revisión OMR, confirma las respuestas detectadas antes de guardar.')).toBeInTheDocument();
    expect(screen.queryByText('requiere_revision')).not.toBeInTheDocument();
  });
});
