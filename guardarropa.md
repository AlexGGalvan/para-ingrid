# Guardarropa de fin de año

Las migraciones `guardarropa_y_cena_fin_de_ano` y `pedidos_del_tianguis_sin_cuenta` se aplicaron al proyecto que usa Recuerdos. El archivo `supabase-guardarropa-setup.sql` instala el esquema completo una vez en un proyecto nuevo. La función `supabase/functions/tianguis/index.ts` se despliega en Supabase con el nombre `tianguis` y `verify_jwt = false`.

## Acceso

La página funciona sin cuentas. Cualquiera con el enlace puede enviar una referencia para un peluche. Los visitantes no tienen acceso directo a la tabla de pedidos ni al almacenamiento privado. La función recibe el archivo y registra el pedido en Supabase. La clave de servidor se obtiene exclusivamente del entorno de la función.

El catálogo de peluches y prendas es público. La tabla `wardrobe_members` se mantiene para las funciones de administración y usos futuros. La galería de Recuerdos conserva su configuración independiente.

## Conjuntos

- Cada fila de `wardrobe_plushies` tiene una imagen base. Cada fila de `wardrobe_garments` corresponde a un peluche y una categoría. Las rutas se resuelven desde la raíz del proyecto para respetar el prefijo `/para-ingrid/`.
- Hay ocho conjuntos completos, uno de gala y uno de invierno por peluche. Al elegir `conjunto`, esa imagen sustituye a la base. Las prendas individuales se pueden solicitar como referencia. Todavía no se pueden mezclar partes de distintos conjuntos.
- `wardrobe_outfits` guarda los conjuntos de cada usuario. Solo puede haber uno con `worn = true` por peluche. `wardrobe_items` impide mezclar prendas de distintos peluches y usar una pieza superior o inferior sobre un conjunto completo. Se admiten accesorios y calzado.
- `wardrobe_dinners` conserva una cena por usuario, las listas de identificadores de decoraciones y platos, y la fase de la celebración. `wardrobe_seats` asigna cuatro lugares sin duplicar peluches.

## Pedidos del tianguis

1. «Hacer pedido» envía la foto y los detalles directamente desde el armario. La confirmación se muestra al recibir el identificador del pedido. Los reintentos conservan el mismo identificador. No se hacen compras reales.
2. El navegador genera un identificador aleatorio y lo conserva en el almacenamiento local. La función almacena su resumen SHA-256 y solo devuelve el estado, el peluche y la categoría de los últimos 100 pedidos asociados. Si se borran los datos del navegador o se cambia de dispositivo, se pierde el acceso al historial anterior. La función limita los envíos a 12 pedidos por navegador y 30 en total durante una hora.
3. Para revisar las referencias, entra al panel de Supabase y consulta `public.wardrobe_orders`. Usa el valor de `image_path` para abrir el archivo en el bucket privado `wardrobe-requests`. Las imágenes del tianguis se guardan bajo `tianguis/<UUID de pedido>.<extensión>`. Las instrucciones admiten hasta 500 caracteres.
4. Los estados previstos son `recibido`, `preparando`, `en_camino` y `entregado`. Para entregar, asigna `garment_id` y `status = 'entregado'` en la misma actualización. La base comprueba el peluche y la categoría. Publica solo la ilustración final aprobada.

## Probador

`guardarropa.html` es una página estática con rutas relativas. En `index.html`, «Ir al Armario» abre el vestidor desde la sala navideña. «Volver a la sala» regresa al árbol. Ambos enlaces funcionan desde los archivos locales y bajo `/para-ingrid/` en HTTPS.

Al tocar un peluche se abre su armario. El probador usa los recursos locales de gala e invierno y permite añadir un moño, una estrella o una flor. Al guardar el conjunto, se conservan el adorno, su tamaño y posición y el accesorio personal en el navegador y en Supabase. Las ilustraciones deben publicarse junto con el HTML, el CSS y el JS para que se vean en GitHub Pages.

Ingrid tiene una pulsera de corazones ajustada a cada conjunto y Alejandro un sombrero vaquero. Cada accesorio se puede poner y quitar con el interruptor junto a «Accesorios». Se combina con los adornos móviles y se guarda en el mismo navegador con «Guardar conjunto». «Restablecer» quita todos los accesorios.

En «Pedir una prenda con foto» se admite una referencia JPG, PNG o WebP de hasta 8 MiB. La imagen no se viste automáticamente. «Guardar borrador» conserva los datos en IndexedDB, en el perfil de navegador actual. Cualquier persona que lo use puede abrirlos en «Mis pedidos». Ahí se pueden volver a editar o eliminar. Borrar los datos del navegador elimina también los borradores.

El envío guarda automáticamente un borrador local y lo elimina al confirmar el pedido.

## Consultar la cena y los conjuntos

En el editor de tablas de Supabase, abre la vista `public.nochevieja`. Cada fila resume un navegador. Las columnas de los peluches muestran su último conjunto guardado. La columna `cena` muestra lo que sigue en la barra, y `antojos` reúne los pedidos de ingredientes, del más nuevo al más antiguo. Si un campo está vacío todavía no hay una elección guardada. La tabla `public.elecciones` incluye las coordenadas y el tamaño del adorno. En `public.antojos` se puede consultar la hora de cada mensaje.

El armario y la cocina usan `nochevieja.js` y la misma clave por navegador que Tianguis. La función `nochevieja` valida los datos y permite recuperar exclusivamente las elecciones asociadas a la clave recibida. Cada navegador tiene su propio identificador, que no acredita quién está usando la página. Si se borran los datos del sitio, la siguiente elección comienza otra fila. No se envían pruebas de ropa sin guardar ni el texto de un antojo antes de pulsar «Enviar a Alejandro».

Los cambios de menú y los conjuntos se vuelven a intentar al recuperar la conexión o al volver al armario o a la cocina si hay almacenamiento local disponible. Cuando el envío de un antojo falla, se conserva el texto en el formulario abierto para que se pueda reintentar. El formulario no hace compras ni envía notificaciones externas.

En el proyecto actual ya están instalados el esquema de `supabase-nochevieja-setup.sql` y la función `supabase/functions/nochevieja/index.ts`. En un nuevo proyecto, instala el esquema una sola vez y despliega la función con `verify_jwt = false` para la clave de invitado. Mantén las claves de servidor solo en el entorno de Supabase.
