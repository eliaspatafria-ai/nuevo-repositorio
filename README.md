# TodoStock — Control Profesional de Inventarios (Hogar y Negocio)

TodoStock es una aplicación web instalable (PWA) con integración de Firebase Authentication y Cloud Firestore. También contiene un scaffold Android Trusted Web Activity (TWA), aún pendiente de dominio de producción, firma y publicación.

---

## Qué incluye TodoStock

- **Inventario en la nube (Firebase Auth + Firestore)**:
  - Inicio de sesión con Google y aislamiento estricto de datos por usuario.
  - Espacios (*Mi Hogar*, *Tienda*, *Bodega*), categorías, ubicaciones, marcas, modelos, SKU, fechas de compra/vencimiento/garantía, movimientos y copias de seguridad (CSV / JSON).
  - Instalable como PWA con modo sin conexión.
- **Inteligencia Artificial (con confirmación del usuario)**:
  - Reconocimiento de objetos por fotografía (`/api/ai/analyze-product`) y lectura de etiquetas/facturas (`/api/ai/analyze-document`).
- **Panel de Administración protegido (`ADMIN_EMAIL`)**:
  - Visible y accesible únicamente cuando inicias sesión con el correo verificado configurado en la variable de servidor `ADMIN_EMAIL`.
  - Ese correo recibe el Plan Negocio sin cobro; no se necesita compartir la contraseña ni crear un acceso especial para otros usuarios.
  - Validado en el servidor (`/api/admin/*`) y blindado en `firestore.rules`.
- **Planes y Paddle Billing (Métodos automáticos · Solo Sandbox)**:
  - **Plan Gratis ($0/mes)**: Hasta 50 productos, búsqueda e IA.
  - **Plan Pro ($3,99/mes)** y **Plan Negocio ($7,99/mes)**: Desbloqueados únicamente cuando Paddle Sandbox confirma el pago en el servidor o mediante webhook verificado (o cuando el administrador asigna el plan).
  - Bloqueado estrictamente a **Paddle Sandbox** (`https://sandbox-api.paddle.com`): rechaza credenciales de producción (`pdl_live_` / `live_` / `PADDLE_ENV=live`) y mantiene los pagos desactivados hasta configurar las variables de prueba.

---

## 1. Cómo configurar tu correo como Administrador

1. No escribas tu correo administrador en el código del navegador ni en `vite.config.ts`.
2. Agrega la variable de entorno en tu servidor (**AI Studio → Secrets** o en Render/Cloud Run):
   - **Nombre:** `ADMIN_EMAIL`
   - **Valor:** tu correo exacto de Google.
3. Reinicia el servidor e inicia sesión con ese correo para ver **Panel Admin** en el menú izquierdo.

---

## 2. Cómo configurar Paddle Sandbox (métodos de pago automáticos)

1. Crea una cuenta de pruebas en [sandbox-vendors.paddle.com](https://sandbox-vendors.paddle.com).
2. En **Catalog → Products**, crea dos productos recurrentes mensuales en Sandbox con **1 mes de prueba gratis (Trial period: 1 month)** y copia sus **Price ID** (`pri_...`):
   - **TodoStock Plan Pro**: `$3.99 USD / mes` · Trial period: `1 month` → copia su `pri_...`
   - **TodoStock Plan Negocio**: `$7.99 USD / mes` · Trial period: `1 month` → copia su `pri_...`
3. En **Developer tools → Authentication**:
   - Crea o copia tu **API Key de Sandbox** (`pdl_sdbx_apikey_...`).
   - Crea o copia tu **Client-side token de Sandbox** (`test_...`).
4. En **Developer tools → Notifications**, crea un destino apuntando a `https://TU-DOMINIO/api/billing/webhook/paddle` y copia el **Secret key** (`pdl_ntfset_...`).
5. En **Secrets / Variables de entorno** del servidor, agrega:
   - `PADDLE_ENV` = `sandbox`
   - `PADDLE_API_KEY` = tu API Key de Sandbox (`pdl_sdbx_...`)
   - `PADDLE_WEBHOOK_SECRET` = tu Secret de notificación (`pdl_ntfset_...`)
   - `PADDLE_PRICE_ID_PRO` = `pri_...` del Plan Pro ($3,99)
   - `PADDLE_PRICE_ID_BUSINESS` = `pri_...` del Plan Negocio ($7,99)
   - `PADDLE_CLIENT_TOKEN` = tu Client-side token (`test_...`)
6. Reinicia el servidor. TodoStock rechazará cualquier credencial de producción y solo permitirá pagos simulados en Paddle Sandbox.

---

## 3. Estado de despliegue en la nube y Google Play

La carpeta `/android` contiene una base **Trusted Web Activity (TWA)**, no un paquete listo para publicar. El dominio y la firma deben configurarse primero:

1. Publica la app web en HTTPS (Render o Cloud Run) con `npm install && npm run build` y `npm start`.
2. Autoriza tu dominio público en **Firebase Console → Authentication → Settings → Authorized domains**.
3. Abre `/android` en **Android Studio**, reemplaza `todostock.onrender.com` en `/android/app/build.gradle` por tu dominio real y genera el `.aab` firmado (**Build → Generate Signed Bundle / APK → Android App Bundle**).
4. Sube el `.aab` desde tu cuenta en [play.google.com/console](https://play.google.com/console) y copia la huella **SHA-256** de firma de app en las variables del servidor (`ANDROID_PACKAGE_NAME=com.todostock.app` y `ANDROID_SHA256_FINGERPRINT`) para habilitar `/.well-known/assetlinks.json`.

## 4. Preparación para todas las tiendas

Consulta [`PUBLICACION_TIENDAS.md`](./PUBLICACION_TIENDAS.md) para ver el estado real de Firebase/nube, pagos, Google Play, App Store, Microsoft Store y Steam, así como los requisitos pendientes del propietario. No se ha generado ni firmado un paquete de producción.
