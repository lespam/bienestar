// Microsoft Clarity (analítica). Solo en el sitio publicado, solo con personas y solo con internet.
// Offline no hace nada y no genera errores; si vuelve la conexión, carga una vez.
// El contenido de la app se enmascara con data-clarity-mask="true" en #app (index.html).
const ID = 'zv6mam2km0';
export const SITIO = 'bienestar.lesliedickinson.dev';

/** Solo cuenta visitas reales: el sitio publicado y un navegador que no maneja un programa (pruebas, robots). */
export function debeCargar(host: string, automatizado: boolean): boolean {
  return host === SITIO && !automatizado;
}
let cargado = false;

function cargar() {
  if (cargado) return;
  cargado = true;
  const w = window as unknown as Record<string, unknown> & { clarity?: { (...a: unknown[]): void; q?: unknown[] } };
  w.clarity =
    w.clarity ||
    function (...a: unknown[]) {
      (w.clarity!.q = w.clarity!.q || []).push(a);
    };
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.clarity.ms/tag/' + ID;
  document.head.appendChild(s);
}

export function iniciarClarity() {
  if (!import.meta.env.PROD) return;
  // Las pruebas de pantallas usan la versión de producción en localhost: sin esto, cada prueba contaba como una visita.
  if (!debeCargar(location.hostname, navigator.webdriver === true)) return;
  if (navigator.onLine) cargar();
  else window.addEventListener('online', cargar, { once: true });
}
