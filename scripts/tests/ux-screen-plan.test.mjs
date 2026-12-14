import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = (name) => readFileSync(new URL('../../' + name, import.meta.url), 'utf8');
const plan = read('docs/PLAN_UX_PANTALLAS.md');
const board = read('docs/PENDIENTES_INTEGRACION.md');
const rows = plan.split(/\r?\n/).filter(line => line.startsWith('| UX-')).map(line => line.split('|').map(cell => cell.trim()));

test('SPEC-187 mantiene el orden funcional y los enlaces de cada pantalla', () => {
  const ids = new Set();
  const functions = [...board.matchAll(/^\| (F\d{2}) \|/gm)].map(match => match[1]);
  assert.deepEqual([...new Set(rows.map(row => row[2]))], [...functions, 'ADM']);
  for (const [, id, flow, name, change, check, spec, state] of rows) {
    assert.match(id, /^UX-\d{2,}$/);
    assert.ok(!ids.has(id) && flow && name && change && check, id);
    ids.add(id);
    const href = spec.match(/^\[SPEC-\d{3}\]\((specs\/[^)]+\.spec\.md)\)$/)?.[1];
    assert.ok(href && existsSync(new URL('../../docs/' + href, import.meta.url)), id);
    assert.ok(['pendiente', 'en revisión', 'bloqueada', 'verificada'].includes(state), id);
    if (state === 'verificada') {
      const detail = plan.replaceAll('\r\n', '\n').split('### ' + id + '\n')[1]?.split('\n#')[0] ?? '';
      for (const field of ['REQ-', 'Versión', 'Resultado', 'Evidencia']) assert.ok(detail.includes(field), id);
    }
  }
});

test('Cada sección docente y administrativa tiene un destino en el plan UX', () => {
  const teacher = read('apps/frontend/src/apps/app_docente/hooks/usePermisosDocente.ts');
  const admin = read('apps/frontend/src/apps/app_admin_negocio/AppAdminNegocio.tsx');
  const targets = {
    periodos: 10, alumnos: 11, asistencias: 12, temarios: 16, banco: 17, plantillas: 18,
    entrega: 20, calificaciones: 13, evaluaciones: 14, rehidratacion: 9, classroom: 23, publicar: 24, cuenta: 4,
    dashboard: 28, tenants: 29, planes: 30, suscripciones: 31, licencias: 32, cupones: 33,
    campanas: 34, plantillas_notificacion: 35, cobranza: 36, auditoria: 37
  };
  const sections = [...(teacher + '\n' + admin).matchAll(/id:\s*'(\w+)',\s*(?:label:\s*'[^']+',\s*)?grupo:/g)];
  assert.deepEqual(sections.map(match => match[1]).sort(), Object.keys(targets).sort());
  for (const index of Object.values(targets)) {
    assert.ok(rows.some(row => row[1] === 'UX-' + String(index).padStart(2, '0')));
  }
});
