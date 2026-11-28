# TodoStock: preparación para publicar

Este documento separa lo que ya existe en el proyecto de lo que todavía requiere cuentas, dominio o trabajo técnico. **La app no está publicada ni lista para subir a las tiendas todavía.** No se generaron ni firmaron paquetes de producción.

## La nube

La app ya usa Firebase Authentication con Google y Cloud Firestore. En esta sesión quedó creado el proyecto `todostockplux`, la base `(default)` en Santiago, se habilitó Google como proveedor y se registró `TodoStock Web`. La configuración del SDK ya se copió a `firebase-applet-config.json`. Para que cada persona vea sus datos al iniciar sesión desde Android, iPhone y computadora, todas las versiones deben apuntar al mismo proyecto Firebase y al mismo dominio web.

Antes de abrir el servicio al público:

1. El proyecto Firebase nuevo está creado con la cuenta del dueño; continuar usando ese proyecto.
2. Registrar el dominio HTTPS definitivo en Firebase Authentication y revisar la configuración de OAuth después de desplegar la app.
3. **Completado el 28 de noviembre de 2026:** se publicaron las reglas de seguridad en Firestore, base `(default)`, del proyecto `todostockplux`. Esto activa las reglas de acceso a los datos; no significa que la aplicación ya esté desplegada en un sitio web ni publicada en tiendas. No usar reglas de prueba o abiertas.
4. Desplegar el servidor y la web juntos en un dominio HTTPS estable. Configurar en el servidor todos los secretos necesarios; no enviar API keys privadas, claves de Paddle ni contraseñas dentro de la app.
5. Confirmar una política de privacidad pública, proceso para borrar cuentas/datos y un correo de soporte. La pantalla actual no muestra una opción para eliminar la cuenta; hay que resolverlo antes de abrir registros en las tiendas.
6. Revisar copias de seguridad, límites/costos de Firebase y persistencia del contador de planes. El contador actual se guarda en estado local del servidor; para contar de forma fiable entre reinicios e instancias hay que moverlo a una base compartida.

La configuración Firebase del cliente incluye una clave de identificación web. Esa clave no sustituye reglas de seguridad: la protección real depende de Authentication y Firestore Rules. Los secretos del servidor sí deben permanecer privados.

## Pagos y prueba gratuita

El código actual usa **Paddle Sandbox**. No acepta cobros reales. La pantalla de checkout está preparada para que Paddle muestre métodos disponibles como tarjetas y billeteras según el país, dispositivo y cuenta del vendedor. Para cobrar se necesita aprobar/configurar el vendedor, crear precios y prueba mensual en el entorno real, y configurar claves de producción después de revisar y retirar el bloqueo de Sandbox en el servidor. No publicar precios como si ya cobraran automáticamente.

El deseo de recibir el retiro directamente en PayPal no coincide necesariamente con el flujo de Paddle: Paddle procesa el pago del comprador y paga al vendedor por los métodos de retiro que tenga habilitados en su cuenta. Si se elige PayPal como procesador directo, hace falta implementar y revisar esa integración aparte. No guardar datos de tarjeta en TodoStock.

## Google Play (Android)

- Hay una base Android Trusted Web Activity en `android/`, pero el dominio predeterminado `todostock.onrender.com` y el archivo `android/twa-manifest.json` todavía son valores de ejemplo.
- Requiere dominio HTTPS definitivo, app web publicada, `/.well-known/assetlinks.json` con la huella SHA-256 de la firma de producción, íconos/recursos Android, paquete `.aab` de release firmado y ficha de Play Console.
- Configurar política de privacidad, formulario de Seguridad de datos, clasificación de contenido, contacto de soporte y eliminación de cuenta/datos.
- Las cuentas personales nuevas de Google Play pueden tener que completar una prueba cerrada con 12 testers durante 14 días antes de pedir acceso a producción; confirmar el requisito que muestre tu Play Console.

## App Store (iPhone y iPad)

- Ahora existe una PWA para Safari, pero **no** un proyecto iOS firmado para App Store.
- Hace falta una app iOS nativa/Capacitor o equivalente, un Mac con Xcode para compilar y firmar, cuenta Apple Developer, identificador Bundle, capturas y ficha de App Store Connect.
- Apple puede rechazar una app que solo envuelva el sitio sin suficiente utilidad propia. Las funciones digitales de pago y suscripciones deben cumplir las reglas de Apple; no se debe asumir que el checkout web de Paddle puede reemplazar compras dentro de la app.
- Se necesita probar en iPhone/iPad, entregar una cuenta demo al revisor y completar privacidad, soporte y eliminación de cuenta.

## Microsoft Store (Windows)

- La PWA es la ruta más corta para publicar en Windows; todavía no hay paquete `.msix` de tienda.
- Requiere desplegar primero el sitio HTTPS, revisar el manifiesto y service worker con PWABuilder, reservar el nombre en Microsoft Partner Center y generar el paquete para cargarlo a la tienda.
- Windows también puede instalar la PWA desde Edge sin pasar por la tienda.

## Steam (Windows)

- No hay versión de escritorio ni paquete de Steam en este proyecto. Un acceso web/PWA no crea por sí mismo una publicación de Steam.
- Hace falta definir una app de escritorio (por ejemplo, contenedor Electron/Tauri), probar instalación/actualización, preparar una ficha de Steamworks y cumplir sus requisitos de contenido y revisión. Steam Direct cobra una tarifa por aplicación; revisar el monto vigente en Steamworks antes de iniciar.
- Steam no publica automáticamente una misma app en Microsoft Store. Son envíos y paquetes diferentes.

## Orden recomendado para reducir trabajo y costo

1. Asegurar el proyecto Firebase propio, terminar el dominio/servidor y publicar la PWA.
2. Completar Android y Play Console con el dominio final.
3. Preparar Microsoft Store con PWABuilder cuando el sitio público funcione.
4. Evaluar App Store y Steam por separado: requieren empaquetado, cuentas y revisiones diferentes.

## Datos que solo el propietario puede aportar

- Correo de soporte y titular legal/comercial que aparecerá en las tiendas.
- Dominio y cuenta Firebase/hosting bajo su control.
- Cuentas de Play Console, Apple Developer, Microsoft Partner Center y Steamworks.
- Aceptación de acuerdos, identidad, datos fiscales y bancarios que exija cada tienda o procesador.
- Activos finales de tienda: capturas reales, clasificación de edad, política de privacidad y URL de soporte.

No incluir contraseñas, códigos de verificación ni secretos en este archivo o en el chat.
