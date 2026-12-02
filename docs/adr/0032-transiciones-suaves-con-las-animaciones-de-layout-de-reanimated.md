# ADR-0032: Transiciones suaves con las animaciones de layout de Reanimated

- **Estado:** Propuesto
- **Fecha:** 2026-12-02

## Contexto

- La aplicación tiene que sentirse ágil: nada aparece ni desaparece de golpe, pero tampoco hace esperar al usuario a que termine una animación. Las hojas (menú, calendario y opciones) y el carrusel de horizontes ya se mueven con suavidad ([ADR-0010](0010-interfaz-por-gestos-hooks-propios-sobre-expo-sqlite-y-estilos-sin-libreria.md), [ADR-0021](0021-carrusel-de-horizontes-con-scrollview-horizontal-paginado.md)), igual que las filas que cambian de grupo en la lista (RF-12).
- El resto de la interfaz monta y desmonta los elementos al instante, y lo que hay debajo salta a su nuevo sitio. Por ejemplo:
  - Los días de un hábito al quitar "Repetir cada semana" (RF-06).
  - Las cantidades al cambiar el tipo (RF-06, RF-42 y RF-55).
  - El selector de hora y las filas de los recordatorios (RF-22).
  - La fecha límite de una meta (RF-55).
  - La hora del aviso de pendientes (RF-37).
  - Las filas de las estadísticas al cambiar de periodo o de color (RF-68 y RF-69).
  - La fila de un hábito que se archiva o se elimina.
- La paleta de colores (RF-06) era la única excepción: animaba su altura medida a mano. La paleta se descubría como una cortina, cortando los círculos mientras aparecían, y empezaba despacio.
- `react-native-reanimated` ya está en el build y la lista principal ya usa sus animaciones de layout (`LinearTransition`). Cualquier librería nativa nueva necesitaría un build de EAS ([ADR-0020](0020-actualizaciones-ota-con-eas-update-primero-en-desarrollo-y-despues-en-produccion.md)).
- El tacto de una animación solo se puede comprobar en el iPhone: hay que poder afinarlo sin tocar cada pantalla.

## Opciones consideradas

**Animaciones de layout de Reanimated (`entering`, `exiting` y `layout`)**
- ✅ Declarativas: en cada sitio basta con decir que un elemento se funde y se desplaza, sin medir nada ni escribir lógica.
- ✅ Ya están en el build y en uso en la lista: sirven como actualización OTA.
- ✅ Respetan "Reducir movimiento" de iOS sin código propio.
- ❌ Lo que se mueve por un cambio de otro elemento tiene que llevar también su `layout`. Si no, salta.
- ❌ Solo animan el marco de la vista que las lleva: un contenedor que cambia de alto recorta lo que aparece en su borde hasta que termina de crecer. Por eso las secciones recortan su contenido.

**Animar la altura medida, como hacía la paleta**
- ✅ Todo lo de debajo se recoloca en cada fotograma sin marcar nada más.
- ❌ Cada bloque necesita medir su contenido y su propio código de animación.
- ❌ Descubre el contenido como una cortina, cortándolo mientras crece.
- ❌ Un selector nativo se mide un instante después de aparecer y la altura daría un salto a mitad de la animación.

**`LayoutAnimation` de React Native**
- ✅ Una sola llamada antes de cada cambio anima toda la pantalla.
- ❌ Se configura de forma global e imperativa: anima también cambios que no se buscaban, y con la Nueva Arquitectura su comportamiento es menos fiable que el de Reanimated.
- ❌ Mezclaría dos sistemas de animación en la misma interfaz.

## Decisión

- **Animaciones de layout de Reanimated en toda la interfaz.** Lo que aparece se funde de entrada (200 ms), lo que desaparece se funde de salida (150 ms) y lo que cambia de sitio o de tamaño se desplaza (250 ms), con la curva de iOS. Son breves para que la aplicación se sienta ágil.
- **Un módulo, `src/ui/motion.tsx`**, guarda las duraciones y las curvas, igual que `sheet-motion.ts` con los gestos. Además, ofrece:
  - `Fade`: una vista que se funde al aparecer y al desaparecer y se desplaza cuando cambia lo de encima.
  - `MotionScope`: la raíz de una pantalla, o de una parte que va y viene entera. Lo que contiene no se anima al abrirse ni al cerrarse: solo se animan los cambios que provoca el usuario.
- **Las secciones de los formularios** (`Section`) se desplazan y cambian de alto con suavidad y recortan su contenido mientras crecen. Lo que aparece o desaparece dentro va en un `Fade`.
- **La paleta de colores se monta y se desmonta como lo demás**, en lugar de animar su altura.
- **Un cambio de opacidad que no es aparecer ni desaparecer**, como los botones atenuados mientras se inicia sesión, usa una transición CSS de Reanimated con la misma duración.

## Consecuencias

- Los formularios, los ajustes, las estadísticas, la lista principal y el inicio de sesión dejan de tener saltos. Al cambiar de día o de semana, la lista se funde con la siguiente.
- Es una actualización OTA: no gasta un build.
- Toda pantalla nueva sigue esta convención: lo que se muestra u oculta según lo que hace el usuario va en un `Fade`, y su raíz en un `MotionScope`.
- Los tests no comprueban la sensación: en Jest las animaciones no se ejecutan. Las duraciones se afinan en el iPhone, cambiando solo `motion.tsx`.
- Queda sin animar el aviso de sincronización atascada de la pantalla principal: se funde, pero la caja de la lista salta una línea. Animar la caja descolocaría su borde inferior mientras se desplaza, y el aviso es excepcional.
- El contenido que se lee justo después de abrir una pantalla (el aviso de pendientes y el estado de la sincronización en los ajustes, o la lista al arrancar) se funde de entrada en lugar de aparecer de golpe.
