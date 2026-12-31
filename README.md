# La Rueda de la Suerte: Familia Vázquez López · Edición 2027 (Especial Hermanos Vázquez)

Aplicación web interactiva en español diseñada para proyectarse en una **TV de 55 pulgadas** mientras el presentador controla todo en vivo desde otra pestaña (100% compatible con rutas relativas en **GitHub Pages** y ejecución offline en Windows con **`iniciar-windows.bat`**).

## Novedades de la Edición TV Show (55")

- **5 Familias Precargadas (y soporte de 2 a 6 familias)**:
  - **Familia Ortega Vázquez**
  - **Familia Hernández Vázquez**
  - **Familia Vázquez Morales**
  - **Familia Vázquez Álvarez**
  - **Familia Santos Vázquez**
- **100% en Puntos (`pts`)**: todos los gajos de la ruleta, compra de vocales (`250 pts`), comodines (`500 pts`) y marcadores usan puntos sin símbolos de dinero.
- **3 Pantallas Sincronizadas en la TV** controlables con 1 clic desde el Presentador:
  1. **🎬 Video Intro del Show (`Rueda_Intro.mp4`)**: video oficial en 1080p a pantalla completa con audio original, transición automática al tablero al terminar, modo fondo animado con el logotipo circular, las 5 familias y créditos oficiales, más botón **🎬 Reproducir Video Intro** en el Presentador.
  2. **📖 Reglas Oficiales en TV**: 4 tarjetas gigantes legibles a distancia con cómo se juega, compra de vocales (`250 pts`), tiempos (`10 segundos`) y penalizaciones (**QUIEBRA**, **PIERDE TURNO**, **COMODÍN**).
  3. **🎮 Tablero en Vivo optimizado para 55"**: letras extra grandes de alto contraste, ruleta con números gigantes, marcador inferior diseñado para las 5 familias y reloj circular flotante de 10 segundos.
- **Sonido Realista tipo Programa de TV (Web Audio API)**: compresor de broadcast y reverberación de escenario para clics físicos de lengüeta sobre clavija, campanas cristalinas, chicharra clásica de TV, silbato + trombón de QUIEBRA, arpa de COMODÍN, fanfarria Big-Band de victoria, aplausos estéreo de público, redoble de tarola y reloj de tensión.

## Uso local en Windows (doble clic)

1. Descarga o clona este repositorio en tu PC.
2. Haz doble clic en **`iniciar-windows.bat`**.
3. Se abrirán automáticamente las dos pestañas sincronizadas (`?modo=host` y `?modo=tv`) en `http://127.0.0.1:8000`.
4. Arrastra la pestaña **Tablero TV** a tu televisor de 55", pulsa **Activar Audio TV y Pantalla Completa** en la pantalla de Intro y dirige todo desde el Estudio Presentador.

## Publicación en GitHub Pages

1. Fusiona los cambios en `main`.
2. En GitHub abre **Settings → Pages** → **Deploy from a branch** → rama **`main`** → carpeta **`/ (root)`** → **Save**.
3. Abre `https://<tu-usuario>.github.io/La-Rueda-de-la-Suerte-by-GRN-RUVANTA/` (Presentador) y `.../?modo=tv` (Tablero TV).

## Créditos y Derechos

© 2027 Grupo Ruvanta de Negocios Digitales (GRN RUVANTA®). Todos los derechos reservados.

Concepto y producción de **RTS | Rubs TV Shows**, en colaboración estratégica con **RDS | Rubs Digital Studio**.