import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
const pages: Record<string, string[]> = {
  "": [
    "Bóveda de documentos cifrados",
    "Cifra archivos y carpetas en tu navegador antes de subirlos. Organiza tus documentos y verifica su integridad al descargarlos.",
  ],
  seguridad: [
    "Seguridad",
    "Tu contraseña maestra protege la clave AES de 256 bits que se usa en tu dispositivo.",
    "Qué se protege",
    "El contenido, nombre, formato y huella se cifran con AES-GCM. El servidor conoce identificadores, relaciones, fechas y tamaños aproximados.",
    "Límites",
    "Una extensión maliciosa o un equipo comprometido puede acceder al contenido desbloqueado. Bloquea tu bóveda al alejarte y guarda copias independientes.",
  ],
  funciones: [
    "Funciones",
    "Una biblioteca personal para documentos y carpetas cifradas.",
    "Organización",
    "Busca y ordena en memoria. Protege una carpeta como ZIP para mantener su estructura interna.",
    "Versiones",
    "Guarda hasta tres versiones por documento y verifica los bytes recuperados al descargar.",
  ],
  "como-funciona": [
    "Cómo funciona",
    "Desde la selección del archivo hasta la verificación de la descarga.",
    "01 · Elige",
    "Selecciona archivos de hasta 50 MiB. Una carpeta se empaqueta en el navegador antes del cifrado.",
    "02 · Protege",
    "El dispositivo cifra contenido y metadatos por separado y envía el resultado al almacenamiento privado.",
    "03 · Recupera",
    "Autoriza la descarga con una contraseña adicional. El navegador descifra y comprueba la huella SHA-256.",
  ],
  ayuda: [
    "Centro de ayuda",
    "Empieza con un documento de prueba y comprueba que puedes recuperarlo.",
    "Primeros pasos",
    "Confirma tu correo, crea una contraseña adicional diferente de la maestra y conserva ambas en un gestor de contraseñas.",
    "Si falla una operación",
    "Revisa tu conexión y actualiza el catálogo antes de repetir una subida. Nunca envíes claves ni archivos a soporte.",
  ],
  "preguntas-frecuentes": [
    "Preguntas frecuentes",
    "Respuestas sobre el acceso y los límites de tu bóveda.",
    "¿Puedo recuperar la contraseña maestra?",
    "Un correo de restablecimiento por sí solo no recupera tus documentos. Conserva tus credenciales y copias independientes.",
    "¿Qué contiene una carpeta?",
    "Los ZIP incluyen archivos y rutas, hasta 500 archivos y 50 MiB. No incluyen directorios vacíos.",
  ],
  privacidad: [
    "Privacidad",
    "Información técnica sobre los datos que utiliza INFINYX. Documento preliminar.",
    "En el dispositivo",
    "La clave se mantiene en memoria. La sesión vive únicamente en la pestaña activa. La demostración utiliza datos ficticios.",
    "En el servicio",
    "Supabase gestiona la cuenta, el correo, los objetos cifrados y los eventos de auditoría. Titular, plazos y contacto deben confirmarse antes del lanzamiento.",
  ],
  terminos: [
    "Términos de uso",
    "Condiciones preliminares para evaluar el producto.",
    "Datos de prueba",
    "Utiliza únicamente archivos de prueba que tengas derecho a procesar. Conserva una copia independiente.",
    "Disponibilidad",
    "La recuperación de datos y los niveles de servicio aún están en validación. No uses el entorno de evaluación como única copia.",
  ],
  "404": ["Página no encontrada", "Comprueba la dirección o regresa a la página principal."],
};
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}
export function buildConnectSrc(supabaseUrl = process.env.VITE_SUPABASE_URL, hibpEnabled = process.env.VITE_ENABLE_HIBP_CHECK !== "0") {
  const sources = ["'self'"];
  if (supabaseUrl) {
    try {
      const parsed = new URL(supabaseUrl);
      if (parsed.protocol === "https:" || parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") {
        sources.push(parsed.origin, parsed.origin.replace(/^http/, "ws"));
      }
    } catch {
      /* fallback below */
    }
  }
  if (sources.length === 1) sources.push("https://*.supabase.co", "wss://*.supabase.co");
  if (hibpEnabled) sources.push("https://api.pwnedpasswords.com");
  return sources.join(" ");
}
const origin = new URL(process.env.SITE_URL || "https://tech-value.pages.dev").origin;
const safeOrigin = escapeHtml(origin);
const nav = '<a class="brand" href="/"><img width="39" height="32" src="/favicon.svg" alt=""> INFINYX</a>';
const links = (keys: string[]) => keys.map((k) => `<a href="/${escapeHtml(k)}">${escapeHtml(pages[k]![0]!)}</a>`).join("");
const home = `<section class="hero"><div><small>01 / BÓVEDA PERSONAL</small>
<h1>Tus documentos.<br><em>Bajo tu control.</em></h1>
<p>${escapeHtml(pages[""]![1]!)}</p><div class="actions"><a class="primary" href="/acceso?registro">Crear mi bóveda →</a><a href="/demo">Explorar demo →</a></div></div>
<div class="orb" aria-hidden="true"><i></i><i></i><i></i><b>◇</b><span>AES–256 &nbsp; / &nbsp; GCM</span></div></section>
<section class="steps">${["Cifrado local", "Almacenamiento privado", "Integridad verificable"].map((t, i) => `<article><small>0${i + 1} /</small><h2>${escapeHtml(t)}</h2><p>${escapeHtml(pages["como-funciona"]![3 + i * 2]!)}</p></article>`).join("")}</section>
<section class="reading"><h2>Antes de empezar</h2>${[2, 4].map((i) => `<details><summary>${escapeHtml(pages["preguntas-frecuentes"]![i]!)}</summary><p>${escapeHtml(pages["preguntas-frecuentes"]![i + 1]!)}</p></details>`).join("")}</section>`;
function render(html: string, key: string) {
  if (key === "compartir" || key === "c") return html.replace("<title>", '<meta name="robots" content="noindex, nofollow"><title>');
  if (key === "demo" || key === "acceso") return html.replace("<title>", '<meta name="robots" content="noindex"><title>');
  if (!Object.hasOwn(pages, key)) key = "404";
  const [rawTitle, rawDesc] = pages[key]!;
  const title = escapeHtml(rawTitle!);
  const desc = escapeHtml(rawDesc!);
  const url = escapeHtml(origin + "/" + key);
  const content = key
    ? `<article class="reading"><small>INFINYX / GUÍA</small><h1>${title}</h1><p>${desc}</p>${pages[key]!
        .slice(2)
        .map((t, i) => (i % 2 ? `<p>${escapeHtml(t)}</p>` : `<h2>${escapeHtml(t)}</h2>`))
        .join("")}<a class="primary" href="/demo">Explorar demo →</a></article>`
    : home;
  const ldJson = JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: "INFINYX", url: origin }).replace(
    /</g,
    "\\u003c",
  );
  return html
    .replace(/<script type="module" crossorigin src="\/assets\/[^"]+"><\/script>/, "")
    .replace(
      /<title>.*?<\/title>/,
      `<title>${title} · INFINYX</title><meta name="description" content="${desc}">${key === "404" ? '<meta name="robots" content="noindex">' : ""}
<link rel="canonical" href="${url}"><meta property="og:title" content="${title} · INFINYX"><meta property="og:description" content="${desc}">
<meta property="og:url" content="${url}"><meta property="og:type" content="website"><meta property="og:image" content="${safeOrigin}/favicon.svg">
<meta name="twitter:card" content="summary"><script type="application/ld+json">${ldJson}</script>`,
    )
    .replace(
      '<div id="root"></div>',
      `<div class="site"><header>${nav}<nav>${links(["funciones", "seguridad"])}</nav><a class="outline-button" href="/acceso">Acceder →</a></header><main>${content}</main>
<footer>${nav}${links(["como-funciona", "ayuda", "preguntas-frecuentes", "privacidad", "terminos"])}</footer></div>`,
    );
}
export function staticPages(): Plugin {
  return {
    name: "public-pages",
    transformIndexHtml(html, ctx) {
      return ctx.server ? render(html, (ctx.originalUrl || "/").split("?")[0]!.replace(/^\/|\/$/g, "")) : html;
    },
    writeBundle(options) {
      const dir = resolve(options.dir || "dist");
      const template = readFileSync(resolve(dir, "index.html"), "utf8");
      for (const k of [...Object.keys(pages), "demo", "acceso", "compartir", "c"]) {
        const folder = resolve(dir, k === "404" ? "" : k);
        mkdirSync(folder, { recursive: true });
        writeFileSync(resolve(folder, k === "404" ? "404.html" : "index.html"), render(template, k));
      }
      const headersPath = resolve(dir, "_headers");
      if (existsSync(headersPath)) {
        const headers = readFileSync(headersPath, "utf8").replace(
          /connect-src [^;]+;/,
          `connect-src ${buildConnectSrc()};`,
        );
        writeFileSync(headersPath, headers);
      }
      writeFileSync(
        resolve(dir, "sitemap.xml"),
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          Object.keys(pages)
            .filter((k) => k !== "404")
            .map((k) => "<url><loc>" + safeOrigin + "/" + escapeHtml(k) + "</loc></url>")
            .join("") +
          "</urlset>",
      );
      writeFileSync(resolve(dir, "robots.txt"), "User-agent: *\nAllow: /\nSitemap: " + origin + "/sitemap.xml\n");
    },
  };
}
