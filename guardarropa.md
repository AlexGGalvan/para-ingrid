# Guardarropa de fin de año

Las migraciones `guardarropa_y_cena_fin_de_ano` y `pedidos_del_tianguis_sin_cuenta` se aplicaron al proyecto que usa Recuerdos. El archivo `supabase-guardarropa-setup.sql` instala el esquema completo una vez en un proyecto nuevo. La función `supabase/functions/tianguis/index.ts` se despliega en Supabase con el nombre `tianguis` y `verify_jwt = false`.

## Acceso

La página funciona sin cuentas. Cualquiera con el enlace puede enviar una referencia para un peluche. Los visitantes no tienen acceso directo a la tabla de pedidos ni al almacenamiento privado. La función recibe el archivo y registra el pedido en Supabase. La clave de servidor se obtiene exclusivamente del entorno de la función.

El catálogo de peluches y prendas es público. La tabla `wardrobe_members` se mantiene para las funciones de administración y usos futuros. La galería de Recuerdos conserva su configuración independiente.

## Conjuntos

- Cada fila de `wardrobe_plushies` tiene una imagen base. Cada fila de `wardrobe_garments` corresponde a un peluche y una categoría. Las rutas se resuelven desde la raíz del proyecto para respetar el prefijo `/para-ingrid/`.
- Hay once conjuntos completos. Los cuatro peluches tienen opciones de gala e invierno. Ingrid también tiene «Flores de zafiro», Ethan «Cuadritos de invierno» y Alejandro «Royal Blue» (Celeste). Al elegir `conjunto`, esa imagen sustituye a la base. Las prendas individuales se pueden solicitar como referencia. Todavía no se pueden mezclar partes de distintos conjuntos.
- `wardrobe_outfits` guarda los conjuntos de cada usuario. Solo puede haber uno con `worn = true` por peluche. `wardrobe_items` impide mezclar prendas de distintos peluches y usar una pieza superior o inferior sobre un conjunto completo. Se admiten accesorios y calzado.
- `wardrobe_dinners` conserva una cena por usuario, las listas de identificadores de decoraciones y platos, y la fase de la celebración. `wardrobe_seats` asigna cuatro lugares sin duplicar peluches.

## El cuarto

En la sala, «Cuarto» abre `cuarto.html`. Ethan tiene una cuna entre las camas de Ingrid y Alejandro. En una instalación nueva, aplica `supabase-cuarto-setup.sql` una vez después de instalar la casa compartida. La tabla `cuarto_peluches` contiene tres filas fijas. Cualquier visitante con el enlace puede leer y cambiar la actividad, la pijama y el mensaje de cada peluche. La versión la asigna el servidor. No se registran visitas ni se envían avisos.

«En el Trabajo» cambia la actividad a `trabajando` y oculta el peluche y su burbuja. Su nombre sigue debajo de la cama o la cuna. Al seleccionarlo y tocar «Volver al cuarto», vuelve despierto con la misma ropa y recupera su mensaje.

Cada peluche admite un mensaje de hasta 120 caracteres. Al tocar la burbuja se lee completo. Se puede reemplazar o borrar sin guardar historial. Al pasar de dormido a despierto, la base de datos quita el mensaje en la misma operación. Cada cambio requiere la versión de la fila que se está viendo, para conservar cambios más recientes de otro teléfono.

Los cambios llegan por Realtime y se vuelven a consultar al abrir la página o recuperar la conexión. Si falla una acción, se avisa para volver a intentarlo. La pijama solo cubre la ropa de día en el cuarto. El armario y el cuarto usan `peluches.js` y `peluches.css` para mostrar el conjunto compartido y sus accesorios.

## Pedidos del tianguis

1. «Hacer pedido» envía la foto y los detalles directamente desde el armario. La confirmación se muestra al recibir el identificador del pedido. Los reintentos conservan el mismo identificador. No se hacen compras reales.
2. El navegador conserva una clave aleatoria para los reintentos y límites de envío. «Pedidos» muestra los últimos 100 pedidos compartidos, con la foto, los detalles y el estado. La función genera enlaces de 15 minutos para abrir las fotos. Para renovarlos, vuelve a abrir «Pedidos». Tianguis limita los envíos a 12 pedidos por navegador y 30 en total durante una hora.
3. Para revisar las referencias, entra al panel de Supabase y consulta `public.wardrobe_orders`. Usa el valor de `image_path` para abrir el archivo en el bucket privado `wardrobe-requests`. Las imágenes del tianguis se guardan bajo `tianguis/<UUID de pedido>.<extensión>`. Las instrucciones admiten hasta 500 caracteres.
4. Los estados previstos son `recibido`, `preparando`, `en_camino` y `entregado`. Para entregar, asigna `garment_id` y `status = 'entregado'` en la misma actualización. La base comprueba el peluche y la categoría. Publica solo la ilustración final aprobada.

