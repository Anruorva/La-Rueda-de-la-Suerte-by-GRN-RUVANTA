# La Rueda de la Suerte: Edición Familia 2027

Aplicación web interactiva en español diseñada para jugar en familia proyectando el tablero en una TV mientras el presentador dirige la partida desde una consola limpia estilo estudio (sin backend, 100% compatible con rutas relativas en **GitHub Pages** y ejecución offline con **`iniciar-windows.bat`**).

## Experiencia Studio UX/UI (Dos modos sincronizados)

Sincronización instantánea entre pestañas con `BroadcastChannel` y respaldo automático en `localStorage` + evento `storage`:

- **Estudio Presentador** (`./` o `./?modo=host`, vista por defecto):
  - **4 pestañas ordenadas sin saturación**:
    1. **En Vivo**: barra guía paso a paso (`1 Girar Ruleta → 2 Elegir Letra → 3 Resolver o Seguir`), vista de la frase resuelta con botón para ocultar/mostrar, teclado táctil con conteo de apariciones por letra (consonantes + `Ñ` + compra de vocales `-$250`), marcador compacto y 4 reacciones rápidas para la TV.
    2. **Efectos**: consola de sonido en vivo (**Redoble de tambores**, **Aplausos**, **Reloj 10 segundos**, **Confeti**, **Fanfarria**, **Campana**, **Chicharra**, **Comodín**) y control de volumen maestro sincronizado.
    3. **Equipos**: configuración de 2 a 4 equipos con nombre, ícono, color de acento, ajuste manual de puntajes (`Ronda` y `Total`) y gestión de comodines.
    4. **Frases**: banco de 15 frases iniciales en español con filtros por categoría, buscador, vista previa de filas en TV, edición inline e importación/exportación JSON en `localStorage`.
  - **Tema Oscuro / Claro** sincronizado automáticamente entre el Presentador y el Tablero TV.
  - **Guía rápida (`?`) y atajos de teclado**: `Espacio` (Girar), `A-Z / Ñ` (Letra), `Ctrl+Z` (Deshacer).

- **Tablero TV** (`./?modo=tv`):
  - Vista limpia `100vw × 100vh` sin scroll ni controles de edición, compatible con tema Oscuro y Claro.
  - Marquesina dorada parpadeante, panel de letras con volteo 3D, ruleta circular en Canvas con física realista y rebote de aguja, marcador inferior con colores por equipo, reloj flotante de 10 segundos, animaciones a pantalla completa (**QUIEBRA**, **PIERDE TURNO**, **COMODÍN**, **APLAUSOS**, **¡PANEL RESUELTO!** + confeti) y audio Web Audio API.

## Uso local en Windows (doble clic)

1. Descarga o clona este repositorio en tu PC.
2. Haz doble clic en **`iniciar-windows.bat`**.
3. Se levantará un servidor local en `http://127.0.0.1:8000` (usando Python si está instalado o PowerShell integrado en Windows como respaldo) y se abrirán automáticamente las dos pestañas sincronizadas (`?modo=host` y `?modo=tv`).
4. Arrastra la pestaña del **Tablero TV** a tu televisor y pulsa **Activar Audio / Pantalla Completa**.

## Cómo publicar en GitHub Pages

1. Asegúrate de tener los cambios fusionados en la rama `main`.
2. En GitHub abre **Settings → Pages**, elige **Deploy from a branch** → rama **`main`** → carpeta **`/ (root)`** → **Save**.
3. Tu aplicación quedará publicada en:
   - Presentador: `https://<tu-usuario>.github.io/La-Rueda-de-la-Suerte-by-GRN-RUVANTA/`
   - Tablero TV: `https://<tu-usuario>.github.io/La-Rueda-de-la-Suerte-by-GRN-RUVANTA/?modo=tv`