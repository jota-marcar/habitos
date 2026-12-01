# Estado del proyecto

Qué hay publicado, qué viene ahora y qué falta por decidir. Una sesión nueva puede empezar por aquí. Se actualiza en el mismo Pull Request que cambia algo de lo que cuenta, y al publicar.

**Última actualización:** 2026-12-01.

## Qué hay publicado

| Entorno | Binario | Actualización OTA | Nube |
|---------|---------|-------------------|------|
| **Producción** (Hábitos, TestFlight) | `0.3.0 (3)`, tag `v0.3.0`, del 2026-11-24, con Sentry. Caduca hacia el **2027-02-22** | `0.4.0`, tag `v0.4.0`, del 2026-11-30, con la migración local de las metas | `habitos`: al día hasta `20261125120000_long_term_goals`, aplicada el 2026-11-25 |
| **Desarrollo** (Hábitos Dev) | `0.3.0 (1)`, del 2026-11-24 | `0.4.0`, del 2026-11-27, desde `main`, con la migración local de las metas | `habitos-dev`: al día hasta `20261125120000_long_term_goals`, aplicada el 2026-11-25 |

Las migraciones de la nube las aplica el usuario. Lo que dice esta tabla sobre ellas es lo último registrado: antes de publicar, compruébalo con `supabase migration list`.

La `0.4.0` llegó a los probadores el 2026-11-30 como actualización del binario `0.3.0 (3)`, sin build. Trae las metas, el tercer horizonte, con su ritmo y su aviso de los lunes; el aviso de pendientes único, configurable en Ajustes, y el ejemplo "litros" en la unidad del hábito. Lleva la migración local de las metas, así que **no se puede deshacer**: cualquier fallo se corrige publicando otra hacia delante ([despliegue.md](despliegue.md#actualizaciones-con-una-migración-local)).

## Qué viene después

1. **Hábitos de límite** (RF-64, [ADR-0028](adr/0028-habitos-de-limite-como-tercer-tipo-de-habito.md)): implementados en dos PR: [#128](https://github.com/jota-marcar/habitos/pull/128), con la especificación y el esquema, y el siguiente, apilado encima, con el dominio y la interfaz. Falta probarlos en el iPhone con una OTA de Hábitos Dev. Basta una OTA, sin build. Antes de publicarla en cada entorno hay que aplicar `20261130120000_limit_habits` con `supabase db push` en su proyecto. Lleva una migración local, así que en producción el esquema sale junto con la interfaz.
2. **Cambios generales en la aplicación:** por definir y debatir con el usuario.
3. **Estadísticas** ([IDEA-06](ideas.md#idea-06-estadísticas)): por debatir. Si no necesitan una librería nativa de gráficos, pueden salir por OTA; si la necesitan, hace falta un build.
4. **Ideas por debatir:** las propuestas sin decidir están en [ideas.md](ideas.md), que se revisa a medida que avanza el desarrollo.
5. **Pendiente de la auditoría del 2026-11-22:** TypeScript más estricto (C5: `noUncheckedIndexedAccess` y `no-floating-promises`) y relajar la regla de separar los textos hasta que haya un segundo idioma (C8). Las otras 45 propuestas están resueltas.

**Para el próximo build:** cambian la huella nativa, así que hacerlos antes bloquearía las OTA a los binarios instalados.

- Quitar la dependencia `expo-system-ui`. En iOS solo pone el color de fondo de la vista raíz, y la app no lo configura. Quitarla también de `ignoreDependencies` en `knip.jsonc`.
- Pasar `npx knip` al script `verify` y quitar su paso propio de `ci.yml`.
- Aplicar los 8 parches de la SDK que señala `expo-doctor` con `npx expo install --fix`: `expo` 58.1, `expo-crypto`, `expo-dev-client`, `expo-notifications`, `expo-router`, `expo-splash-screen`, `expo-updates` y `jest-expo`. Comprobado el 2026-12-01: cambian casi todos los módulos nativos.

## Decisiones pendientes

Aplazadas en su momento hasta que la app se abriera a más gente, cosa que ya ha pasado con los amigos en TestFlight:

| Decisión | Recomendación | Dónde |
|----------|---------------|-------|
| Plan de Supabase | Revisado el 2026-11-23: seguir en Free con los amigos y pasar a Pro (desde 25 USD/mes) antes de la App Store. Free no tiene copias automáticas y pausa los proyectos tras 1 semana sin actividad | [ADR-0003](adr/0003-supabase-como-backend.md) |
| Nonce del inicio de sesión con Google | Mantenerlo mientras sean amigos; revisarlo antes de la App Store | [ADR-0017](adr/0017-inicio-de-sesion-nativo-con-apple-y-google-y-sesion-en-el-llavero.md) |
| Purgar las filas borradas, ya vacías | No hace falta aún: ocupan poco y sin ellas un dispositivo antiguo no sabría qué se borró | [ADR-0009](adr/0009-sql-directo-y-migraciones-propias-en-la-capa-de-datos-local.md), [ADR-0023](adr/0023-vaciar-las-filas-borradas-y-hacer-definitivo-el-borrado.md) |
| Mismo correo con Apple y con Google | Comprobar si da una sola cuenta. Con "Ocultar mi correo" de Apple serían dos | [ADR-0017](adr/0017-inicio-de-sesion-nativo-con-apple-y-google-y-sesion-en-el-llavero.md) |
| Inicio de sesión obligatorio en la App Store | Revisarlo antes de enviarla | [Riesgos](arquitectura.md#9-riesgos-conocidos) |
| Política de privacidad | Necesaria antes de la App Store: la app guarda datos de otras personas y envía informes de errores anónimos a Sentry | Sin escribir |

**Huella nativa, comprobada el 2026-11-23:** la calculada en Windows con las variables de EAS coincide con la de los builds de desarrollo y de producción, hechos en macOS ([ADR-0020](adr/0020-actualizaciones-ota-con-eas-update-primero-en-desarrollo-y-despues-en-produccion.md)). `update:dev` y `update:prod` lo vuelven a comprobar antes de publicar.