## Probador

`guardarropa.html` es una página estática con rutas relativas. En `index.html`, «Ir al Armario» abre el vestidor desde la sala navideña. «Volver a la sala» regresa al árbol. Ambos enlaces funcionan desde los archivos locales y bajo `/para-ingrid/` en HTTPS.

Al tocar un peluche se abre su armario. El probador muestra los conjuntos disponibles para ese peluche y permite añadir un moño, una estrella o una flor. Al guardar el conjunto, se conservan el adorno, su tamaño y posición y el accesorio personal en el navegador y en Supabase. Las ilustraciones deben publicarse junto con el HTML, el CSS y el JS para que se vean en GitHub Pages.

Para agregar conjuntos a un proyecto existente, ejecuta solo el bloque de inserción de `wardrobe_garments` que termina en `on conflict (id) do nothing`. Si la vista `public.nochevieja` aún no consulta el catálogo, actualízala con el bloque final de `supabase-nochevieja-setup.sql`. Despliega la función `nochevieja` actualizada antes de publicar el armario para que acepte `zafiro` solo para Ingrid, `cuadros` solo para Ethan y `celeste` solo para Alejandro.

Ingrid tiene una pulsera de corazones ajustada a cada conjunto y Alejandro un sombrero vaquero. Cada accesorio se puede poner y quitar con el interruptor junto a «Accesorios». Los cambios se guardan al elegirlos y al soltar un adorno. «Listo» cierra el probador. «Restablecer» quita todos los accesorios.

En «Pedir una prenda con foto» se admite una referencia JPG, PNG o WebP de hasta 8 MiB. La imagen no se viste automáticamente. «Guardar borrador» conserva los datos en IndexedDB, en el perfil de navegador actual. Cualquier persona que lo use puede abrirlos en «Pedidos». Ahí se pueden volver a editar o eliminar. Borrar los datos del navegador elimina también los borradores.

El envío guarda automáticamente un borrador local y lo elimina al confirmar el pedido.

## Consultar la cena y los conjuntos

En el editor de tablas de Supabase, abre la vista `public.nochevieja`. Cada fila resume un navegador. Las columnas de los peluches muestran su último conjunto guardado. La columna `cena` muestra lo que sigue en la barra, y `antojos` reúne los pedidos de ingredientes, del más nuevo al más antiguo. Si un campo está vacío todavía no hay una elección guardada. La tabla `public.elecciones` incluye las coordenadas y el tamaño del adorno. En `public.antojos` se puede consultar la hora de cada mensaje.

## Casa compartida

Todos los visitantes del mismo sitio ven y pueden cambiar los conjuntos y los platos. El estado común está en `public.casa_compartida`. La vista administrativa por navegador conserva los cambios individuales. No hay inicio de sesión. Cualquiera con el enlace puede ver los antojos enviados y los pedidos de ropa compartidos, incluidas las fotos. Los borradores y el texto que aún se está escribiendo se quedan en el dispositivo.

Supabase Realtime difunde la versión y el estado de cada peluche y de la barra. Para pedidos y antojos difunde solo la versión. Al actualizarse, la página consulta la lista correspondiente en la función de Supabase. Se comparten los envíos marcados por el formulario nuevo. Los envíos antiguos conservan sus permisos originales. Si se pierde el canal, la página consulta el estado cada cuatro segundos y al volver a la pestaña.

Los cambios de menú y los conjuntos se vuelven a intentar al recuperar la conexión o al volver al armario o a la cocina si hay almacenamiento local disponible. Cuando el envío de un antojo falla, se conserva el texto en el formulario abierto para que se pueda reintentar. El formulario no hace compras ni envía notificaciones externas.

En el proyecto actual ya están instalados los esquemas y las funciones. En un proyecto nuevo, después de instalar el armario, aplica `supabase-nochevieja-setup.sql` y después `supabase-casa-setup.sql` una sola vez. Despliega las funciones `nochevieja` y `tianguis` con `verify_jwt = false` para la clave de invitado. Actualiza la URL y la clave publicable del cliente. Mantén las claves de servidor solo en el entorno de Supabase.
