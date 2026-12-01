const MAX_TEXTO_DOCUMENTO = 50_000;
const MAX_MATERIALES = 20;
const MAX_BYTES_DOCUMENTO = 5_000_000;

export type MaterialClassroomLeible = {
  tipo?: unknown;
  titulo?: unknown;
  nombre?: unknown;
  enlace?: unknown;
  url?: unknown;
};

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : '';
}

export function extraerIdGoogleDoc(valor: unknown): string | null {
  const raw = texto(valor);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || !['docs.google.com', 'drive.google.com'].includes(url.hostname) || url.username || url.password || url.port) return null;
    const rutaDocs = url.hostname === 'docs.google.com'
      ? url.pathname.match(/^\/document\/d\/([A-Za-z0-9_-]{10,})(?:\/|$)/)?.[1]
      : null;
    const rutaDrive = url.hostname === 'drive.google.com' && url.pathname === '/open'
      ? url.searchParams.get('id')
      : null;
    const id = rutaDocs ?? rutaDrive;
    return id && /^[A-Za-z0-9_-]{10,}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function extraerTextoGoogleDoc(documento: unknown): string {
  const segmentos: string[] = [];
  const visitar = (valor: unknown) => {
    if (!valor || typeof valor !== 'object') return;
    if (Array.isArray(valor)) {
      for (const item of valor) visitar(item);
      return;
    }
    const objeto = valor as Record<string, unknown>;
    const textoRun = objeto.textRun;
    if (textoRun && typeof textoRun === 'object') {
      const contenido = (textoRun as Record<string, unknown>).content;
      if (typeof contenido === 'string') segmentos.push(contenido);
    }
    for (const [clave, hijo] of Object.entries(objeto)) {
      if (clave !== 'textRun') visitar(hijo);
    }
  };
  visitar(documento);
  return segmentos.join('').split(String.fromCharCode(0)).join('').trim();
}

export async function leerContenidoMaterialesGoogleDocs(
  accessToken: string,
  materiales: readonly MaterialClassroomLeible[]
) {
  const seleccionados = materiales.slice(0, MAX_MATERIALES);
  const contenidos = await Promise.all(seleccionados.map(async (material) => {
    const titulo = texto(material.titulo ?? material.nombre) || 'Documento Google';
    const enlace = texto(material.enlace ?? material.url);
    const documentId = extraerIdGoogleDoc(enlace);
    if (!documentId) {
      return { titulo, ...(enlace ? { url: enlace } : {}), texto: '', error: 'El adjunto no es un Google Docs compatible; se conserva su enlace.' };
    }
    try {
      const docsUrl = new URL(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`);
      docsUrl.searchParams.set('includeTabsContent', 'true');
      docsUrl.searchParams.set('fields', 'title,body,tabs');
      const respuesta = await fetch(docsUrl.toString(), {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(10_000)
      });
      const longitud = Number(respuesta.headers?.get?.('content-length') ?? 0);
      if (longitud > MAX_BYTES_DOCUMENTO) {
        return { titulo, url: enlace, texto: '', error: 'El documento supera el límite de lectura de 5 MB.' };
      }
      if (!respuesta.ok) {
        const error = respuesta.status === 403
          ? 'Google no concedió acceso al documento. Revisa el alcance de lectura de Google Docs y el acceso del usuario al archivo.'
          : respuesta.status === 404
            ? 'El documento no existe o la cuenta conectada no puede verlo.'
            : 'No se pudo leer el documento Google Docs.';
        return { titulo, url: enlace, texto: '', error };
      }
      const cuerpo = await respuesta.text();
      if (Buffer.byteLength(cuerpo, 'utf8') > MAX_BYTES_DOCUMENTO) {
        return { titulo, url: enlace, texto: '', error: 'El documento supera el límite de lectura de 5 MB.' };
      }
      let documento: unknown;
      try {
        documento = JSON.parse(cuerpo) as unknown;
      } catch {
        return { titulo, url: enlace, texto: '', error: 'Google Docs devolvió una respuesta no válida.' };
      }
      const textoCompleto = extraerTextoGoogleDoc(documento);
      return {
        titulo,
        mimeType: 'application/vnd.google-apps.document',
        url: enlace,
        texto: textoCompleto.slice(0, MAX_TEXTO_DOCUMENTO),
        ...(textoCompleto.length > MAX_TEXTO_DOCUMENTO ? { truncado: true } : {})
      };
    } catch {
      return { titulo, url: enlace, texto: '', error: 'No se pudo leer el documento Google Docs por un error de conexión.' };
    }
  }));
  return { contenidos, adjuntosOmitidos: Math.max(0, materiales.length - seleccionados.length) };
}
