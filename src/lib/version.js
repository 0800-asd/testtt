// Versión de la interfaz de CoinSpace que replica esta app.
export const UI_VERSION = '6.36.4';
export const APP_VERSION = '1.0.0';
// Release que se envía a la API de precios de CoinSpace para firmar las peticiones.
export const RELEASE = `coinwallet.ios.ios@${UI_VERSION}`;
export const PRICE_BASE = 'https://price.coin.space/';
// Las monedas se piden siempre con el id "device" de la app original.
export const LOGO_VERSION = UI_VERSION;
// Texto de versión que se muestra en Configuración (aspecto de la app iOS original).
export const PRETTY_VERSION = `v${UI_VERSION}@ios (6fdfcbb)`;
