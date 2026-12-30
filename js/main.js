/**
 * Punto de entrada principal con enrutamiento por query string:
 *  - ?modo=tv   -> Modo Tablero TV (vista limpia de proyección)
 *  - ?modo=host -> Modo Control Remoto / Presentador (vista por defecto)
 */

import { mountHostView } from './hostView.js';
import { mountTvView } from './tvView.js';

function getCurrentMode() {
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get('modo') || 'host').trim().toLowerCase();
  return raw === 'tv' ? 'tv' : 'host';
}

function bootstrap() {
  const root = document.getElementById('app');
  if (!root) return;

  const mode = getCurrentMode();
  if (mode === 'tv') {
    mountTvView(root);
  } else {
    mountHostView(root);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
