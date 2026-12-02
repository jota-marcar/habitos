# Especificación funcional

Qué hace la aplicación y cómo se comporta, desde el punto de vista de quien la usa. Este documento no trata de tecnologías ni de cómo se construye; eso se describe en la documentación de arquitectura.

## 1. Visión

Una aplicación móvil para registrar cada día qué hábitos se han cumplido.

El problema que resuelve no es la falta de motivación, sino el **olvido**: con el ajetreo diario se pasan cosas que uno quiere hacer. Apuntar lo que se hace genera conciencia, y los recordatorios evitan que se olvide.

La aplicación empezó por los hábitos diarios, que fueron su MVP. Se ha ampliado con los objetivos semanales (ver [3.8](#38-objetivos-semanales)) y con las metas a largo plazo (ver [3.9](#39-metas)), los tres horizontes de la [visión a futuro](#6-visión-a-futuro-tres-horizontes). Las estadísticas (ver [3.10](#310-estadísticas)) devuelven lo registrado en los hábitos.

### Principios

1. **Minimalismo.** Solo lo imprescindible. Cada funcionalidad nueva debe justificar su presencia. La pantalla principal no tiene botones fijos ni textos de ayuda: se maneja tocando el contenido y deslizando (ver [3.1](#31-estructura-de-la-interfaz)). La única excepción es el pequeño icono que ordena la lista (RF-65), que además dice en qué orden está. La estética es oscura, sobria y moderna, con un único color de acento; el único otro color es el que el usuario da a sus hábitos para distinguirlos (RF-06).
2. **Usabilidad directa.** Las acciones frecuentes (marcar un hábito, atender un recordatorio) se hacen con un solo toque.
3. **El seguimiento es el centro y el recordatorio, su punto fuerte.** Lo esencial es seguir los hábitos: crearlos, apuntar el progreso y consultar cualquier día. Los recordatorios son lo que distingue a la aplicación: si no avisan bien, lo que se quiere hacer se vuelve a olvidar.
4. **El registro es fiable.** Lo que se apunta no se pierde y está disponible siempre, también sin conexión.
5. **Prevenir los errores, no deshacerlos.** Es el principio de fondo de todo el diseño. La aplicación está pensada para que el usuario no cometa errores, o casi nunca. Si un usuario se equivoca, no se añade una forma de deshacerlo: se repiensa lo que ya existe para que no vuelva a equivocarse. Un botón o un aviso de "Deshacer" contradiría además el minimalismo. Toda funcionalidad nueva, toda incidencia y toda idea se valoran también con este criterio.

### Usuarios

- **Ahora:** el autor y un grupo de amigos que la prueban, cada uno con su propia cuenta.
- Cada usuario ve únicamente sus datos; no hay funciones sociales.

## 2. Glosario

| Término | En el código | Significado |
|---------|--------------|-------------|
| **Hábito** | `Habit` | Algo que el usuario quiere hacer de forma periódica (por ejemplo, "Meditar" o "Beber agua"). |
| **Hábito booleano** | `boolean` | Se cumple o no se cumple (por ejemplo, "Meditar"). |
| **Hábito cuantitativo** | `quantitative` | Tiene una cantidad que alcanzar, con unidad (por ejemplo, "Beber agua: 2 L"). |
| **Hábito de límite** | `limit` | Tiene una cantidad que no se debe superar en un día, con unidad (por ejemplo, "Dulces: 3"). Lo ideal es no consumir nada. Un objetivo semanal o una meta también pueden ser de límite: la cantidad no se debe superar en la semana o hasta la fecha límite (RF-64). |
| **Cantidad** | `target` | Lo que hay que alcanzar para cumplir un hábito cuantitativo en un día, un objetivo semanal de cantidad en una semana o una meta de cantidad (por ejemplo, 2 L o 5 h). En uno de límite, lo que no se debe superar en su día, en su semana o hasta su fecha límite. |
| **Lo acumulado** | `value` | Lo que se lleva apuntado de un hábito cuantitativo o de límite en un día, de un objetivo semanal de cantidad o de límite en una semana o de una meta de cantidad o de límite. En uno de límite, lo consumido. |
| **Lo disponible** | `available` | Lo que aún se puede consumir de un hábito, un objetivo o una meta de límite: la cantidad menos lo acumulado. Es negativo si se ha superado la cantidad. |
| **Incremento** | `increment` | Cantidad que se suma con cada toque en un hábito, un objetivo o una meta de cantidad o de límite (por ejemplo, 250 ml). |
| **Unidad** | `unit` | Texto corto que acompaña a las cantidades de un hábito, un objetivo o una meta de cantidad o de límite (por ejemplo, "L" o "páginas"). |
| **Días programados** | `scheduledDays` | Días de la semana en los que toca un hábito. |
| **Hábito recurrente** | `recurring` | Hábito que se repite cada semana en sus días programados. |
| **Hábito puntual** | `recurring = false` | Hábito de un solo día, para una tarea que se hace una vez (por ejemplo, "Hacer la compra"). |
| **Registro** | `Entry` | Lo que se ha apuntado de un hábito en un día concreto: cumplido o no, o lo acumulado. |
| **Día** | `day` | Periodo de 00:00 a 23:59 en la hora local del dispositivo. |
| **Recordatorio** | `Reminder` | Aviso a una hora concreta para que el usuario no olvide un hábito. |
| **Posponer** | `snooze` | Aplazar un recordatorio para recibirlo de nuevo más tarde. |
| **Ayuda del gesto** | `gestureHint` | Línea de los primeros recordatorios que explica que, al mantenerlos pulsados, aparecen sus botones. |
| **Aviso de pendientes** | `PendingDigest` | Aviso diario, a la hora elegida en Ajustes, que nombra los hábitos de ese día que siguen sin cumplir. |
| **Color** | `color` | Color que el usuario da a un hábito, de entre los de una paleta, para agruparlo con otros o distinguirlo de ellos. |
| **Archivar** | `archive` | Retirar un hábito de uso sin borrar su historial. |
| **Calendario** | `calendar` | Cuadrícula de un mes con la que se elige el día que se quiere ver. |
| **Cuenta** | `account` | Identidad del usuario en la aplicación, a la que pertenecen sus datos. Se crea al iniciar sesión por primera vez con Apple o Google. |
| **Sesión** | `session` | Estado en el que el dispositivo tiene una cuenta iniciada y puede usar sus datos. |
| **Iniciar sesión** | `signIn` | Entrar en la cuenta con Apple o Google desde el dispositivo. |
| **Cerrar sesión** | `signOut` | Salir de la cuenta en el dispositivo: sus datos se borran de él, pero siguen en la cuenta. |
| **Eliminar la cuenta** | `deleteAccount` | Borrar para siempre la cuenta y todos sus datos, en la cuenta y en el dispositivo, y desconectar la aplicación de Apple o de Google. |
| **Cambios pendientes** | `pendingChanges` | Cambios hechos en el dispositivo que aún no se han copiado en la cuenta. |
| **Estado de la copia** | `syncStatus` | Si lo que hay en el dispositivo ya está copiado en la cuenta, desde cuándo, o si lleva días sin poder copiarse. |
| **Ajustes** | `settings` | Pantalla con las opciones de la cuenta y del aviso de pendientes, que se abre desde el menú. |
| **Versión de la aplicación** | `appVersion` | Número que identifica cada publicación de la aplicación (por ejemplo, 0.2.0). |
| **Opciones** | `options` | Acciones sobre un hábito, un objetivo o una meta que se abren al mantenerlo pulsado: corregir lo acumulado, editar, archivar y eliminar. |
| **Orden de la lista** | `ListOrder` | Cómo se ordena la lista de una página dentro de cada grupo: el orden habitual, por color o alfabético. Se cambia con el icono junto al título. |
| **Orden habitual** | `usual` | El orden propio de cada página: por los recordatorios en Hábitos, el de creación en Objetivos semanales y por la fecha límite en Metas. |
| **Orden por color** | `color` | El de la paleta de colores, con los elementos sin color al final. |
| **Orden alfabético** | `name` | Por el nombre, sin distinguir mayúsculas ni acentos. |
| **Horizonte** | `horizon` | Cada página de la pantalla principal, según el plazo que abarca: los hábitos del día, los objetivos de la semana y las metas a largo plazo. |
| **Semana** | `week` | Periodo de lunes a domingo en la hora local del dispositivo. |
| **Objetivo semanal** | `WeeklyGoal` | Algo que el usuario quiere conseguir en el conjunto de una semana, sin importar qué día lo haga. |
| **Objetivo recurrente** | `recurring` | Objetivo semanal que se repite todas las semanas y empieza cada una de cero. |
| **Objetivo puntual** | `recurring = false` | Objetivo semanal de una sola semana. |
| **Versión de la configuración** | `HabitVersion`, `WeeklyGoalVersion` | Los días, la cantidad, la unidad y el incremento vigentes desde una fecha. Al editarlos se añade una versión, para que el pasado conserve los suyos. |
| **Vigente desde** | `effectiveFrom` | Primer día, o primera semana, en que se aplica una versión de la configuración. |
| **Primera semana** | `firstWeek` | Lunes de la semana en que empieza un objetivo semanal. |
| **Semana de archivado** | `archivedWeek` | Lunes de la semana en que se archivó un objetivo recurrente. |
| **Registro semanal** | `WeeklyGoalEntry` | Total apuntado de un objetivo semanal en una semana. |
| **Aviso de progreso** | `ProgressDigest` | Aviso a una hora fija de la semana que nombra los objetivos aún sin conseguir y cuánto llevan. |
| **Meta** | `LongTermGoal` | Algo que el usuario quiere conseguir antes de una fecha límite, a largo plazo (por ejemplo, "Correr una media maratón"). |
| **Primer día** | `firstDay` | Día en que empieza una meta. |
| **Fecha límite** | `deadline` | Último día en que una meta está en curso. |
| **Registro de una meta** | `LongTermGoalEntry` | Total apuntado de una meta. |
| **Lo que queda** | `daysLeft` | Días que faltan, desde el día que se ve, hasta la fecha límite de una meta: 0 el último día. |
| **Ritmo** | `pace` | Lo que debería llevar acumulado a estas alturas una meta de cantidad para conseguirla a tiempo avanzando cada día lo mismo. En una meta de límite, lo que podría llevar consumido a estas alturas sin pasarse, gastando cada día lo mismo. |
| **Aviso de metas** | `LongTermGoalDigest` | Aviso a una hora fija de la semana que nombra las metas que van por detrás de su ritmo, las de límite que han consumido de más o a las que les queda poco. |
| **Aviso final** | `finalNotice` | Aviso que pide abrir la aplicación cuando los recordatorios ya preparados están a punto de acabarse. |
| **Estadísticas** | `statistics` | Pantalla que muestra cuánto se cumplen los hábitos y los patrones que hay en lo registrado. Se abre desde el menú. |
| **Día que toca** | `dueDay` | Día terminado en que un hábito aparece en la vista del día y está en sus días programados. Es lo que cuentan las estadísticas. |
| **Porcentaje de cumplimiento** | `completionRate` | De los días que tocan de uno o varios hábitos en un periodo, la parte en que se cumplieron. |
| **Periodo** | `period` | Días que abarcan las estadísticas: los últimos 30, los últimos 90 o todos. |
| **Patrón** | `Pattern` | Regularidad que las estadísticas encuentran en lo registrado, como un día de la semana en que un hábito suele fallar. |
| **Día flojo** | `weakWeekday` | Patrón: un día de la semana en que un hábito, o un conjunto de hábitos, se cumple bastante menos que el resto. |
| **Tendencia** | `trend` | Patrón: un hábito que en las últimas semanas se cumple bastante más o bastante menos que antes. |

La columna "En el código" es el nombre en inglés con el que cada término aparece en el código y en el modelo de datos ([ADR-0007](adr/0007-codigo-en-ingles-y-documentacion-en-espanol.md)). Cada término se traduce siempre igual; uno nuevo se añade aquí antes de usarlo en el código. `goal` abrevia `WeeklyGoal` en el código de los objetivos semanales; las metas usan siempre su nombre completo, `LongTermGoal`, para no confundirse con ellos. `Record` se evita porque ya tiene otro significado en el lenguaje de programación.

## 3. Funcionalidades

Cada requisito conserva su número aunque cambie de sección, y el número de uno retirado no se reutiliza, porque el código y los tests los citan.

### 3.1 Estructura de la interfaz

La aplicación tiene una sola pantalla principal, con una página por horizonte: la vista de un día (3.4), la de los objetivos de la semana (RF-40) y la de las metas (RF-58). Todo lo demás se despliega desde ella con gestos.

```
  Hoy                      ⏱  ← fecha e icono del orden
┌──────────────────────────┐
│ Meditar                  │
│ Beber agua    1,25 / 2 L │   ← recuadro con la lista de hábitos
│ Leer              2 / 20 │
│                          │
└──────────────────────────┘
            ───                ← franja del menú
                               ← margen hasta el borde de la pantalla
```

- **RF-30.** La pantalla principal tiene tres zonas, de arriba abajo:
  - **La fecha** del día que se está viendo, pequeña y discreta: "Hoy" si es el día actual o, si no, el día de la semana y la fecha (por ejemplo, "Martes, 10 nov"). Si el día es de otro año, también lo indica ("Domingo, 3 ene 2027"). A su derecha, en el otro extremo, el icono que ordena la lista (RF-65).
  - **Un recuadro con la lista de hábitos** de ese día, que ocupa casi toda la pantalla.
  - **Una franja fina** justo debajo del recuadro, que indica que desde ahí se despliega el menú. Queda bien separada del borde inferior de la pantalla, para no confundirse con los gestos del propio teléfono.
- **RF-31.** Al deslizar hacia abajo desde la fecha, o desde la lista cuando ya está arriba del todo, se despliega el **calendario** desde arriba (RF-18). Se cierra deslizándolo hacia arriba o tocando fuera de él.
- **RF-32.** Al deslizar hacia arriba desde la franja se despliega el **menú** desde abajo. Se cierra deslizándolo hacia abajo o tocando fuera de él. Tiene tres opciones, cada una con su icono, y son las mismas en todos los horizontes:
  - **Crear**, que crea un elemento del horizonte que se esté viendo. En Hábitos crea un hábito (RF-06); en Objetivos semanales, un objetivo (RF-42), y en Metas, una meta (RF-55).
  - **Estadísticas**, con el cumplimiento de los hábitos y sus patrones (3.10).
  - **Ajustes**, con las opciones de la cuenta (RF-03, RF-04) y las del aviso de pendientes (RF-37).
- **RF-33.** Deslizar el recuadro hacia la izquierda o hacia la derecha cambia de horizonte. El orden es Hábitos, Objetivos semanales y Metas, y el carrusel termina en sus extremos.
  - Solo se desplaza el recuadro. El título no se mueve: el anterior desaparece y aparece el nuevo a medida que avanza el desplazamiento.
  - La franja del menú no cambia, y no hay ningún indicador de página.
  - Un deslizamiento que empieza sobre un elemento de la lista no lo registra.
- **RF-65.** A la altura del título, en el extremo derecho, un icono pequeño y discreto ordena la lista de la página. Cada toque pasa al orden siguiente, en este ciclo:
  1. **El orden habitual** de la página: en Hábitos, por los recordatorios (RF-12); en Objetivos semanales, el orden de creación (RF-46), y en Metas, por la fecha límite (RF-58).
  2. **Por color**, en el orden de la paleta (RF-06). Los que no tienen color van al final y, a igualdad de color, se sigue el orden habitual.
  3. **Alfabético**, por el nombre, sin distinguir mayúsculas ni acentos y con la ñ después de la n. A igualdad de nombre, se sigue el orden habitual.
  - El icono muestra el orden en el que está la lista, no el siguiente, para que siempre se sepa por qué está así: un reloj en Hábitos, una lista en Objetivos semanales y una bandera en Metas para el orden habitual, una paleta para el orden por color y unas letras para el alfabético. Al cambiar de horizonte, desaparece y aparece con el título (RF-33).
  - Los dos grupos se mantienen: el orden se aplica dentro de los pendientes y dentro de los cumplidos, y un elemento que cambia de grupo ocupa en el de llegada el lugar que le corresponde según el orden elegido.
  - Al tocar el icono, la lista se reordena al momento, sin la espera ni la atenuación de un elemento que se cumple: cada elemento se desplaza con la misma breve animación hasta su nuevo sitio (RF-12). Si algún elemento esperaba para cambiar de grupo, lo hace a la vez. El orden habitual de Hábitos se vuelve a calcular con la hora del momento.
  - Cada página recuerda su orden en el dispositivo, también al cerrar la aplicación. No se copia en la cuenta: es una preferencia de cómo se ve la lista, y cada dispositivo puede tener la suya.
  - Los avisos (RF-37, RF-49, RF-63) nombran siempre los elementos en el orden habitual, sea cual sea el de la pantalla.
- **RF-40.** La página de **Objetivos semanales** tiene la misma estructura que la de Hábitos. Su título es "Esta semana" y las fechas de la semana (por ejemplo, "16–22 nov"); en otra semana, solo sus fechas. Mientras no haya objetivos, el recuadro indica que todavía no hay ninguno y cómo crear uno. Si los hay, pero ninguno en esa semana, lo dice.
- **RF-41.** Todos los horizontes comparten la fecha que se está viendo: la página semanal muestra la semana de ese día, y la de metas, las metas en curso ese día.
  - En la página semanal, el calendario (RF-18) resalta la semana entera, y al tocar un día se pasa a su semana.
  - Al tocar el título de otra semana se vuelve a la semana actual y al día actual.
  - En la página de metas, el calendario funciona como en la de hábitos, y al tocar el título de otro día se vuelve al día actual.

### 3.2 Cuenta de usuario

- **RF-01.** Para usar la aplicación hay que iniciar sesión con la cuenta de Apple o de Google. No hay registro con email y contraseña. Sin sesión, la aplicación solo muestra la pantalla de inicio de sesión.
  - Iniciar sesión necesita conexión. Una vez iniciada, la aplicación funciona sin ella (RF-28).
- **RF-02.** La sesión se mantiene abierta hasta que el usuario la cierra.
- **RF-03.** El usuario puede cerrar sesión. Al cerrarla, sus datos se borran del dispositivo pero siguen en su cuenta. Así, en el mismo teléfono puede iniciarse otra cuenta sin que se mezclen los datos.
  - Si quedan cambios que aún no se han copiado en la cuenta (por ejemplo, por falta de conexión), se avisa de que se perderán antes de cerrar la sesión.
- **RF-04.** El usuario puede eliminar su cuenta, tras una confirmación explícita. Se borran de forma permanente todos sus datos, en la cuenta y en el dispositivo, y la aplicación deja de estar conectada a su cuenta de Apple o de Google. La cuenta de Apple o de Google no se elimina.
  - Necesita conexión.
- **RF-05.** Si el usuario inicia sesión en otro dispositivo, encuentra todos sus hábitos e historial.
- **RF-38.** Si al iniciar sesión hay en el dispositivo hábitos creados antes de que existiera la cuenta, pasan a la cuenta del usuario. Si la cuenta ya tenía hábitos de otro dispositivo, se juntan: el usuario encuentra los de los dos.

### 3.3 Gestión de hábitos

- **RF-06.** El usuario puede crear un hábito con estos datos:

  | Dato | Obligatorio | Notas |
  |------|-------------|-------|
  | Nombre | Sí | Texto corto, de 40 caracteres como máximo. |
  | Tipo | Sí | Booleano, cuantitativo o de límite (RF-64). No se puede cambiar después de crearlo. |
  | Cantidad | Solo cuantitativo o de límite | Número mayor que 0 y hasta 999.999, con 2 decimales como máximo. |
  | Unidad | Solo cuantitativo o de límite | Texto libre corto, de 10 caracteres como máximo: "L", "páginas", "min"… |
  | Incremento | Solo cuantitativo o de límite | Número mayor que 0 y hasta 999.999, con 2 decimales como máximo. Por defecto, 1. |
  | Repetir cada semana | Sí | Activado por defecto. No se puede cambiar después de crearlo. |
  | Días programados | Solo recurrente | Al menos un día. Por defecto, todos. |
  | Recordatorios | No | Cero o más horas del día (ver 3.6). Un hábito de límite no tiene (RF-22). |
  | Color | No | Uno de una paleta de 12 colores, o ninguno. Por defecto, ninguno. Se elige con un botón redondo a la derecha del nombre, que muestra el color elegido (o un degradado de la paleta si no hay ninguno) y despliega la paleta debajo; al tocar un color, la paleta se pliega. Tocar el color elegido lo quita. |

  El hábito empieza el día que se está viendo al crearlo si es un día futuro, para poder planificar hábitos que empiecen un día concreto; el formulario lo indica con una línea discreta: "Empieza el 20 de noviembre de 2026". Creado desde el día actual o desde un día pasado, empieza el día actual. Si se creó desde un día pasado, al guardarlo la pantalla pasa al día actual, para que se vea el hábito recién creado. No aparece en los días anteriores a su inicio.

  Con "Repetir cada semana" activado es **recurrente** y toca en sus días programados. Desactivado, es **puntual**: sirve para una tarea que se hace una vez, como hacer la compra, y solo toca el día en que empieza. El interruptor está en la sección de los días y va activado por defecto, como en los objetivos (RF-42): si el usuario lo pasa por alto, el hábito vuelve a aparecer en lugar de desaparecer sin avisar. Al desactivarlo, los días desaparecen y en su lugar una línea discreta indica el día: "Solo hoy" o "Solo el sábado, 5 dic". Esa línea sustituye a la de "Empieza el…".

  Un hábito puntual funciona como uno recurrente en su día, con sus recordatorios y en el aviso de pendientes. Si no se cumple, se queda en su día como no cumplido y no pasa al siguiente.

- **RF-07.** *Retirado.* Los hábitos se gestionan desde un día en que tocan (RF-08). El listado de todos los hábitos queda fuera del alcance (sección 4).
- **RF-08.** El usuario puede editar cualquier dato de un hábito salvo el tipo y la repetición. Se edita desde sus opciones (RF-34), en cualquier día en que aparezca: pasado, actual o futuro.
  - Un hábito puntual conserva su día: el formulario no muestra los días programados, sino la línea que lo indica (RF-06). Cuando su día ha pasado, ya no se edita.
- **RF-52.** Un formulario de hábito, objetivo o meta con cambios sin guardar no se cierra por accidente: tanto el botón de cancelar (✕) como el gesto de deslizarlo hacia abajo piden confirmación ("Seguir editando" o "Descartar"). Sin cambios, se cierra directamente. Un selector de hora abierto cuenta como cambio, porque al guardar se añadiría su hora (RF-22).
- **RF-09.** Los cambios en un hábito (nombre, cantidad, días programados, recordatorios…) se aplican desde el día actual en adelante, se edite desde el día que se edite. Los días pasados conservan lo que se registró. Si se edita desde un día distinto del actual, el formulario lo indica con una línea discreta: "Los cambios se aplican desde hoy". Un hábito que aún no ha empezado (RF-06) es la excepción: sus cambios se aplican desde el día en que empieza, y el formulario lo indica si se edita desde otro día ("Los cambios se aplican desde el 20 de noviembre de 2026"). El nombre y el color son la excepción: identifican al hábito, así que cambian también en los días pasados. Si se quita de los días programados un día que ya tiene un registro, aunque se haya vuelto a 0, el hábito sigue apareciendo ese día para no ocultar lo apuntado y poder corregirlo, pero ese día ya no envía recordatorios ni aparece en los avisos de pendientes.
- **RF-10.** El usuario puede archivar un hábito. Archivar sirve para dejar de seguir un hábito sin perder lo que se hizo; por ejemplo, uno que ya forma parte de la rutina.
  - Deja de aparecer en los días siguientes y deja de recordarse, pero su historial se conserva y sigue visible en los días pasados. El día en que se archiva solo aparece si tiene un registro, aunque se haya vuelto a 0: así, desmarcarlo no lo oculta y se puede volver a marcar.
  - Archivar pide confirmación, porque no se puede deshacer: para retomar el hábito se crea uno nuevo.
  - En los días en que aparece, lo registrado se puede seguir corrigiendo, pero el hábito ya no se puede editar ni archivar (RF-34).
  - Un hábito puntual no se archiva: termina con su día (RF-06).
- **RF-11.** El usuario puede eliminar un hábito de forma permanente, tras una confirmación explícita. Eliminar sirve para borrarlo como si no hubiera existido: desaparece de todos los días, también de los pasados, junto con todo su historial. No se conserva nada de su contenido, ni en el dispositivo ni en la cuenta, y no vuelve aunque otro dispositivo tuviera cambios sin copiar.

### 3.4 Vista de un día

Es la pantalla principal de la aplicación (ver 3.1).

- **RF-12.** Al abrir la aplicación se muestra el **día actual**, con la lista de hábitos programados para ese día de la semana.
  - Los hábitos se muestran en dos grupos separados: los pendientes, pegados a la parte superior del recuadro, y los cumplidos, pegados a la parte inferior. El espacio libre que queda entre los dos los separa, y una línea fina marca el comienzo de los cumplidos cuando hay hábitos en los dos grupos. Si no caben, el recuadro se desplaza con scroll y los grupos siguen separados por un hueco y por esa línea.
  - Dentro de cada grupo, los hábitos se ordenan por sus recordatorios, como una agenda, para que arriba queden los que ya deberían estar hechos y los que tocan pronto:
    - En el día actual, primero van los hábitos cuyos recordatorios de hoy ya han sonado todos, por la hora del último. Después, los demás, por la hora de su próximo recordatorio: un hábito con varios recordatorios avanza al siguiente cada vez que suena uno.
    - En cualquier otro día, por la hora de su primer recordatorio.
    - Los que no tienen recordatorio van al final y, a igualdad, se mantiene el orden de creación.
    - El orden se calcula con la hora en que se muestra el día; con la aplicación abierta, la lista no se reordena sola al pasar las horas.
  - Un hábito de límite está en los pendientes en el día actual, y nunca cambia de grupo en él (RF-64).
  - Un hábito que se cumple, o que deja de estar cumplido, se marca al momento y se queda en su sitio un instante (algo más de medio segundo), durante el cual se atenúa o recupera su brillo poco a poco. Pasado ese tiempo sin tocar ningún hábito, se desplaza con una breve animación hasta el otro grupo, de modo que se vea por qué cambia de sitio. Cada toque vuelve a empezar la espera: mientras se siguen tocando hábitos, la lista no se mueve bajo el dedo. En el grupo de llegada ocupa el lugar que le corresponde por sus recordatorios, y el resto de la lista no se reordena.
  - Los cambios que llegan de fuera mientras se ve el día (desde un recordatorio o desde otro dispositivo) no mueven la lista: los hábitos pasan a su grupo la próxima vez que se muestra el día o tras la siguiente pausa en los toques.
  - Si llega la medianoche con la aplicación abierta, la pantalla pasa sola al nuevo día actual. Si se estaba viendo otro día (RF-18), se queda en él.
  - Al volver a la aplicación después de haber salido de ella se muestra de nuevo el día actual, aunque se estuviera viendo otro.
- **RF-13.** Cada hábito de la lista muestra su nombre y su estado:
  - Booleano: solo el nombre.
  - Cuantitativo: el nombre, lo acumulado y la cantidad (por ejemplo, "1,25 / 2 L").
  - De límite: el nombre, lo disponible y la cantidad (por ejemplo, "2 / 3 dulces"). Al superar la cantidad, lo que se ha pasado, con un signo más: "+1 / 3 dulces".
  - En todos, un hábito cumplido se muestra atenuado.
  - Un hábito con color lleva delante del nombre una circunferencia de ese color que se va rellenando, como las agujas de un reloj desde las 12, a medida que avanza el progreso del día. Un hábito booleano la tiene vacía o llena; uno cuantitativo, en proporción a lo acumulado sobre la cantidad, y llena al alcanzarla o superarla. Uno de límite va al revés: empieza llena y se vacía en proporción a lo disponible sobre la cantidad, hasta quedar vacía al llegar a la cantidad o superarla. Si algún hábito del día tiene color, los que no lo tienen dejan ese hueco vacío, para que los nombres queden alineados; si ninguno lo tiene, no hay circunferencias.
- **RF-14.** Un hábito booleano se marca y desmarca con un toque.
- **RF-15.** Un hábito cuantitativo o de límite suma su incremento con un toque; en uno de límite, el toque apunta lo consumido y lo disponible baja. Desde sus opciones (RF-34) también se puede restar el incremento o escribir la cantidad exacta. Lo acumulado nunca baja de 0 y admite 2 decimales como máximo.
- **RF-16.** Un hábito cuantitativo cuenta como cumplido cuando lo acumulado alcanza la cantidad. Se puede superar.
- **RF-64.** Un **hábito de límite** sirve para hacer algo menos, no más: "Dulces: 3" son los dulces que se pueden comer como mucho en un día, idealmente ninguno.
  - Cuenta como cumplido si, al terminar el día, lo acumulado no supera la cantidad. Llegar justo a ella también lo cumple (0 / 3).
  - En el día actual y en los futuros está pendiente, aunque no quede nada disponible o se haya superado la cantidad: hay algo que hacer, aguantar las ganas hasta que acabe el día. Verlo arriba al abrir la aplicación sirve en sí mismo de recordatorio.
  - En los días pasados está cumplido o no según lo consumido, y se muestra en su grupo (RF-12).
  - Se puede superar la cantidad, para que lo apuntado sea fiel a lo que pasó (principio 4).
  - La cantidad exacta (RF-34) es lo consumido, que es lo que el usuario sabe ("he comido 2"), no lo disponible.
  - Un objetivo semanal y una meta también pueden ser de límite, con la semana o la fecha límite en lugar del día (RF-47, RF-59, RF-62).
- **RF-39.** Los toques sobre la lista se notan en la mano, con las mismas vibraciones que usa el propio sistema del teléfono:
  - El toque que cumple un hábito (marcar uno booleano o alcanzar la cantidad de uno cuantitativo) da la vibración de tarea terminada.
  - El toque que supera la cantidad de un hábito de límite da la vibración de aviso del sistema, y los siguientes también: se nota en la mano que se ha pasado.
  - Cualquier otro toque que apunta algo (sumar sin llegar a la cantidad, superarla en uno cuantitativo, apuntar en uno de límite sin superarla o desmarcar) da un toque sutil.
  - Mantener pulsado un hábito para abrir sus opciones (RF-34) da un golpe ligero, como los menús del sistema.
  - Nada más vibra: ni el menú, ni el calendario, ni lo que se hace desde las opciones. Si el usuario ha desactivado las vibraciones del sistema, la aplicación tampoco vibra.
- **RF-17.** Un hábito aparece en los días programados a partir del día en que empieza (RF-06), nunca en días anteriores. Un hábito puntual solo aparece ese día.
- **RF-34.** Al mantener pulsado un hábito se abren sus opciones. Las que aparecen dependen del día y del hábito:

  | Opción | Hoy y días pasados | Días futuros | Hábito archivado |
  |--------|--------------------|--------------|------------------|
  | Restar el incremento (solo cuantitativo o de límite) | Sí | No | Sí |
  | Escribir la cantidad exacta (solo cuantitativo o de límite) | Sí | No | Sí |
  | Editar (RF-08) | Sí, salvo un hábito puntual de un día pasado | Sí | No |
  | Archivar (RF-10) | Sí, salvo un hábito puntual | Sí, salvo un hábito puntual | No |
  | Eliminar (RF-11) | Sí | Sí | Sí |

  - Las opciones se despliegan desde abajo, como el menú (RF-32), y se cierran igual. Arriba muestran el nombre del hábito y, si es cuantitativo o de límite, lo que lleva, como en la lista (RF-13).
  - Al restar el incremento, las opciones siguen abiertas para poder repetirlo; las demás las cierran.
  - La cantidad exacta se escribe en un diálogo del sistema, que parte de lo que lleva el hábito. Si lo escrito no es una cantidad válida, el diálogo vuelve a pedirla e indica el motivo.

### 3.5 Navegación entre días

- **RF-18.** El usuario cambia de día eligiendo una fecha en el calendario (RF-31):
  - El calendario muestra un mes en cuadrícula, solo con el número de cada día. Encima van el mes y el año y, sobre cada columna, la inicial del día de la semana. Las semanas empiezan en lunes.
  - Se abre en el mes del día que se está viendo.
  - Deslizar hacia la izquierda o hacia la derecha dentro del calendario cambia de mes.
  - El día actual y el día que se está viendo se distinguen del resto.
  - Al tocar un día, el calendario se cierra y la pantalla principal muestra ese día. Se puede elegir cualquier día, pasado o futuro.

  No hay otra forma de pasar al día anterior o al siguiente: consultar otros días es algo puntual, y lo habitual es el día actual.
- **RF-19.** Los **días pasados** se pueden consultar y editar sin límite de antigüedad, con las mismas acciones que el día actual.
- **RF-20.** Los **días futuros** se pueden consultar (qué hábitos tocarán), pero no se pueden marcar.
- **RF-21.** Al tocar la fecha mientras se está viendo otro día, se vuelve al día actual.

### 3.6 Recordatorios

- **RF-22.** Cada hábito puede tener cero, una o varias horas de recordatorio. Cada hora se fija con precisión de minuto y un hábito no puede repetir la misma hora. Si se guarda el hábito con el selector de hora abierto, la hora elegida se añade; para no añadirla está "Descartar".
  - Un hábito de límite no tiene recordatorios, y su formulario no los ofrece: no hay nada que hacer a una hora concreta, sino aguantarse todo el día, y verlo entre los pendientes ya lo recuerda (RF-64).
- **RF-23.** Un recordatorio solo se envía los días programados del hábito.
- **RF-24.** Si el hábito ya está cumplido ese día, sus recordatorios pendientes de ese día no se envían, tampoco los pospuestos. Un hábito cuantitativo que ha avanzado sin llegar a la cantidad sí se recuerda, y el recordatorio indica lo que lleva y la cantidad (por ejemplo, "llevas 1 de 2 L").
- **RF-25.** Desde el propio recordatorio, sin abrir la aplicación, el usuario puede:
  - **Booleano:** marcarlo como cumplido.
  - **Cuantitativo:** sumar el incremento.
  - **Ambos:** posponerlo 1 hora. El tiempo es el mismo para todos los hábitos. Un recordatorio no sale del día de su hábito, así que los de las 23:00 en adelante no ofrecen este botón. Si se usa pasadas las 23:00 el de un recordatorio anterior, no se vuelve a enviar.

  iOS solo muestra estos botones al mantener pulsada la notificación, así que los recordatorios lo explican con una línea ("Mantén pulsado para marcarlo o posponerlo", o "para sumar o posponerlo" en un cuantitativo, sin "o posponerlo" en los que no pueden posponerse). La línea deja de aparecer en cuanto el usuario usa un botón por primera vez y, si no llega a usarlo, a los 7 días del primer recordatorio. Es una ayuda del dispositivo: no se sincroniza con la cuenta.
- **RF-26.** Al tocar el recordatorio (fuera de sus botones), se abre la aplicación en el día actual, en la página de Hábitos, aunque se hubiera dejado en otra.
- **RF-27.** Los recordatorios funcionan sin conexión.
- **RF-37.** Además de los recordatorios de cada hábito, la aplicación envía cada día un **aviso de pendientes**, por defecto a las 21:00. Así se le recuerda al usuario lo que aún no ha hecho, también los hábitos que no tienen recordatorios, y no se olvida de registrar lo que ya ha hecho. La hora por defecto es tardía a propósito: aún da tiempo a hacer algo y cubre casi todo lo que hay que apuntar.
  - El aviso solo se envía si a esa hora quedan hábitos del día sin cumplir. Cuentan todos los pendientes, también los cuantitativos a medias y los que aún tienen un recordatorio más tarde, salvo los de límite: no hay nada que hacer ni que apuntar, y contarlos haría llegar el aviso todos los días, con lo que se acabaría ignorando.
  - El aviso dice cuántos hábitos quedan y los nombra en el orden habitual de la vista del día (RF-12), aunque la lista se haya ordenado de otra forma (RF-65). Si son muchos o tienen nombres largos, la lista se recorta (por ejemplo, "Leer, Beber agua, Correr y 2 más").
  - Al tocarlo se abre la aplicación en el día actual, como un recordatorio (RF-26). No tiene botones, porque reúne varios hábitos.
  - En Ajustes, el usuario puede desactivar el aviso y cambiar su hora, con precisión de minuto, como un recordatorio (RF-22). El cambio se aplica en el momento: si la nueva hora de hoy aún no ha pasado, el aviso de hoy ya llega a esa hora.
  - Mientras está desactivado, Ajustes lo dice con una línea discreta ("No recibirás el aviso de lo que te queda por hacer o apuntar") y no muestra la hora. Al volver a activarlo, recupera la última hora elegida.
  - La elección es del dispositivo, como la ayuda del gesto (RF-25): no se sincroniza con la cuenta y no se borra al cerrar sesión. En otro dispositivo, o al reinstalar la aplicación, vuelve a la hora por defecto.
- **RF-51.** Los recordatorios se preparan con antelación y el teléfono solo guarda un número limitado, así que se acabarían sin avisar si la aplicación no se abre en muchos días. Para que eso no ocurra, el último de los avisos preparados es un **aviso final**: "Abre Hábitos para seguir recibiendo tus recordatorios".
  - Llega a las 12:00 del día anterior al último aviso preparado, para que al abrir la aplicación a tiempo no se pierda ninguno. Si esa hora ya ha pasado, llega junto con el último aviso.
  - Abrir la aplicación, usar un botón de un recordatorio o que la aplicación se actualice sola lo aplaza, así que con un uso normal nunca llega.
  - Al tocarlo se abre la aplicación en el día actual, como un recordatorio (RF-26). No tiene botones.
- **RF-35.** La aplicación pide permiso para enviar recordatorios la primera vez que se abre. Si el usuario lo deniega, no se le vuelve a pedir al abrirla.
- **RF-36.** Si los recordatorios no están permitidos, al guardar un hábito con recordatorios (al crearlo o al editarlo) se avisa al usuario con un diálogo del sistema, que explica que no los recibirá y ofrece abrir los ajustes del teléfono para activarlos. El hábito se guarda igualmente, con sus recordatorios, y estos empiezan a funcionar en cuanto se da el permiso, sin tener que volver a editarlo.

  En general, si una acción necesita un permiso que el usuario ha denegado, el aviso aparece en ese momento, no al abrir la aplicación.

### 3.7 Disponibilidad y datos

- **RF-28.** Todas las funciones de registro (marcar, sumar, consultar días) funcionan sin conexión. Los cambios se sincronizan con la cuenta cuando vuelve la conexión.
- **RF-29.** Se conserva el historial completo de registros desde el primer día. Con él se calculan las estadísticas (3.10).
- **RF-53.** El usuario puede saber si sus datos están a salvo en su cuenta.
  - Ajustes muestra el **estado de la copia**: cuándo se copiaron por última vez ("Copiado en tu cuenta hace 5 min") o que hay cambios pendientes de copiar.
  - Si hay cambios que llevan 3 días o más sin poder copiarse, Ajustes y la pantalla principal lo dicen con una línea discreta ("Sin copiar en tu cuenta desde hace 3 días. Comprueba la conexión."), hasta que se copien.
  - Si un cambio no se puede guardar en el dispositivo, un diálogo lo avisa, para que el usuario no crea que está guardado.
- **RF-54.** Ajustes muestra, al final y de forma discreta, la **versión de la aplicación** que está funcionando ("Versión 0.2.0"). Cada publicación tiene una versión nueva, así que basta mirarla para saber si la aplicación ya se ha actualizado.

### 3.8 Objetivos semanales

Un objetivo semanal se mide por la semana completa, de lunes a domingo: cuenta lo mismo si se hace en un día o en cinco. Por ahora es independiente de los hábitos.

- **RF-42.** El usuario puede crear un objetivo semanal con estos datos:

  | Dato | Obligatorio | Notas |
  |------|-------------|-------|
  | Nombre | Sí | Texto corto, de 40 caracteres como máximo. |
  | Tipo | Sí | Sí o no, cantidad o límite (RF-64). No se puede cambiar después de crearlo. |
  | Cantidad | Solo cantidad o límite | Número mayor que 0 y hasta 999.999, con 2 decimales como máximo. En uno de límite, lo que no se debe superar en la semana ("Cenas fuera: 2"). |
  | Unidad | Solo cantidad o límite | Texto libre corto, de 10 caracteres como máximo: "h", "veces", "km"… |
  | Incremento | Solo cantidad o límite | Número mayor que 0 y hasta 999.999, con 2 decimales como máximo. Por defecto, 1. |
  | Repetir cada semana | Sí | Activado por defecto. No se puede cambiar después de crearlo. |
  | Color | No | Uno de la paleta de los hábitos (RF-06), o ninguno. |

  Con "Repetir cada semana" activado es **recurrente**; desactivado, **puntual**. Va activado por defecto porque, si el usuario lo pasa por alto, el objetivo vuelve a aparecer a la vista en lugar de desaparecer sin avisar. El formulario indica con una línea discreta qué va a pasar: "Se repite cada semana" (o "Se repite cada semana desde la del 16–22 nov", si empieza en una semana futura) o "Solo la semana del 16–22 nov".

  El objetivo empieza en la semana que se está viendo si es futura. Creado desde la semana actual o desde una pasada, empieza en la actual. Si se creó desde una semana pasada, al guardarlo la pantalla pasa a la semana actual, para que se vea el objetivo recién creado.
- **RF-43.** El usuario puede editar cualquier dato de un objetivo salvo el tipo y la repetición.
  - El nombre y el color cambian también en las semanas pasadas.
  - La cantidad, la unidad y el incremento se aplican desde la semana actual, o desde su primera semana si aún no ha empezado. Las semanas pasadas conservan los suyos. Si se edita desde otra semana, el formulario indica desde cuándo se aplican.
  - Un objetivo puntual de una semana pasada y un objetivo archivado ya no se editan.
- **RF-44.** El usuario puede archivar un objetivo recurrente para dejar de seguirlo sin perder lo conseguido.
  - Deja de aparecer en las semanas siguientes. La semana en que se archiva solo aparece si tiene un registro, aunque se haya vuelto a 0: así, quitar lo apuntado no lo oculta y se puede volver a apuntar.
  - Archivar pide confirmación, porque no se puede deshacer.
  - Un objetivo puntual no se archiva: termina con su semana.
- **RF-45.** El usuario puede eliminar un objetivo de forma permanente, tras una confirmación explícita. Desaparece de todas las semanas junto con lo apuntado, y como en RF-11 no se conserva nada de su contenido.
- **RF-46.** La página semanal muestra los objetivos de la semana que se está viendo, cada uno con su nombre y su progreso, en dos grupos como los hábitos (RF-12): los pendientes arriba y los conseguidos abajo.
  - El progreso se muestra como en los hábitos (RF-13): uno de cantidad, con lo acumulado y la cantidad ("2 / 5 h"), y uno de límite, con lo disponible ("1 / 2 cenas", o "+1 / 2 cenas" si se ha pasado).
- **RF-47.** Un objetivo de sí o no se marca y desmarca con un toque, y uno de cantidad o de límite suma su incremento. Uno de cantidad se consigue al alcanzar la cantidad, que se puede superar.
  - Uno de límite funciona como un hábito de límite (RF-64), con la semana en lugar del día: está pendiente durante la semana actual y en las futuras, aunque se haya superado la cantidad, y nunca cambia de grupo en ellas. Al terminar la semana, se consigue si lo acumulado no supera la cantidad.
  - Se guarda un único total por objetivo y semana, sin el día en que se hizo.
  - Se puede apuntar en la semana actual y en las pasadas, no en las futuras.
- **RF-50.** Al mantener pulsado un objetivo se abren sus opciones, igual que en un hábito (RF-34). Las que aparecen dependen de la semana y del objetivo:

  | Opción | Cuándo aparece |
  |--------|----------------|
  | Restar el incremento (solo cantidad o límite) | En la semana actual y en las pasadas |
  | Escribir la cantidad exacta (solo cantidad o límite) | En la semana actual y en las pasadas |
  | Editar (RF-43) | Salvo en un objetivo puntual de una semana pasada o en uno archivado |
  | Archivar (RF-44) | Solo en un objetivo recurrente sin archivar |
  | Eliminar (RF-45) | Siempre |
- **RF-48.** Al terminar la semana, un objetivo recurrente empieza la siguiente de cero. Un objetivo puntual sin conseguir se queda en su semana como no conseguido y no pasa a la siguiente.
- **RF-49.** La aplicación envía un **aviso de progreso** los jueves a las 20:00 y los domingos a las 11:00.
  - Solo se envía si a esa hora quedan objetivos de la semana sin conseguir. Un objetivo archivado no cuenta, aunque siga a la vista esa semana por tener algo apuntado (RF-44). Uno de límite tampoco, como en el aviso de pendientes (RF-37): no hay nada que hacer, y contarlo haría llegar el aviso todas las semanas.
  - El título dice cuántos quedan ("Te quedan 3 objetivos") y el texto los nombra en el orden habitual de la página semanal (RF-65), los de cantidad con lo que llevan y los de sí o no solo con su nombre (por ejemplo, "Proyectos 2 de 5 h · Correr 1 de 3 · Llamar a casa"). Si son muchos, la lista se recorta como en RF-37 ("… y 2 más").
  - Al tocarlo se abre la aplicación en la página semanal de la semana actual, aunque se toque más tarde y la semana del aviso ya haya terminado. No tiene botones, porque reúne varios objetivos.
  - Las horas son fijas.

### 3.9 Metas

Una meta es algo que el usuario quiere conseguir antes de una fecha límite, a largo plazo: correr una media maratón, leer 24 libros en el año. Sirve para no perder de vista hacia dónde se va, no para el registro diario. Por ahora es independiente de los hábitos y de los objetivos semanales.

- **RF-55.** El usuario puede crear una meta con estos datos:

  | Dato | Obligatorio | Notas |
  |------|-------------|-------|
  | Nombre | Sí | Texto corto, de 40 caracteres como máximo. |
  | Tipo | Sí | Sí o no, cantidad o límite (RF-64). No se puede cambiar después de crearla. |
  | Cantidad | Solo cantidad o límite | Número mayor que 0 y hasta 999.999, con 2 decimales como máximo. En una de límite, lo que no se debe superar hasta la fecha límite ("Ropa: 500 €"). |
  | Unidad | Solo cantidad o límite | Texto libre corto, de 10 caracteres como máximo: "libros", "km"… |
  | Incremento | Solo cantidad o límite | Número mayor que 0 y hasta 999.999, con 2 decimales como máximo. Por defecto, 1. |
  | Fecha límite | Sí | Un día posterior a aquel en que empieza la meta. No tiene valor por defecto, para que se elija a conciencia. |
  | Color | No | Uno de la paleta de los hábitos (RF-06), o ninguno. |

  El formulario indica con una línea discreta cuánto tiempo da la fecha elegida ("Quedan 217 días"), para que un día o un año equivocados salten a la vista antes de guardar.

  La meta empieza el día que se está viendo si es futuro. Creada desde el día actual o desde uno pasado, empieza el día actual. Si se creó desde un día pasado, al guardarla la pantalla pasa al día actual, para que se vea la meta recién creada.
- **RF-56.** El usuario puede editar cualquier dato de una meta salvo el tipo.
  - Una meta tiene un único total y no se divide en periodos, así que los cambios se aplican a toda ella, sin versiones: si se cambia la cantidad, la meta pasa a estar conseguida o pendiente según lo acumulado.
  - La nueva fecha límite tiene que ser posterior al día en que empieza la meta y no puede ser anterior al día actual.
  - Una meta cuya fecha límite ya ha pasado ya no se edita.
- **RF-57.** El usuario puede eliminar una meta de forma permanente, tras una confirmación explícita. Desaparece junto con lo apuntado y, como en RF-11, no se conserva nada de su contenido. Las metas no se archivan: terminan en su fecha límite (RF-61).
- **RF-58.** La página de **Metas** tiene la misma estructura que las de Hábitos y Objetivos semanales. Su título es "Metas" y, si se está viendo otro día, también ese día, como en RF-30 ("Metas · Martes, 10 nov").
  - Muestra las metas en curso el día que se está viendo: desde el día en que empiezan hasta su fecha límite, ambos incluidos.
  - Están en dos grupos, como los hábitos (RF-12): las pendientes arriba y las conseguidas abajo. Dentro de cada grupo, primero la fecha límite más próxima y, a igualdad, el orden de creación.
  - Cada meta muestra su nombre y su progreso como un objetivo semanal (RF-46). Las pendientes indican además lo que queda hasta su fecha límite desde el día que se está viendo ("quedan 40 días", "queda 1 día", "último día"). Las conseguidas se muestran atenuadas.
  - Mientras no haya metas, el recuadro indica que todavía no hay ninguna y cómo crear una. Si las hay, pero ninguna en curso ese día, lo dice.
- **RF-59.** Una meta de sí o no se marca y desmarca con un toque, y una de cantidad o de límite suma su incremento. Una de cantidad se consigue al alcanzar la cantidad, que se puede superar.
  - Una de límite funciona como un hábito de límite (RF-64), hasta la fecha límite: está pendiente mientras está en curso, aunque se haya superado la cantidad. Al pasar su fecha límite, se consigue si lo acumulado no supera la cantidad (RF-61).
  - Se guarda un único total por meta, sin el día en que se hizo.
  - Se puede apuntar viendo un día en que la meta está en curso, siempre que no sea futuro. Así, si se olvidó apuntarla antes de su fecha límite, se puede hacer desde el calendario.
  - Los toques vibran como en los hábitos (RF-39).
- **RF-60.** Al mantener pulsada una meta se abren sus opciones, igual que en un hábito (RF-34):

  | Opción | Cuándo aparece |
  |--------|----------------|
  | Restar el incremento (solo cantidad o límite) | Cuando se puede apuntar (RF-59) |
  | Escribir la cantidad exacta (solo cantidad o límite) | Cuando se puede apuntar (RF-59) |
  | Editar (RF-56) | Salvo si su fecha límite ya ha pasado |
  | Eliminar (RF-57) | Siempre |
- **RF-61.** Al pasar su fecha límite, una meta se queda como conseguida o no conseguida y deja de aparecer en los días siguientes. Sigue visible en los días en que estuvo en curso.
- **RF-62.** Una meta de cantidad o de límite pendiente indica en la página de Metas, junto a lo que queda (RF-58), cómo va frente a su **ritmo**: "al día", "2 libros por detrás" o "3 libros por delante"; en una de límite, "al día", "40 € de más" o "60 € de margen".
  - El ritmo reparte la cantidad a partes iguales entre los días de la meta, del primero a la fecha límite, ambos incluidos. A estas alturas tendría que llevarse la parte de los días ya terminados: el día en curso aún no cuenta, así que el primer día el ritmo es 0.
  - Solo se dice "por detrás" o "por delante" si la diferencia llega al menos a un incremento, y se indica en incrementos enteros, redondeando hacia abajo. Por debajo de un incremento, la meta va "al día": un día sin apuntar no debe parecer un retraso.
  - Se muestra solo viendo el día actual. Lo acumulado es un único total, sin el día en que se hizo (RF-59), así que en otro día no se sabría cuánto se llevaba entonces.
  - Una meta de sí o no no tiene ritmo: le basta con lo que queda. Una meta conseguida tampoco lo indica.
  - Es un reparto uniforme a propósito. Una meta que no avanza de forma lineal, como un entrenamiento que va de menos a más, puede ir "por detrás" sin que sea un problema.
  - En una meta de límite el ritmo es lo que se podría llevar consumido sin pasarse, y cuenta también el día en curso, porque su parte ya se puede gastar: el primer día ya admite la parte de ese día. Va "de más" si lo acumulado supera el ritmo, y "de margen" si se queda por debajo, con la misma regla de incrementos enteros. Lo sigue indicando aunque haya superado la cantidad, hasta su fecha límite.
- **RF-63.** La aplicación envía un **aviso de metas** los lunes a las 20:00, solo si a esa hora alguna meta en curso necesita atención:
  - una meta de cantidad pendiente que va por detrás de su ritmo (RF-62),
  - una meta de límite que va de más frente a su ritmo (RF-62), o
  - una meta de sí o no pendiente a la que le quedan 7 días o menos, incluido el último.

  El título es "Cómo van tus metas" y el texto nombra esas metas en el orden habitual de la página de Metas (RF-65): las de cantidad con lo que llevan y cuánto les falta para ir al día, las de límite con lo que han consumido y cuánto llevan de más, y las de sí o no con lo que queda (por ejemplo, "Leer 8 de 24 libros, 2 por detrás · Ropa 340 de 500 €, 40 de más · Media maratón, quedan 5 días"). Si son muchas, la lista se recorta como en RF-37 ("… y 2 más"). El aviso informa sin culpabilizar: no se avisa de ir por delante, que ya se ve en la página.

  Al tocarlo se abre la aplicación en la página de Metas, en el día actual. No tiene botones, porque reúne varias metas. La hora es fija.

### 3.10 Estadísticas

Las estadísticas devuelven lo registrado: cuánto se cumplen los hábitos y qué patrones hay en ello, para que apuntar sirva también para darse cuenta. Por ahora solo tratan los hábitos; los objetivos semanales y las metas ya muestran su progreso en su página.

- **RF-66.** Las estadísticas se abren desde el menú (RF-32), en cualquier horizonte, y se cierran como Ajustes. Su título es "Estadísticas".
- **RF-67.** El **porcentaje de cumplimiento** es la parte de los **días que tocan** en que el hábito se cumplió.
  - Un día toca si el hábito aparece ese día en la vista del día (RF-10, RF-17) y está en los días programados de la versión vigente entonces (RF-09). Si se cambian los días programados, cada día cuenta con los que tocaban entonces. Un día en que el hábito aparece solo por tener un registro, sin estar programado, no cuenta.
  - Solo cuentan los días terminados: el día actual no, para que el porcentaje no baje cada mañana y porque un hábito de límite no se cumple hasta que acaba el día (RF-64).
  - Un día cuenta como cumplido si lo estaba en la vista del día (RF-16, RF-64): un hábito cuantitativo a medias no está cumplido, y uno de límite sin superar su cantidad sí, aunque no se apuntara nada. Un día sin nada apuntado en un hábito booleano o cuantitativo cuenta como no cumplido.
  - Un hábito archivado cuenta los días en que tocó, hasta que se archivó. Uno eliminado no cuenta en nada (RF-11). Un hábito puntual cuenta su único día.
  - El porcentaje de varios hábitos suma todos sus días: de todas las veces que tocaba alguno de ellos, la parte en que se cumplió. No es la media de sus porcentajes, para que un hábito de un solo día no pese como uno diario.
  - Se muestra en números enteros, junto a las veces en que se basa: "82 %" y, debajo, "96 de 120". Solo es 100 % si se cumplieron todas y solo es 0 % si no se cumplió ninguna; el resto se redondea, sin llegar a esos extremos.
  - Si en el periodo no hay ningún día que toque, en lugar del porcentaje se indica que aún no hay días terminados.
- **RF-68.** Arriba de la pantalla, una fila con tres opciones elige el **periodo**: "30 días", "90 días" y "Todo". Los periodos acaban el día anterior al actual, el último día terminado: "30 días" son los 30 días hasta ayer, y "Todo", desde el primer día de cualquier hábito. La opción elegida se distingue del resto.
  - Las estadísticas se abren siempre con "30 días": el mes reciente es lo que más dice de cómo se va, y un porcentaje de todo el historial apenas se mueve.
  - El periodo se aplica a todo lo que muestra la pantalla, también al detalle de un hábito (RF-70), salvo a los patrones (RF-71).
- **RF-69.** Debajo del periodo, la pantalla muestra:
  - **El porcentaje de cumplimiento de todos los hábitos** del periodo, en grande (RF-67).
  - **Una fila con los colores** de los hábitos que cuentan en el periodo, en el orden de la paleta (RF-06). Al tocar un color, el porcentaje, la lista y los patrones pasan a ser solo los de los hábitos de ese color, y el color tocado se distingue. Tocar otro color cambia a ese, y tocar el elegido vuelve a todos los hábitos, como al elegir el color de un hábito (RF-06). Si ningún hábito tiene color, la fila no aparece. Al cambiar de periodo, si el color elegido ya no tiene hábitos que cuenten, se vuelve a todos.
  - **La lista de hábitos** que cuentan, cada uno con su color (RF-13) y su porcentaje. Va del porcentaje más bajo al más alto, para que primero se vea lo que pide atención, y a igualdad, por el nombre (RF-65). Un hábito archivado lo indica con una palabra discreta: "archivado".
  - Los hábitos puntuales cuentan en el porcentaje de todos y en el de su color, pero no aparecen en la lista: son tareas de un día, y llenarían la lista de porcentajes de 0 o de 100.
  - **Los patrones** (RF-71).
  - Si no hay ningún hábito, la pantalla indica que todavía no hay ninguno y cómo crear uno, como la página de Hábitos.
- **RF-70.** Al tocar un hábito de la lista se despliega su detalle desde abajo, como sus opciones (RF-34), y se cierra igual. Muestra:
  - su nombre y su porcentaje de cumplimiento en el periodo, con las veces en que se basa (RF-67);
  - una barra por día de la semana, de lunes a domingo, con el porcentaje de ese día de la semana. Un día de la semana sin días que toquen en el periodo se deja vacío y atenuado, sin porcentaje;
  - sus patrones (RF-71).
- **RF-71.** Los **patrones** señalan lo que se repite en lo registrado. Se buscan siempre en las **últimas 12 semanas** (los 84 días terminados hasta ayer), sea cual sea el periodo elegido: hacen falta varias semanas para ver una regularidad, y un periodo de 30 días solo tiene 4 de cada día de la semana. La sección lo indica: "En las últimas 12 semanas". Solo se dice lo que tiene suficientes días detrás, porque un patrón falso haría desconfiar de los verdaderos. Hay tres tipos:
  - **Día flojo de un hábito:** un día de la semana en que un hábito recurrente sin archivar se cumple bastante menos que el resto. Hacen falta al menos 4 días que toquen ese día de la semana, al menos 3 de ellos sin cumplir, y que su porcentaje quede al menos 30 puntos por debajo del de los demás días del hábito. Si hay varios, solo se indica el que más se aleja; a igualdad, el primero de la semana. Dice cuántas veces se cumplió: "Leer se te resiste los martes: 2 de 8". En un hábito de límite dice cuántas veces se pasó: "Dulces se te resiste los sábados: te pasaste 5 de 8".
  - **Día flojo en general:** un día de la semana en que el conjunto de los hábitos que se ven (todos o los de un color, RF-69) se cumple bastante menos que el resto. Hacen falta al menos 8 días que toquen ese día de la semana, contando todos los hábitos, y que su porcentaje quede al menos 20 puntos por debajo del de los demás días. Como en el anterior, solo el que más se aleja: "Los domingos cumples menos: 45 % frente a 80 %". No aparece en el detalle de un hábito, donde ya está su día flojo.
  - **Tendencia de un hábito:** un hábito recurrente sin archivar que en las últimas 4 semanas se cumple bastante más o bastante menos que en las 8 anteriores. Hacen falta al menos 8 días que toquen en cada tramo y una diferencia de al menos 25 puntos: "Meditar ha bajado del 90 % al 60 % en las últimas 4 semanas", o "Correr ha subido del 40 % al 85 %". Se indica también la subida, para que los patrones no sean solo malas noticias.
  - Se muestran como mucho 5, de mayor a menor diferencia de puntos; a igualdad, primero el día flojo en general y después por el nombre del hábito. En el detalle de un hábito, solo los suyos.
  - Si ningún hábito de los que se ven tiene aún 4 semanas de días terminados, la sección indica que aún no hay datos suficientes para encontrar patrones. Si los hay, pero no se encuentra ninguno, indica que no hay ningún patrón destacable.
  - Como los avisos (RF-63), los patrones informan sin culpabilizar: describen lo que pasó, sin consejos ni reproches.

## 4. Fuera del alcance

Funcionalidades descartadas por ahora, en orden aproximado de interés:

1. Más estadísticas (3.10): rachas, calendario de actividad, gráficos de cantidad, estadísticas de los objetivos semanales y de las metas, y avisos con los patrones. Los patrones que dependen de la hora ("lo haces tarde") necesitarían guardar a qué hora se apunta cada registro, y hoy no se guarda.
2. Widget en la pantalla de inicio para marcar hábitos.
3. Más tipos de frecuencia en los hábitos. "3 veces por semana" se cubre con un objetivo semanal (ver [3.8](#38-objetivos-semanales)), y una tarea de un día, con un hábito puntual (RF-06).
4. Tareas que pasan al día siguiente hasta que se hacen. Un hábito puntual sin cumplir se queda en su día (RF-06): arrastrarlo sería una lista de tareas, otro concepto.
5. Más tipos de hábito, de objetivo semanal y de meta. Un límite de 0 ("no fumar") también queda fuera: es un sí o no en negativo y merece su propio diseño (RF-64).
6. Reordenar manualmente los hábitos.
7. Automatizaciones (registrar hábitos sin intervención del usuario).
8. Compartir o comparar hábitos con amigos.
9. Reloj inteligente.
10. Reactivar un hábito archivado conservando su historial. Hoy se crea un hábito nuevo (RF-10).
11. Un listado de todos los hábitos, independiente del día. Solo haría falta si aparecen acciones que no encajan en las opciones de un hábito (RF-34), como reactivar archivados o reordenar.
12. Pasar al día anterior o al siguiente sin abrir el calendario.
13. Accesibilidad con lector de pantalla (VoiceOver): acciones equivalentes a los gestos para quien no puede verlos.
14. Carrusel circular: que al deslizar desde el último horizonte se vuelva al primero (RF-33).
15. Un tutorial que explique los gestos de la aplicación, también el paso entre horizontes.
16. Hitos intermedios en las metas: pasos que se van cumpliendo hasta conseguirla (RF-55).
17. Vincular las metas con hábitos y objetivos semanales (ver [Vínculo entre horizontes](#vínculo-entre-horizontes)).

## 5. Preguntas abiertas

Puntos a decidir antes de implementar la parte correspondiente. Ahora mismo no queda ninguno: los últimos, si la cuenta es obligatoria y qué pasa con los datos del dispositivo al iniciar y cerrar sesión, se resolvieron en RF-01, RF-03 y RF-38.

## 6. Visión a futuro: tres horizontes

> **Los tres horizontes ya tienen sus requisitos:** los hábitos en las secciones 3.1 a 3.7, los objetivos semanales en la [3.8](#38-objetivos-semanales) y las metas en la [3.9](#39-metas). Lo que sigue siendo solo una idea es el vínculo entre ellos, que se concretará cuando el desarrollo avance.

La aplicación podría organizarse en tres partes, una por cada horizonte de tiempo. Cada una responde a una pregunta distinta:

| Horizonte | Parte | Pregunta | Para qué sirve | Ejemplo |
|-----------|-------|----------|----------------|---------|
| Diario | **Hábitos** | ¿Qué hago hoy? | Mantener un orden en el día | Tomar el sol, leer 20 minutos |
| Corto plazo | **Objetivos semanales** | ¿Cómo voy esta semana? | Ver el progreso de la semana | Dedicar 5 horas a proyectos personales |
| Largo plazo | **Metas** | ¿Hacia dónde voy? | Mantener el foco y no desviarse del camino | Correr una media maratón, terminar una aplicación antes de una fecha |

### Hábitos

Es lo que define el MVP (secciones 3.1 a 3.7) y la base de las otras dos partes. Se empieza por aquí.

### Objetivos semanales

Definidos en la sección [3.8](#38-objetivos-semanales).

### Metas

Definidas en la sección [3.9](#39-metas).

### Vínculo entre horizontes

Los tres horizontes podrían relacionarse: una meta se consigue con objetivos semanales y hábitos (la media maratón se prepara corriendo varias veces por semana). Vincularlos daría sentido al registro diario, porque mostraría **para qué** se hace cada cosa. El vínculo sería opcional. Es una idea valorada, pendiente de definir.

### Puntos a tener en cuenta

- **Estructura.** Cada horizonte es una página de la pantalla principal, y se pasa de una a otra deslizando hacia los lados (RF-33). Todas siguen la estructura de la sección 3.1: arriba el periodo (el día, la semana…), en el centro el recuadro con la lista y debajo el menú, cuya opción "Crear" crearía un elemento del horizonte que se esté viendo.
- **Recordatorios en cada horizonte.** Siguiendo el principio de que el recordatorio es el punto fuerte, cada parte podría tener los suyos: a una hora para los hábitos, de progreso para la semana ("llevas 2 de 5 horas y es jueves") y de cuenta atrás para el largo plazo ("quedan 40 días").
- **Minimalismo.** Cada parte nueva tendrá que justificar su presencia cuando llegue, como cualquier otra funcionalidad.
- **Visión del producto.** Hoy el problema que se resuelve es el olvido. Con los tres horizontes se ampliaría a no perder de vista lo que uno quiere hacer, hoy, esta semana y a largo plazo. Si se adopta, habrá que revisar la sección 1.
- **Nombres.** La tercera parte se llama "Metas" por ser una palabra corta, para títulos. Por eso la cantidad que hay que alcanzar, que antes se llamaba "meta", pasó a llamarse "cantidad" (ver el glosario).

### Preguntas abiertas

- ¿Cómo se vinculan los horizontes y qué se ve de ese vínculo?
