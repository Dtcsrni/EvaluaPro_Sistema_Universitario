import { describe, expect, it } from 'vitest';
import { construirEncabezadoPdf, construirInicialesAlumno } from '../src/modulos/modulo_generacion_pdf/shared/controladorGeneracionPdfShared.js';
import { construirInicialesIdentidadAlumno } from '../src/compartido/inicialesAlumno.js';

describe('construirInicialesAlumno', () => {
  it('construye iniciales de nombres y apellidos ignorando particulas', () => {
    expect(construirInicialesAlumno('Erick Renato Vega Ceron')).toBe('ERVC');
    expect(construirInicialesAlumno('Ana María de la Cruz')).toBe('AMC');
  });

  it('normaliza acentos y limita identificadores demasiado largos', () => {
    expect(construirInicialesAlumno('Ángel José Luis María González Pérez')).toBe('AJLMGP');
    expect(construirInicialesAlumno('')).toBe('');
  });

  it('omite la conjunción y al calcular iniciales sin perder iniciales de padrones invertidos', () => {
    expect(construirInicialesAlumno('Juan Pérez y Gómez')).toBe('JPG');
    const encabezado = construirEncabezadoPdf({
      periodo: { nombre: 'Periodo' },
      docenteDb: { nombreCompleto: 'Docente' },
      instrucciones: '',
      alumno: { nombreCompleto: 'S V Mario A' }
    });
    expect(encabezado.alumno).toMatchObject({ primerNombre: 'Mario', iniciales: 'MASV' });
    expect(encabezado.alumno?.primerApellido).toBeUndefined();
  });

  it('comparte la regla de identidad para nombres compuestos, acentos y entradas límite', () => {
    for (const nombreCompleto of [
      'García López María José',
      'De la Cruz Pérez Ángel',
      'Ávila Núñez Sofía',
      '  ',
      '---'
    ]) {
      const esperado = construirInicialesIdentidadAlumno({ nombreCompleto });
      const encabezado = construirEncabezadoPdf({
        periodo: { nombre: 'Periodo' },
        docenteDb: { nombreCompleto: 'Docente' },
        instrucciones: '',
        alumno: { nombreCompleto }
      });
      expect(encabezado.alumno?.iniciales).toBe(esperado);
    }
    expect(construirInicialesIdentidadAlumno({ nombreCompleto: '' })).toBe('');
    expect(construirInicialesIdentidadAlumno({ nombres: 'Ángel José', apellidos: 'Pérez de la Cruz' })).toBe('AJPC');

    const identidad = { nombres: 'María Fernanda', apellidos: 'González Hernández' };
    const encabezado = construirEncabezadoPdf({
      periodo: { nombre: 'Materia' },
      docenteDb: { nombreCompleto: 'Docente' },
      instrucciones: '',
      alumno: identidad
    });
    expect(construirInicialesIdentidadAlumno(identidad)).toBe('MFGH');
    expect(encabezado.alumno).toMatchObject({ primerNombre: 'María', primerApellido: 'González', iniciales: 'MFGH' });

    const alumnoPrueba = construirEncabezadoPdf({
      periodo: { nombre: 'Periodo QA' },
      docenteDb: { nombreCompleto: 'Docente QA' },
      instrucciones: '',
      alumno: { nombres: 'Camila Renata', apellidos: 'Navarro García' }
    });
    expect(alumnoPrueba.alumno).toMatchObject({
      primerNombre: 'Camila',
      inicialSegundoNombre: 'R',
      primerApellido: 'Navarro',
      inicialSegundoApellido: 'G'
    });

    const apellidoConParticulas = construirEncabezadoPdf({
      periodo: { nombre: 'Periodo QA' },
      docenteDb: { nombreCompleto: 'Docente QA' },
      instrucciones: '',
      alumno: { nombres: 'Ángel', apellidos: 'De la Cruz Pérez' }
    });
    expect(apellidoConParticulas.alumno?.primerApellido).toBe('De la Cruz');
  });

  it('ordena las iniciales del nombre antes de los apellidos si el padrón trae apellidos primero', () => {
    const encabezado = construirEncabezadoPdf({
      periodo: { nombre: 'Legalidad y Marketing' },
      docenteDb: { nombreCompleto: 'Docente' },
      instrucciones: '',
      alumno: { nombreCompleto: 'S V Mario A' }
    });

    expect(encabezado.alumno).toMatchObject({ primerNombre: 'Mario', iniciales: 'MASV' });
    expect(encabezado.alumno?.primerApellido).toBeUndefined();
    expect(`${encabezado.alumno?.primerNombre}_${encabezado.alumno?.iniciales.slice(1)}`).toBe('Mario_ASV');
  });
});
