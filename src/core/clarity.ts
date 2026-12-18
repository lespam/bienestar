// Microsoft Clarity (analítica). Solo en producción y solo con internet.
// Offline no hace nada y no genera errores; si vuelve la conexión, carga una vez.
// El contenido de la app se enmascara con data-clarity-mask="true" en #app (index.html).
const ID = 'zv6mam2km0';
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
  if (navigator.onLine) cargar();
  else window.addEventListener('online', cargar, { once: true });
}
