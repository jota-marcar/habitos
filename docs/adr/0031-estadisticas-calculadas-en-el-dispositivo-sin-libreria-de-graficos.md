# ADR-0031: Estadísticas calculadas en el dispositivo sin librería de gráficos

- **Estado:** Propuesto
- **Fecha:** 2026-12-02

## Contexto

- Las estadísticas (sección 3.10 de la especificación, RF-66 a RF-71) muestran el porcentaje de cumplimiento de los hábitos en un periodo (30 días, 90 días o todo), el de cada hábito y el de cada color, una barra por día de la semana en el detalle de un hábito y patrones buscados en las últimas 12 semanas.
- Saber si un hábito tocaba un día y si se cumplió ya es una regla del dominio: `habitsForDay` tiene en cuenta la versión de la configuración vigente cada día ([ADR-0006](0006-configuracion-de-habitos-con-vigencia.md)), el archivado, los hábitos puntuales ([ADR-0030](0030-habitos-puntuales-como-habitos-con-una-columna-recurring.md)) y los de límite ([ADR-0028](0028-habitos-de-limite-como-tercer-tipo-de-habito.md)). Las estadísticas tienen que contar exactamente igual que la vista del día.
- El historial completo está en la base local (RF-29), que funciona sin conexión ([ADR-0004](0004-offline-first-con-sincronizacion.md)). Los datos son pequeños: decenas de hábitos y unos cientos de días cada uno.
- Una librería nativa nueva cambia la huella nativa: necesita un build de EAS, que son limitados, y bloquea las actualizaciones OTA a los binarios instalados ([ADR-0020](0020-actualizaciones-ota-con-eas-update-primero-en-desarrollo-y-despues-en-produccion.md)). La interfaz ya se dibuja con estilos propios, sin librería ([ADR-0010](0010-interfaz-por-gestos-hooks-propios-sobre-expo-sqlite-y-estilos-sin-libreria.md)).

## Opciones consideradas

**Dónde se calcula**

*En el dispositivo, con funciones puras del dominio sobre los hábitos, las versiones y los registros leídos de la base local*
- ✅ Reutiliza las reglas de la vista del día, así que un día cuenta igual en la lista y en las estadísticas.
- ✅ Funciona sin conexión y se prueba con tests unitarios rápidos, con la cobertura del 100 % del dominio.
- ✅ No cambia el esquema ni la sincronización.
- ❌ Recorre todos los días del periodo para cada hábito. Con los volúmenes de la aplicación son unos miles de comprobaciones, pero hay que agrupar los registros por día una sola vez en lugar de filtrarlos en cada día.

*Con consultas SQL de agregación en la base local*
- ✅ Más rápido con historiales muy grandes.
- ❌ Repetiría en SQL las reglas de las versiones, el archivado, los puntuales y los límites, que ya viven en el dominio. Las dos copias podrían dejar de coincidir.

*En Supabase, con una vista o una función*
- ❌ No funcionaría sin conexión (principio 4) y vería solo lo ya copiado en la cuenta.
- ❌ Repetiría las reglas del dominio en otra base y otro lenguaje.

*Guardar los resultados en tablas propias*
- ❌ Habría que recalcularlos y sincronizarlos con cada registro, cada edición y cada borrado, para ahorrar un cálculo que ya es barato.

**Cómo se dibuja**

*Con vistas propias (`View` con altura o anchura proporcional)*
- ✅ Bastan para una barra por día de la semana y unos porcentajes en texto.
- ✅ Sin dependencias nuevas: sale por OTA.
- ❌ Un gráfico más elaborado, como un calendario de actividad o una línea de cantidades, costaría más de dibujar a mano.

*Con una librería de gráficos (por ejemplo, sobre `react-native-svg` o Skia)*
- ✅ Gráficos más ricos con poco código.
- ❌ Es una dependencia nativa: un build y las OTA bloqueadas hasta instalarlo.
- ❌ Hoy no hay ningún gráfico que la necesite.

## Decisión

- **Las estadísticas se calculan en el dispositivo**, con funciones puras en `src/domain/statistics.ts`, a partir de los hábitos, las versiones y los registros de la base local. Cada día se evalúa con las mismas reglas que la vista del día; `habitsForDay` y lo que necesiten se comparten, no se copian.
- **No hay tablas nuevas ni resultados guardados.** La pantalla lee los datos al abrirse y calcula al momento.
- **Los gráficos son vistas propias**, con los colores del tema y el de cada hábito ([ADR-0013](0013-estetica-oscura-unica-con-acento-violeta.md), [ADR-0014](0014-colores-de-habito-como-dato-del-usuario-guardados-como-clave-de-paleta.md)).

## Consecuencias

- Las estadísticas salen por OTA, sin build ni migraciones.
- Un cambio en las reglas de un día (qué toca, qué está cumplido) cambia a la vez la lista y las estadísticas.
- Con "Todo" se leen todos los registros. Si algún día el historial creciera tanto que se notara al abrir la pantalla, se podría leer solo el periodo o agregar en SQL, sin cambiar la interfaz.
- Si se añaden gráficos más ricos (sección 4, punto 1), habrá que volver a valorar una librería y agruparla con otros cambios nativos en el mismo build.
