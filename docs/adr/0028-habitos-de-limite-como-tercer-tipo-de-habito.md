# ADR-0028: Hábitos de límite como tercer tipo de hábito

- **Estado:** Propuesto
- **Fecha:** 2026-11-30

## Contexto

- Los hábitos son booleanos o cuantitativos (RF-06). Faltan los de "hacer menos": un **hábito de límite** ("Dulces: 3") tiene una cantidad que no se debe superar en un día. Muestra lo disponible (3 / 3, 2 / 3…), está pendiente todo el día actual y se cumple si al terminar el día no se ha superado la cantidad (RF-13, RF-64).
- Tiene los mismos datos que uno cuantitativo: cantidad, unidad e incremento, con sus versiones ([ADR-0006](0006-configuracion-de-habitos-con-vigencia.md)). Lo que cambia es cómo se lee lo apuntado.
- El tipo de un hábito no cambia tras crearlo (RF-08) y está restringido con un `CHECK` en las dos bases: `type IN ('boolean', 'quantitative')`.
- **SQLite no permite cambiar un `CHECK`.** Hay que reconstruir la tabla: crear una nueva, copiar las filas, borrar la antigua y renombrar la nueva. `habits` es la tabla a la que se refieren versiones, registros y recordatorios con `ON DELETE CASCADE`, y la aplicación activa las claves foráneas. Con ellas activas, borrar la tabla antigua **borra en cascada todo el historial**. SQLite solo permite desactivarlas fuera de una transacción, y cada migración corre dentro de una ([ADR-0009](0009-sql-directo-y-migraciones-propias-en-la-capa-de-datos-local.md)).
- La sincronización descarga solo las columnas que conoce cada versión y descarga antes de subir ([ADR-0018](0018-sincronizacion-con-pull-antes-que-push-y-union-por-clave-natural.md)).

## Opciones consideradas

### Cómo guardar el tipo

**Un valor nuevo de `type`: `'limit'`**
- ✅ La base dice lo que es cada hábito, igual que el dominio: no hay dos formas de leer el tipo.
- ✅ Un hábito de límite no se puede tomar por cuantitativo en ninguna consulta.
- ❌ Exige reconstruir `habits` en SQLite, la tabla de la que depende todo el historial.
- ❌ Un dispositivo con una versión anterior que descargue un hábito de límite falla al guardarlo, por su `CHECK`. Como la descarga va antes que la subida, **ese dispositivo deja de sincronizar**, también lo suyo, hasta que recibe la actualización.

**Una columna nueva, `is_limit`, en un hábito cuantitativo**
- ✅ Añadir una columna es inmediato en SQLite y no toca las filas existentes.
- ✅ Una versión anterior ignora la columna y ve el hábito como cuantitativo, contando hacia arriba, sin dejar de sincronizar.
- ❌ La base guarda "cuantitativo" para algo que no lo es: el tipo se lee de dos columnas, con una restricción más para que no se contradigan.
- ❌ Una versión anterior podría añadirle recordatorios o contarlo en el aviso de pendientes, como un cuantitativo.

### Qué se guarda en el registro

**Lo consumido, en `value`**
- ✅ Es el hecho real ("he comido 2"), y sigue siendo válido si se edita la cantidad.
- ✅ `value >= 0` se mantiene; lo disponible, que puede ser negativo, se calcula.

**Lo disponible**
- ❌ Dependería de la cantidad vigente y sería negativo al superarla, contra el `CHECK` de `entries`.

## Decisión

- **Valor nuevo `'limit'` en `habits.type`**, en las dos bases. Fue la elección del usuario frente a la columna nueva, con sus inconvenientes a la vista: prefiere que la base diga lo que es cada hábito.
- **Reconstrucción segura en SQLite.** Las migraciones pueden ser de tipo `rebuild` (`src/data/migrations.ts`). `migrate` desactiva las claves foráneas fuera de la transacción, aplica la reconstrucción y, antes de confirmar, comprueba con `PRAGMA foreign_key_check` que ninguna referencia se ha roto. Si alguna se rompe, deshace la migración entera. Al terminar, deja las claves foráneas como estaban, también si falla. Es el procedimiento que documenta SQLite para cambiar una tabla.
- **En Supabase** se sustituye la restricción `habits_type_check`, con el mismo nombre.
- **El registro guarda lo consumido** en `value`. Lo disponible es `target - value` y lo calcula el dominio.
- **Solo hábitos diarios.** Los objetivos semanales y las metas siguen siendo de sí o no o de cantidad (sección 4 de la especificación).

## Consecuencias

- Un test comprueba que la reconstrucción conserva todas las filas de hábitos, versiones, registros y recordatorios, con su estado de sincronización, y que las claves foráneas vuelven a funcionar. Otro comprueba que, sin desactivarlas, el borrado en cascada se llevaría el historial.
- **Dispositivos sin actualizar.** Mientras un dispositivo no reciba la OTA, si otro del mismo usuario crea un hábito de límite, el primero deja de sincronizar. No se pierde nada: lo suyo queda pendiente de subir y se sube al actualizarse. Solo afecta a quien usa la cuenta en dos dispositivos.
- **Orden de despliegue.** Como en ADR-0022 y ADR-0027, la migración de la nube se aplica antes de publicar la versión que la usa. Si no, la subida de un hábito de límite falla hasta que se aplique.
- **La OTA no se puede deshacer:** lleva una migración local. En producción, el esquema sale **junto con la interfaz** de los hábitos de límite ([despliegue.md](../despliegue.md#actualizaciones-con-una-migración-local)).
- Las próximas reconstrucciones de tablas usarán el mismo tipo de migración `rebuild`.
- Los límites en los objetivos semanales necesitarían su propia migración, igual que esta.
