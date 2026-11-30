#!/usr/bin/env node
/**
 * sdd-audit
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
/**
 * sdd-audit
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
/**
 * sdd-audit
 *
 * Responsabilidad: Analizar todas las especificaciones bajo docs/specs/ y verificar
 * que cumplan con la política de Spec-Driven Development (SDD).
 * Límites: Solo diagnostica y falla con exit code 1 si hay violaciones.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const repoRoot = process.cwd();
const specsDir = path.join(repoRoot, 'docs/specs');

function parseFrontmatter(content) {
  const match = content.match(/^---([\s\S]*?)---/);
  if (!match) return null;

  const lines = match[1].split('\n');
  const metadata = {};
  for (const line of lines) {
    const parts = line.split(':');
    if (parts.length >= 2) {
      const key = parts[0].trim();
      const val = parts.slice(1).join(':').trim();
      if (key) metadata[key] = val.replace(/^['"]|['"]$/g, ''); // Limpiar comillas
    }
  }
  return metadata;
}

export function validateSpecContent(filename, content, { strict = false } = {}) {
  const errors = [];

  // 1. Validar Frontmatter
  const metadata = parseFrontmatter(content);
  if (!metadata) {
    errors.push('YAML Frontmatter ausente o con formato inválido.');
    return { ok: false, errors };
  }

  const requiredFields = ['id', 'titulo', 'version', 'fecha', 'autor', 'modulo', 'estado'];
  for (const field of requiredFields) {
    if (!metadata[field]) {
      errors.push(`Campo requerido en frontmatter faltante: "${field}".`);
    }
  }

  if (metadata.estado && !['draft', 'approved', 'implemented'].includes(metadata.estado)) {
    errors.push(`Estado inválido: "${metadata.estado}". Debe ser draft, approved o implemented.`);
  }

  // 2. Validar Secciones Obligatorias
  const requiredHeaders = [
    '## Contexto',
    '## Requisitos Funcionales',
    '## Criterios de Aceptación',
    '## Matriz de Trazabilidad'
  ];

  for (const header of requiredHeaders) {
    if (!(strict ? content.split(/\r?\n/).some((line) => line.trim() === header || line.trim().startsWith(`${header} `)) : content.includes(header))) {
      errors.push(`Sección obligatoria faltante: "${header}".`);
    }
  }

  // 3. Validar Matriz de Trazabilidad y Existencia de Tests
  const lines = content.split('\n');
  let inMatrixSection = false;
  let testPathsFound = [];

  for (const line of lines) {
    if (line.trim().startsWith('## Matriz de Trazabilidad')) {
      inMatrixSection = true;
      continue;
    }
    if (inMatrixSection && line.trim().startsWith('## ')) {
      // Siguiente sección
      inMatrixSection = false;
    }

    if (inMatrixSection) {
      if (strict && line.trim().startsWith('|')) {
        for (const match of line.matchAll(/`([^`]+)`/g)) {
          for (const candidate of match[1].split(/\s*[,;]\s*/)) {
            if (candidate.includes('/') && /\.(?:test|spec)\.(?:tsx?|jsx?|mjs|cjs)$/.test(candidate)) testPathsFound.push(candidate);
          }
        }
      }
      const parts = line.split('|').map((p) => p.trim());
      if (!strict && parts.length >= 4) {
        const potentialTest = parts[3]; // Tercera columna de datos en la tabla (ej. | ID | Desc | Test | Estado |)
        if (potentialTest && potentialTest !== 'Archivo de Test Vinculado' && !potentialTest.startsWith('---')) {
          const candidates = potentialTest
            .replace(/`/g, '')
            .split(/\s*(?:,|;)\s*|\s+\+\s+/)
            .map((candidate) => candidate.trim());
          for (const candidate of candidates) {
            if (/\.(?:tsx?|jsx?|mjs|cjs)$/.test(candidate)) {
              testPathsFound.push(candidate);
            }
          }
        }
      }
      if (strict && parts.length >= 4 && !line.includes('`')) {
        for (const candidate of parts[3].split(/\s*[,;]\s*/)) {
          if (/\.(?:tsx?|jsx?|mjs|cjs)$/.test(candidate)) testPathsFound.push(candidate);
        }
      }
    }
  }

  for (const testPath of testPathsFound) {
    const fullTestPath = path.resolve(repoRoot, testPath);
    const relativePath = path.relative(repoRoot, fullTestPath);
    if (strict && (relativePath === '..' || relativePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativePath))) {
      errors.push(`El archivo de test está fuera del repositorio: "${testPath}".`);
      continue;
    }
    if (!fs.existsSync(fullTestPath)) {
      errors.push(`El archivo de test declarado en la matriz no existe: "${testPath}".`);
    }
  }
  if (strict && testPathsFound.length === 0) errors.push('La matriz debe vincular al menos un archivo de prueba.');

  return {
    ok: errors.length === 0,
    errors,
    metadata,
    testPaths: [...new Set(testPathsFound)]
  };
}

export async function runSddAudit({ strict = false } = {}) {
  if (!fs.existsSync(specsDir)) {
    console.log('[sdd-audit] El directorio docs/specs/ no existe.');
    return { ok: true, reports: [] };
  }

  const files = fs.readdirSync(specsDir).filter((file) => file.endsWith('.spec.md') && file !== 'template.spec.md');
  let allOk = true;
  const reports = [];

  console.log(`[sdd-audit] Escaneando especificaciones en: ${specsDir}`);
  for (const file of files) {
    const filePath = path.join(specsDir, file);
    const content = fs.readFileSync(filePath, 'utf8');
    const result = validateSpecContent(file, content, { strict });

    reports.push({ file, ...result });
    if (!result.ok) {
      allOk = false;
      console.error(`\n[sdd-audit] Errores encontrados en "${file}":`);
      for (const err of result.errors) {
        console.error(`  - ${err}`);
      }
    } else {
      console.log(`  ✓ ${file} (estado: ${result.metadata.estado}, tests vinculados: ${result.testPaths.length})`);
    }
  }

  return { ok: allOk, reports };
}

async function main() {
  try {
    const result = await runSddAudit({ strict: process.argv.includes('--strict') });
    if (!result.ok) {
      console.error('\n[sdd-audit] Auditoría fallida. Spec-Driven Development no se cumple.');
      process.exit(1);
    }
    console.log('\n[sdd-audit] ¡Auditoría exitosa! Todas las especificaciones cumplen la política.');
  } catch (error) {
    console.error('[sdd-audit] Error fatal en la ejecución:', error);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
