# ADR-0029: Límites en los objetivos semanales y las metas, con el mismo tipo que los hábitos

- **Estado:** Propuesto
- **Fecha:** 2026-12-02

## Contexto

- Los hábitos tienen tres tipos: sí o no, cantidad y límite ([ADR-0028](0028-habitos-de-limite-como-tercer-tipo-de-habito.md)). Los objetivos semanales y las metas solo tienen los dos primeros (RF-42, RF-55), y ADR-0028 dejó los límites fuera de ellos ("Solo hábitos diarios").
- El usuario quiere los mismos tipos en los tres horizontes: "como mucho 2 cenas fuera a la semana" o "como mucho 500 € en ropa este año".
- `weekly_goals.type` y `long_term_goals.type` están restringidos con un `CHECK` en las dos bases. Como en ADR-0028, SQLite no permite cambiarlo: hay que reconstruir las tablas, y las dos tienen tablas que dependen de ellas con `ON DELETE CASCADE` (versiones y registros semanales, totales de las metas).
- Un hábito de límite está pendiente todo su día y se cumple si, al terminarlo, no se ha superado la cantidad (RF-64). Un objetivo se mide por la semana (RF-47) y una meta, hasta su fecha límite (RF-61).
- Las metas de cantidad tienen ritmo y aviso (RF-62, RF-63), y los objetivos, aviso de progreso (RF-49). Los hábitos de límite no cuentan en el aviso de pendientes, porque no hay nada que hacer y llegaría todos los días (RF-37).

## Opciones consideradas

### Cómo guardar el tipo

**El mismo valor `'limit'` en `type`, como los hábitos**
- ✅ Un solo tipo en el dominio para los tres horizontes (`TrackedType`), y la base dice lo que es cada fila, como decidió ADR-0028.
- ✅ La reconstrucción segura de tablas ya existe (migraciones `rebuild`) y está probada.
- ❌ Hay que reconstruir `weekly_goals` y `long_term_goals` en SQLite.
- ❌ Un dispositivo sin actualizar que descargue un objetivo o una meta de límite deja de sincronizar hasta que recibe la actualización, como con los hábitos.

**Una columna `is_limit` en los de cantidad**
- ✅ Añadir una columna no reconstruye nada, y una versión anterior vería el objetivo como de cantidad sin dejar de sincronizar.
- ❌ Contradice ADR-0028: el tipo se leería de una columna en los hábitos y de dos en los objetivos y las metas.
- ❌ Una versión anterior lo contaría hacia arriba y lo daría por conseguido al llegar a la cantidad: justo lo contrario.

### Cuándo se cumple

**Al terminar lo que lo mide, si no se ha superado la cantidad**
- ✅ Es la regla del hábito de límite (RF-64) aplicada a la semana y a la fecha límite: una sola función (`isTrackedDone`) para los tres horizontes.
- ✅ Mientras dura, está pendiente aunque se haya superado: se sigue apuntando lo que pasa (principio 4) y no hace falta un estado nuevo de "no conseguido" antes de tiempo.
- ❌ Una meta de un año superada en marzo sigue pendiente, con "+20 / 500 €", hasta su fecha límite.

**Darlo por no conseguido en cuanto se supera**
- ❌ Haría falta un tercer grupo o estado en las listas, que hoy solo tienen pendientes y conseguidos.
- ❌ Se comportaría distinto que el hábito de límite.

### Ritmo y avisos de las metas de límite

**Ritmo al revés, contando el día en curso**
- ✅ Avisa a tiempo de que se está gastando demasiado, que es lo útil en una meta larga: sin él, solo se sabría al pasarse.
- ✅ Reutiliza el ritmo y el aviso de metas (RF-62, RF-63). "Por detrás" pasa a significar "peor que el ritmo": a una de cantidad le falta, y una de límite ha consumido de más.
- ✅ El día en curso cuenta porque su parte ya se puede gastar: si no contara, apuntar algo el primer día ya la pondría "de más".

**Sin ritmo, como las de sí o no**
- ✅ Más sencillo.
- ❌ El usuario no sabría que va mal hasta superar la cantidad, cuando ya no tiene arreglo.

## Decisión

- **Valor `'limit'` en `weekly_goals.type` y `long_term_goals.type`**, en las dos bases. En SQLite, una sola migración `rebuild` reconstruye las dos tablas con las mismas columnas y en el mismo orden. En Supabase se sustituyen las restricciones `weekly_goals_type_check` y `long_term_goals_type_check`, con el mismo nombre.
- **Un solo tipo en el dominio**, `TrackedType = 'boolean' | 'quantitative' | 'limit'`, para los tres horizontes. Desaparece `HabitType`, y los formularios ofrecen los mismos tres tipos.
- **Se cumple al terminar lo que lo mide** (su día, su semana o su fecha límite) si no se ha superado la cantidad (`isTrackedDone`). Hasta entonces está pendiente.
- **Ritmo de las metas de límite al revés**: lo permitido hasta hoy, con el día en curso incluido. Se dice "40 € de más" o "60 € de margen", y el aviso de metas nombra las que van de más ("Ropa 340 de 500 €, 40 de más").
- **El aviso de progreso no cuenta los objetivos de límite**, por lo mismo que el aviso de pendientes no cuenta los hábitos de límite (RF-37, RF-49).
- Este ADR amplía ADR-0028 y deja sin efecto su punto "Solo hábitos diarios". El resto de ADR-0028 sigue en vigor.

## Consecuencias

- Un test comprueba que la reconstrucción conserva todas las filas de objetivos, versiones, registros semanales, metas y totales, con su estado de sincronización, y que las claves foráneas siguen funcionando.
- **Dispositivos sin actualizar.** Mientras un dispositivo no reciba la OTA, si otro dispositivo del mismo usuario crea un objetivo o una meta de límite, el primero deja de sincronizar. No se pierde nada: lo suyo queda pendiente de subir. Solo afecta a quien usa la cuenta en dos dispositivos.
- **Orden de despliegue.** La migración de la nube se aplica antes de publicar la versión que la usa. Si no, la subida de un objetivo o una meta de límite falla hasta que se aplique.
- **La OTA no se puede deshacer**, porque lleva una migración local ([despliegue.md](../despliegue.md#actualizaciones-con-una-migración-local)).
- Un hábito de límite de 0 ("no fumar") sigue fuera de alcance, también en los objetivos y las metas (sección 4 de la especificación).
