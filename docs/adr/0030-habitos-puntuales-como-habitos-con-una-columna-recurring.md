# ADR-0030: Hábitos puntuales como hábitos con una columna recurring

- **Estado:** Propuesto
- **Fecha:** 2026-12-02

## Contexto

- El usuario quiere apuntar tareas de un solo día, como "Hacer la compra", con el mismo sistema que los hábitos: su día, sus recordatorios y el aviso de pendientes (RF-06).
- Los objetivos semanales ya distinguen entre recurrentes y puntuales con una columna `recurring` que no cambia después de crearlos ([ADR-0022](0022-objetivos-semanales-en-tablas-propias-con-un-total-por-semana.md), RF-42). Un objetivo puntual solo tiene su semana y no se archiva.
- Un hábito aparece en sus días programados a partir de `created_on` ([ADR-0006](0006-configuracion-de-habitos-con-vigencia.md)). Los días programados viven en la versión de la configuración y tienen que tener al menos un día.
- Una tarea puntual sin hacer podría quedarse en su día o pasar al siguiente hasta hacerla. Se decidió que se queda en su día como no cumplida, como un objetivo puntual (RF-48). Pasar al día siguiente sería una lista de tareas, otro concepto (sección 4 de la especificación).
- Puede haber dispositivos con una versión anterior de la aplicación que sincronizan con la misma cuenta.

## Opciones consideradas

**Una columna `recurring` en `habits`, como en los objetivos semanales**
- ✅ Es el mismo modelo y el mismo nombre que en los objetivos: el dominio, el formulario y la especificación tratan igual los dos horizontes.
- ✅ Añadir una columna con valor por defecto no reconstruye ninguna tabla. Los hábitos que ya existen y los que sube una versión anterior son recurrentes.
- ✅ Todo lo que lee los hábitos de un día (la lista, los recordatorios y el aviso de pendientes) pasa por `habitsForDay`, y basta una regla allí.
- ❌ Una versión anterior no conoce la columna y muestra el hábito puntual todas las semanas en su día de la semana, hasta que recibe la actualización.

**Una fecha de fin (`ends_on`) en `habits`**
- ✅ Más general: serviría también para "durante 30 días".
- ❌ Nadie ha pedido esa generalidad, y el formulario necesitaría una fecha que hoy no hace falta.
- ❌ Se separaría del modelo de los objetivos semanales, que usan `recurring`.

**Una entidad nueva de tareas, con sus tablas**
- ✅ Separa con claridad lo que se repite de lo que se hace una vez.
- ❌ Duplica el formulario, los tipos, los recordatorios, el aviso de pendientes y la sincronización de los hábitos, para un comportamiento que es el de un hábito en su día.
- ❌ Haría falta decidir en qué horizonte se ve.

**Archivar el hábito al día siguiente de crearlo**
- ✅ No cambia el esquema.
- ❌ Mezcla dos conceptos: archivar es dejar de seguir un hábito (RF-10), y el día del archivado se oculta si no hay registro.
- ❌ Una versión anterior no lo distinguiría, igual que con la columna.

## Decisión

- **Columna `recurring` en `habits`**, en las dos bases: `boolean not null default true` en Supabase y `INTEGER NOT NULL DEFAULT 1` con `CHECK (recurring IN (0, 1))` en SQLite. Se sincroniza como la de los objetivos, y un hábito eliminado la conserva, porque no es contenido del usuario ([ADR-0023](0023-vaciar-las-filas-borradas-y-hacer-definitivo-el-borrado.md)).
- **No cambia después de crear el hábito**, como en los objetivos.
- **Un hábito puntual solo aparece el día en que empieza** (`created_on`), también con un registro en otro día. En su día se comporta como cualquier hábito.
- **Sus días programados son el día de la semana de ese día.** Los fija el dominio al crearlo y al editarlo, sin importar lo que diga el formulario, para que la versión siga siendo válida y el resto del sistema no cambie.
- **No se archiva y, pasado su día, no se edita**, como un objetivo puntual. A diferencia de los objetivos, ninguna de las dos bases lo impide con un `CHECK`: una versión anterior que no conoce la columna podría archivar un hábito puntual, y la nube rechazaría su subida.

## Consecuencias

- El cambio es una migración que añade una columna, sin reconstruir tablas, y una regla en `habitsForDay`.
- **Dispositivos sin actualizar.** Mientras un dispositivo no reciba la OTA, ve los hábitos puntuales de otro dispositivo de la misma cuenta como recurrentes en su día de la semana. Sigue sincronizando: descarga solo las columnas que conoce y, al subir, no envía `recurring`, así que la nube conserva el valor que tenía.
- **Orden de despliegue.** La migración de la nube se aplica antes de publicar la versión que la usa. Sin ella, la nube no devuelve la columna y la versión nueva no puede descargar hábitos.
- **La OTA no se puede deshacer**, porque lleva una migración local ([despliegue.md](../despliegue.md#actualizaciones-con-una-migración-local)).
- Si algún día hiciera falta un hábito con fecha de fin, `recurring` podría convivir con ella o ser sustituida por una fecha. Las tareas que pasan al día siguiente siguen fuera de alcance.
