# Corazón Pesebre

Portal solidario de subastas de libros para financiar la entrega de nacatamales. Next.js 16, React 19 y Firebase (Firestore, Authentication, Storage, App Check y Cloud Functions de segunda generación).

## Estado de la entrega

La vista publicada es una **demostración**, porque aún no existe un proyecto Firebase del organizador. Los libros, montos y fechas iniciales son ejemplos. Sin variables de Firebase, las modificaciones se guardan solo en `sessionStorage` en esa pestaña; los datos personales del formulario no se guardan. La demostración no registra compromisos reales ni recibe pagos. Al configurar Firebase, se retiran automáticamente los ejemplos y se utiliza la colección real, inicialmente vacía.

## Desarrollo

Requisitos: Node.js 22 y npm.

```sh
npm ci
cd functions
npm ci
cd ..
npm run dev
```

Portal: `http://localhost:3000/`. Administración: `/admin/`.

```sh
npm test
npm run check
npm run build
```

`npm run build` exporta la interfaz a `out/`. El backend se ejecuta en Cloud Functions de Firebase, por lo que no depende de un servidor de Next.js. La exportación puede publicarse en Firebase Hosting o en un alojamiento estático.

## Activar el proyecto real de Firebase

1. Crea un proyecto en [Firebase Console](https://console.firebase.google.com/), registra una app web y habilita Firestore y Storage. Cloud Functions y Storage pueden requerir habilitar facturación en el proyecto: revisa las condiciones de Firebase antes de activarla.
2. En Authentication habilita **Anónimo** para participantes y **Correo electrónico/contraseña** para el equipo administrador. El acceso anónimo se realiza internamente; los participantes no tienen pantalla de acceso. Agrega el dominio del portal en los dominios autorizados.
3. Copia `.env.example` a `.env.local` y completa la configuración pública de tu app web. No incluyas claves privadas de cuentas de servicio en variables `NEXT_PUBLIC_*` ni en el repositorio.
4. Registra la app en App Check con reCAPTCHA v3 y agrega el dominio de publicación. Completa `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`. Las dos funciones exigen App Check. No desactives esa protección para publicar. Para desarrollo local con servicios reales, usa el mecanismo oficial de tokens de depuración de Firebase App Check.
5. Instala la CLI oficial: `npm install -g firebase-tools`. Ejecuta `firebase login` y `firebase use --add` en este directorio para seleccionar el proyecto.
6. Instala las dependencias dentro de la carpeta `functions` con `npm ci` y vuelve a la raíz. Despliega `firebase deploy --only firestore:rules,storage,functions`.
7. Crea una cuenta de administrador desde Authentication. Con credenciales de administración de ese proyecto configuradas mediante Application Default Credentials, ejecuta `node functions/scripts/set-admin.mjs correo-del-administrador`. La cuenta ya debe existir. La herramienta conserva otros atributos y añade el atributo `admin: true`. No hay contraseñas predeterminadas. Inicia sesión de nuevo para obtener el permiso.
8. Ejecuta `npm run build` después de completar las variables. Publica con `firebase deploy --only hosting`, o vuelve a publicar `out/` en el alojamiento elegido. Las variables públicas se incorporan al compilar; cambiarlas requiere otra compilación.
9. En `/admin/`, carga los libros reales con portada y reseña, precio inicial, incremento, fecha de cierre y estado **Publicar subasta**. Los cierres del panel se interpretan en hora de Honduras (UTC−6).

Si se cambia la región, modifica `options.region` en `functions/index.mjs` y `NEXT_PUBLIC_FUNCTIONS_REGION` antes de volver a desplegar.

## Cómo se gestionan las pujas

- El formulario solicita únicamente nombre, correo, identidad sin guiones (13 dígitos), celular y monto en lempiras.
- Se normaliza el correo a minúsculas. El registro se vincula a la pareja exacta correo + identidad. Índices privados impiden asociar un correo o una identidad ya registrados a otra pareja. Para corregir esos datos vinculantes, el equipo debe verificar al participante y actualizar su registro e índices de forma coordinada; no existe un restablecimiento automático.
- No se devuelve información personal al introducir correo o identidad. La pareja identifica el registro, pero **no verifica la titularidad** del correo ni de la identidad. Conocer ambos permitiría enviar una puja vinculada a ese registro. Si se necesita verificar titularidad, haría falta añadir verificación de correo u otro mecanismo.
- Se mantiene una oferta vigente por participante y libro en `bids`, actualizada en cada nueva puja. `bidCount` cuenta pujas aceptadas, incluyendo aumentos del mismo participante. No representa personas únicas.
- Firestore ejecuta cada puja en una transacción: comprueba fecha, estado, pareja y oferta mínima, y actualiza el importe público sin permitir que ofertas simultáneas lo reduzcan.
- Las funciones limitan a 10 pujas aceptadas por minuto por sesión anónima y dirección IP. App Check protege la entrada. Los límites por IP pueden compartirse entre participantes que utilicen la misma red.
- Los perfiles, ofertas identificadas e índices son privados. Solo la administración puede consultar perfiles y ofertas; ningún cliente puede modificar los importes directamente. Los libros son documentos públicos, incluidos los borradores, que la interfaz oculta. No guardes información privada en una ficha o reseña.
- La administración muestra el contacto más reciente del perfil y la última oferta por libro. Los datos se deben tratar únicamente para gestionar la campaña. Los índices privados no deben publicarse ni exportarse con las fichas.
- La oferta ganadora es la más alta cuando termina el plazo o el administrador cierra la subasta. Los pagos y entregas se coordinan manualmente. El portal no procesa cobros ni envía correos o mensajes automáticos.
- Las cifras son ofertas comprometidas, no fondos cobrados. No se estima cuántos nacatamales equivalen a las ofertas porque no se ha definido su costo.

## Operación y contenido

Reemplaza los ejemplos con libros disponibles, confirma los plazos, el equipo de contacto y los acuerdos de entrega antes de abrir la campaña. La sección de privacidad puede adaptarse con un canal real de contacto del organizador. Define una política de conservación y elimina los datos personales e índices cuando ya no sean necesarios para gestionar la campaña. Puedes habilitar TTL sobre `rateLimits.expiresAt` para limpiar los contadores antiguos.

Las portadas admiten JPG, PNG o WebP hasta 5 MB. Se ofrecen diseños tipográficos alternativos cuando no se carga una imagen; no representan portadas editoriales oficiales. No se permite ocultar como borrador un libro con pujas: utiliza **Cerrar subasta** para conservar su ficha visible. La oferta inicial queda bloqueada después de la primera puja.

La música utiliza el video de YouTube indicado por el organizador y solo se carga cuando se pulsa el control. Puede requerir pulsar reproducir dentro del reproductor según el dispositivo y la disponibilidad del video. Se conserva visible el reproductor de YouTube y se descarga al pausar; no se hospeda ni descarga el audio.

## Validación realizada

- Compilación estática de producción y comprobación de TypeScript.
- Pruebas automatizadas de validación de identidad, montos, cierre, incrementos y vinculación correo/identidad.
- Revisión en navegador del catálogo, filtros, puja de ejemplo, confirmación, panel y creación de libro; vista móvil de 390 px.
- Las funciones, reglas y acceso administrativo real requieren una comprobación de integración después de conectar el proyecto Firebase. No se han desplegado ni probado contra un proyecto real.

Referencias de implementación: [exportación estática de Next.js](https://nextjs.org/docs/app/guides/static-exports), [funciones invocables de Firebase](https://firebase.google.com/docs/functions/callable), [App Check para funciones](https://firebase.google.com/docs/app-check/cloud-functions).
