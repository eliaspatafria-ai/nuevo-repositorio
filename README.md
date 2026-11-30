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
- **Planes y pagos**:
  - **Plan Gratis ($0/mes)**: Hasta 50 productos, búsqueda e IA.
  - **Plan Pro ($3,99/mes)** y **Plan Negocio ($7,99/mes)**: PayPal valida la suscripción directamente en el servidor antes de activar el plan. El Negocio requiere su propio plan configurado en PayPal.
  - Las suscripciones históricas de Paddle siguen teniendo rutas de consulta/cancelación como compatibilidad; el flujo nuevo de compra usa PayPal.

---

## 1. Cómo configurar tu correo como Administrador

1. No escribas tu correo administrador en el código del navegador ni en `vite.config.ts`.
2. Agrega la variable de entorno en tu servidor (**AI Studio → Secrets** o en Render/Cloud Run):
   - **Nombre:** `ADMIN_EMAIL`
   - **Valor:** tu correo exacto de Google.
3. Reinicia el servidor e inicia sesión con ese correo para ver **Panel Admin** en el menú izquierdo.

---

## 2. Configuración de suscripciones PayPal

Configura las siguientes variables únicamente en los secretos privados del servidor (por ejemplo, Render → Environment). Nunca publiques el Client Secret ni lo pongas en variables `VITE_`:

- `PAYPAL_ENV` = `live` para producción o `sandbox` para pruebas.
- `PAYPAL_CLIENT_ID` y `PAYPAL_CLIENT_SECRET` = credenciales de una app PayPal del mismo entorno.
- `PAYPAL_PLAN_ID_PRO` = ID del plan recurrente Pro ($3.99 USD por mes, con un mes de prueba).
- `PAYPAL_PLAN_ID_BUSINESS` = ID del plan Negocio ($7.99 USD por mes, con un mes de prueba).
- `FIREBASE_SERVICE_ACCOUNT_JSON` = JSON minificado de una cuenta de servicio dedicada del proyecto Firebase existente, con el rol Firestore User (`roles/datastore.user`). En Render, es preferible subirlo como Secret File `todostock-service-account.json`; el servidor lo leerá desde `/etc/secrets/todostock-service-account.json`. También se puede indicar otra ruta privada con `FIREBASE_SERVICE_ACCOUNT_FILE`. TodoStock usa la cuenta para guardar suscripciones en `subscriptions/{uid}`, una colección a la que el navegador no puede escribir.

El servidor de Firestore usa credenciales IAM y no las reglas del navegador; esta cuenta puede leer y escribir datos de Firestore del proyecto. Usa una cuenta dedicada, no le des rol Owner/Admin y no copies su clave privada a GitHub, al navegador ni al chat. Guárdala solo en los secretos del servidor. El servidor comprueba que corresponda al mismo proyecto y que Firestore responda; mantiene los pagos desactivados si falta o no funciona el almacenamiento permanente. Si falta el ID de Negocio, ese plan queda deshabilitado. Verifica primero los planes en Sandbox; usa `live` solo cuando credenciales, planes y almacenamiento estén comprobados.

## 3. Compatibilidad de Paddle

No elimines las variables antiguas de Paddle mientras existan suscripciones de ese proveedor que deban consultarse o cancelarse. El checkout nuevo ya no las necesita.

---

## 4. Estado de despliegue en la nube y Google Play

La carpeta `/android` contiene una base **Trusted Web Activity (TWA)**, no un paquete listo para publicar. El dominio y la firma deben configurarse primero:

1. Publica la app web en HTTPS (Render o Cloud Run) con `npm install && npm run build` y `npm start`.
2. Autoriza tu dominio público en **Firebase Console → Authentication → Settings → Authorized domains**.
3. Abre `/android` en **Android Studio**, reemplaza `todostock.onrender.com` en `/android/app/build.gradle` por tu dominio real y genera el `.aab` firmado (**Build → Generate Signed Bundle / APK → Android App Bundle**).
4. Sube el `.aab` desde tu cuenta en [play.google.com/console](https://play.google.com/console) y copia la huella **SHA-256** de firma de app en las variables del servidor (`ANDROID_PACKAGE_NAME=com.todostock.app` y `ANDROID_SHA256_FINGERPRINT`) para habilitar `/.well-known/assetlinks.json`.

## 5. Preparación para todas las tiendas

Consulta [`PUBLICACION_TIENDAS.md`](./PUBLICACION_TIENDAS.md) para ver el estado real de Firebase/nube, pagos, Google Play, App Store, Microsoft Store y Steam, así como los requisitos pendientes del propietario. No se ha generado ni firmado un paquete de producción.
