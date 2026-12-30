# La Rueda de la Suerte: Edición Familia 2027

Aplicación web interactiva en español diseñada para jugar en familia proyectando el tablero en una TV mientras el presentador controla la partida desde otra pestaña o ventana del mismo navegador. Funciona 100% con archivos estáticos y rutas relativas (sin backend ni paso de compilación), lista para **GitHub Pages**.

## Modos sincronizados

La sincronización en tiempo real utiliza `BroadcastChannel` con respaldo automático en `localStorage` + evento `storage`:

- **Modo Control Remoto / Presentador** (`./` o `./?modo=host`, vista por defecto):
  - Vista previa de la frase completa resuelta y conteo de apariciones de cada letra.
  - Botón grande **GIRAR RULETA** (el índice ganador se calcula antes de iniciar la animación para asegurar coincidencia exacta con la aguja).
  - Teclado separado de consonantes (con **Ñ** y soporte de acentos `Á, É, Í, Ó, Ú, Ü`) y compra de vocales (`-$250`).
  - Controles rápidos: **Cambiar Turno**, **Deshacer Última Acción**, **Resolver Panel**, **Siguiente Frase**, ajuste manual de puntajes para 2 a 4 equipos y **Mute / Unmute**.
  - **Editor de Frases** en `localStorage` con 15 frases iniciales en español (refranes mexicanos, cultura general, cine y familia) e importación/exportación JSON.
- **Modo Tablero TV** (`./?modo=tv`):
  - Vista limpia a pantalla completa sin scroll ni menús de edición.
  - Marco con luces tipo marquesina doradas parpadeantes, panel de letras con volteo 3D, ruleta circular en Canvas con física realista y aguja con rebote, marcador inferior y animaciones a pantalla completa para **QUIEBRA**, **PIERDE TURNO**, **COMODÍN** y lluvia de confeti al resolver.
  - Audio sintético con Web Audio API activable mediante el botón discreto **Activar Audio / Pantalla Completa**.

## Estructura del proyecto

```text
├── index.html          # Entrada principal (?modo=host por defecto, ?modo=tv para proyección)
├── assets/
│   └── logo-rueda.png  # Emblema circular principal
├── css/
│   └── styles.css      # Identidad visual, marquesina dorada, volteo 3D y estilos responsivos
└── js/
    ├── main.js         # Enrutador de modo (?modo=tv / ?modo=host)
    ├── state.js        # Estado del juego, reglas en español y cálculo determinista de giro
    ├── phrases.js      # Banco de 15 frases iniciales, CRUD en localStorage y JSON
    ├── audio.js        # Motor de efectos de sonido con Web Audio API
    ├── sync.js         # Sincronización BroadcastChannel + respaldo localStorage
    ├── wheel.js        # Ruleta circular en Canvas con física y rebote de aguja
    ├── confetti.js     # Lluvia de confeti en Canvas al resolver el panel
    ├── tvView.js       # Interfaz Modo Tablero TV
    └── hostView.js     # Interfaz Modo Control Presentador y Editor de Frases
```

## Cómo publicar en GitHub Pages

1. Sube estos archivos a la rama `main` del repositorio `La-Rueda-de-la-Suerte-by-GRN-RUVANTA`.
2. En GitHub, abre **Settings → Pages**.
3. En **Build and deployment → Source**, elige **Deploy from a branch**.
4. Selecciona la rama **`main`** y la carpeta **`/ (root)`**, y haz clic en **Save**.
5. En ~1 minuto tu aplicación estará disponible en:
   - Presentador: `https://<tu-usuario>.github.io/La-Rueda-de-la-Suerte-by-GRN-RUVANTA/`
   - Tablero TV: `https://<tu-usuario>.github.io/La-Rueda-de-la-Suerte-by-GRN-RUVANTA/?modo=tv`

## Uso local en Windows (doble clic)

Si quieres jugar en `localhost` en tu propia computadora (incluso sin internet):

1. Descarga o clona este repositorio en tu PC.
2. Haz doble clic en **`iniciar-windows.bat`**.
3. Se levantará un servidor local en `http://127.0.0.1:8000` (usando Python si está instalado o PowerShell integrado en Windows como respaldo) y se abrirán automáticamente las dos pestañas sincronizadas:
   - **Control Presentador**: `http://127.0.0.1:8000/?modo=host`
   - **Tablero TV**: `http://127.0.0.1:8000/?modo=tv`
4. Arrastra la pestaña del **Tablero TV** a tu pantalla o televisor y pulsa **Activar Audio / Pantalla Completa**. *(No cierres la ventana negra del servidor mientras juegas.)*

## Uso en la noche de juegos (GitHub Pages)

1. Abre la URL principal (Modo Control Presentador) en tu computadora.
2. Haz clic en **📺 Abrir Tablero TV** y arrastra esa pestaña a la pantalla o TV conectada.
3. En la TV, presiona **Activar Audio / Pantalla Completa** una vez para habilitar el sonido y proyectar en pantalla completa.