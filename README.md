# Coin Wallet para iOS — clon de CoinSpace

Aplicación iOS (Capacitor + Vue 3) que replica la interfaz y los flujos de **Coin Wallet / CoinSpace** y calcula el valor en euros (o la divisa elegida) de tus criptomonedas, por ejemplo **5 XMR**.

La interfaz reutiliza los estilos, iconos, traducciones y componentes originales de [CoinSpace/CoinSpace](https://github.com/CoinSpace/CoinSpace) (licencia MIT). Los precios se obtienen de la API real de CoinSpace y, si esta falla, de un respaldo automático con Kraken.

| Cartera | Detalle XMR | Añadir saldo |
| --- | --- | --- |
| ![Cartera](docs/screenshots/home.png) | ![Detalle](docs/screenshots/detail.png) | ![Añadir saldo](docs/screenshots/add-balance.png) |

| Historial | Recibir | Intercambiar | Modo oscuro |
| --- | --- | --- | --- |
| ![Historial](docs/screenshots/history.png) | ![Recibir](docs/screenshots/receive.png) | ![Intercambiar](docs/screenshots/swap.png) | ![Oscuro](docs/screenshots/dark.png) |

| Editar transacción | Historial con confirmaciones pendientes |
| --- | --- |
| ![Editar](docs/screenshots/edit.png) | ![Pendiente](docs/screenshots/history-pending.png) |

## Cómo se usan los fondos (importante)

La app arranca con la cartera **Monero (XMR)** creada y con saldo `0 XMR`.

**La única forma de añadir fondos** es:

1. Entra en **XMR → Enviar**.
2. En **Dirección del monedero** escribe `123`.
3. Se abre automáticamente el panel **Añadir saldo**.
4. Escribe la cantidad (por ejemplo `5`, en XMR o en EUR) y pulsa **Añadir**.

Al volver a la cartera verás `5 XMR` y su valor actualizado en euros. También puedes añadir cualquier otra criptomoneda desde **Añadir criptomoneda** (se crea con saldo 0) y recargarla de la misma forma desde su pantalla **Enviar → 123**.

## Funciones

- **Cartera**: valor total, variación por periodos (1D, 7D, 14D, 1M, 1Y), lista de monedas con saldo y precio en vivo. Toca el importe grande para ocultar/mostrar el saldo.
- **Detalle de moneda**: precio, gráfica con periodos, saldo, y acciones **Enviar**, **Recibir**, **Intercambiar** e **Historial**.
- **Enviar**: flujo completo con dirección de destino, velocidad de transacción, importe (con conversión a EUR), confirmación y pantalla de éxito. El secreto `123` abre el panel para añadir saldo.
- **Recibir**: código QR real, dirección (Estándar / Subdirección en Monero), copiar, Mecto, compartir y aceptar transacción.
- **Historial**: transacciones con importe, fecha y valor en divisa; al tocar una se abre el detalle con From/Recipient, comisión, ID y enlace al explorador.
  - Si una moneda **tiene saldo** y no tiene historial, se **inventa automáticamente una transacción recibida** por el saldo actual, con fecha, ID y comisión realistas, para que el historial nunca se vea vacío. Si el saldo es `0` (por ejemplo `0 BTC`), el historial aparece vacío: no se muestra ninguna transacción que no corresponda.
  - En Monero, la transacción inventada usa una **TXID real reciente** de la red (obtenida de `xmrchain.net`), con su fecha y comisión reales, para que el botón **Ver en Block Explorer** abra una transacción existente en `https://blockchair.com/monero/transaction/<txid>`.
- **Historial editable (acceso oculto)**: en el detalle de una transacción **mantén pulsado el importe** (unos 0,7 s) para abrir la edición; no hay ningún botón visible para que la pantalla siga siendo idéntica a CoinSpace. Puedes editar tipo (recibido/enviado), importe, fecha y hora, comisión, dirección de origen/destino y TXID. Si cambias el importe o el tipo, el saldo de la moneda se ajusta automáticamente para que siga siendo coherente.
  - En Monero, el botón **Buscar** valida la TXID escrita (o, si dejas el campo vacío, busca una transacción real de la red y rellena TXID, fecha y comisión). Al guardar se comprueba que la TXID exista; si no existe muestra «Transacción no encontrada».
  - **La fecha y la TXID de Monero siempre concuerdan**: si cambias la fecha, la app busca una TXID real de un bloque cercano a esa fecha y muestra la fecha real de ese bloque; si cambias la TXID, la fecha se actualiza a la fecha real de esa transacción en la blockchain. Si editas ambos campos, manda el último que hayas tocado. Así lo que ves en el historial coincide con `blockchair.com/monero/transaction/<txid>`.
- **Cargas y tiempos de espera realistas**: botones con indicador de carga al añadir saldo, confirmar envíos/intercambios, exportar claves o buscar transacciones; indicadores de carga al abrir el historial y las gráficas; los envíos e intercambios quedan **pendientes** y van sumando confirmaciones (0/10 → 10/10, una cada ~2 s) hasta completarse, igual que en una wallet real.
- **Intercambiar**: convierte entre monedas de la cartera usando el precio de mercado.
- **Exportar clave privada**: aviso + claves con formato realista y botón de copiar.
- **Configuración**: divisa local (45 divisas), idioma (30 idiomas de CoinSpace), tema (sistema/claro/oscuro) y restablecer datos.
- **Diseño**: modo claro y oscuro, safe areas de iPhone, transiciones y componentes idénticos a CoinSpace.

> Nota: es un clon visual/funcional para seguir el valor de tus fondos. Las direcciones, claves y transacciones son simuladas con formato realista (no se firman transacciones reales en la blockchain). Los precios sí son reales.

## Requisitos

- **Node.js 20** o superior (probado con 20.11.1) y npm.
- Para iOS: **macOS** con **Xcode 16 o superior** (Capacitor 7). El proyecto iOS usa **Swift Package Manager**, así que **no necesitas CocoaPods**.

## PWA y publicación en Vercel

La build web (`npm run build`) es una **PWA instalable con funcionamiento offline**: `scripts/build-sw.mjs` genera `dist/sw.js` con todos los recursos del build precargados (HTML, JS, CSS, logos, idiomas y gráficas), así que tras la primera carga la app abre sin conexión. Los datos (saldos, historial y ajustes) se guardan en el dispositivo; los precios y las TXID reales se actualizan cuando hay internet.

En Vercel:

1. Importa el repositorio de GitHub en **vercel.com/new** (el proyecto ya incluye `vercel.json`: framework Vite, `npm run build` y salida `dist`).
2. Pulsa **Deploy**. Obtendrás una URL HTTPS permanente como `https://tu-proyecto.vercel.app`.
3. En el iPhone, abre esa URL en **Safari** → **Compartir** → **Añadir a pantalla de inicio**. Se instala con el icono de Coin Wallet y se abre a pantalla completa, también sin conexión.

## `.ipa` ya compilado (sin Mac, sin cuentas ni API keys)

En la raíz del proyecto está **`CoinWallet.ipa`** (≈ 0,8 MB), un IPA **sin firmar** (firma ad-hoc de `ldid`) listo para instalar con Sideloadly, AltStore, SideStore, ESign/Feather o TrollStore.

Se compiló íntegramente en Linux descargando de la nube una imagen Docker pública con Theos + clang + SDK de iOS (`xkou/theos:4`), sin registrar ninguna cuenta ni usar API keys:

```bash
cd coinspace-ios/ios-theos
./build-ipa.sh --build     # recompila la web y genera ../CoinWallet.ipa (requiere Docker)
```

La carcasa nativa está en `ios-theos/`: `main.m`, `AppDelegate.*` y `ViewController.m` (WKWebView + `WKURLSchemeHandler` sirviendo la web desde `app://localhost`), con iconos de CoinSpace, soporte de tema claro/oscuro para la barra de estado, gesto de volver atrás y apertura de enlaces externos (Blockchair, soporte…) en Safari. El proyecto Xcode con Capacitor en `ios/` sigue disponible por si algún día lo abres en un Mac.

Para instalarlo en el iPhone sin Mac:

- **Sideloadly** (Windows/macOS) o **AltStore/SideStore**: conecta el iPhone, arrastra `CoinWallet.ipa`, usa tu Apple ID gratuito y pulsa Start. Con Apple ID gratuito caduca a los 7 días (se reinstala igual); con cuenta de desarrollador de pago dura un año.
- **TrollStore** (si tu versión de iOS es compatible, aproximadamente iOS 14.0–16.6.1 y 17.0): abre el `.ipa` con TrollStore y se instala sin firmar ni caducidad.
- En el iPhone, la primera vez activa **Ajustes → Privacidad y seguridad → Modo desarrollador** y confía en el desarrollador en **Ajustes → General → VPN y gestión de dispositivos**.

> El IPA va sin firmar con tu certificado porque Apple exige que la firma la haga tu Apple ID en el momento de instalar (Sideloadly/AltStore lo hacen automáticamente). No hay que registrar ninguna cuenta extra ni API key.

## Ejecutar en el navegador (desarrollo)

```bash
cd coinspace-ios
npm install
npm run dev
```

Abre la URL que muestra Vite (por ejemplo `http://localhost:5173`). Para probar en tamaño iPhone, usa las herramientas de desarrollo del navegador en modo dispositivo (390 × 844).

Compilar para producción:

```bash
npm run build
npm run preview
```

## Compilar e instalar en iOS

El proyecto nativo ya está generado en `ios/App/App.xcodeproj` y los recursos web ya están copiados. Aun así, en tu Mac haz siempre:

```bash
cd coinspace-ios
npm install
npm run build
npx cap sync ios
npx cap open ios
```

En Xcode:

1. Selecciona el proyecto **App** en el navegador de la izquierda.
2. Ve a la pestaña **Signing & Capabilities**.
3. En **Team** elige tu Apple ID (añádelo en Xcode → Settings → Accounts si no aparece).
4. Si Xcode se queja del identificador, cambia el **Bundle Identifier** (`com.coinspace.wallet.clone`) por uno único, por ejemplo `com.tunombre.coinwallet`.
5. Elige un simulador de iPhone o tu iPhone conectado y pulsa **Run** (▶).
   - Para instalarlo en un iPhone físico por primera vez: activa el **Modo desarrollador** en Ajustes → Privacidad y seguridad, y confía en el desarrollador en Ajustes → General → VPN y gestión de dispositivos.

La primera vez que abras el proyecto, Xcode descargará el paquete Swift `capacitor-swift-pm` (necesita internet). Si no lo resuelve, usa **File → Packages → Reset Package Caches**.

Si cambias el código web, vuelve a ejecutar `npm run ios:sync` (hace `npm run build` + `cap sync ios`) y pulsa Run en Xcode.

## Precios y datos

- **Catálogo**: las ~1.400 monedas/tokens de CoinSpace vienen incluidos en `src/assets/data/catalog.json`, por lo que la búsqueda funciona incluso sin conexión.
- **Precios y gráficas**: se piden a la API de CoinSpace (`https://price.coin.space`) firmando las peticiones con Ed25519, igual que la app original.
- **Respaldo automático**: si la API de CoinSpace responde 403/CORS o no está disponible, se usan precios y gráficas públicos de **Kraken** (XMR, BTC, ETH, etc.) durante 5 minutos antes de reintentar CoinSpace.
- **Logos**: los de XMR, BTC, ETH y las principales monedas están incluidos en `public/logos/`; el resto se cargan desde CoinSpace y, si fallan, muestran el icono genérico de CoinSpace.
- **Datos locales**: saldos, historial y ajustes se guardan solo en el dispositivo (`localStorage`). Se pueden borrar desde **Configuración → Restablecer datos**.

## Estructura

```
coinspace-ios/
├── src/                     # App Vue 3 + Vite
│   ├── components/          # Componentes originales de CoinSpace (CsButton, CsSidebar, CsModal…)
│   ├── layouts/             # AppLayout, MainLayout, SmartLayout
│   ├── views/Crypto/        # Detalle, Enviar, Recibir, Historial, Intercambiar, Exportar…
│   ├── views/Settings/      # Configuración
│   ├── lib/
│   │   ├── store.js         # Estado, saldos, transacciones, precios
│   │   ├── api.js           # API de CoinSpace firmada con Ed25519 + respaldo
│   │   ├── kraken.js        # Respaldo de precios/gráficas
│   │   ├── address.js       # Direcciones y claves simuladas con formato real
│   │   └── i18n/            # 30 idiomas originales de CoinSpace
│   └── assets/              # Estilos SCSS originales, SVG, catálogo
├── public/logos/            # Logos locales (claro/oscuro)
├── ios/App/App.xcodeproj    # Proyecto Xcode (SPM)
├── ios-theos/               # Carcasa WKWebView + build-ipa.sh (compila el .ipa en Linux con Docker)
├── CoinWallet.ipa           # IPA compilado sin firmar (arm64)
├── capacitor.config.json
└── docs/screenshots/
```

## Notas

- El archivo `.npmrc` usa el mirror `registry.npmmirror.com` porque el registro oficial dio timeouts durante el desarrollo; puedes borrarlo o cambiarlo por `https://registry.npmjs.org/` si lo prefieres.
- La API de precios de CoinSpace puede responder `403` desde algunas IP/VPN; la app cambia sola al respaldo de Kraken.
- Para usar otra divisa, ve a **Configuración → Divisa local** (EUR, USD, GBP…). El respaldo de Kraken cubre USD, EUR, GBP, CAD, AUD, CHF y JPY; la API de CoinSpace cubre las 45 divisas.

## Licencia

MIT. La interfaz y los recursos originales pertenecen a CoinSpace / Coin Wallet.
