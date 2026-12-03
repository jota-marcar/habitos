# Estado del proyecto

Qué hay publicado, qué viene ahora y qué falta por decidir. Una sesión nueva puede empezar por aquí. Se actualiza en el mismo Pull Request que cambia algo de lo que cuenta, y al publicar.

**Última actualización:** 2026-12-03.

## Qué hay publicado

| Entorno | Binario | Actualización OTA | Nube |
|---------|---------|-------------------|------|
| **Producción** (Hábitos, TestFlight) | `0.3.0 (3)`, tag `v0.3.0`, del 2026-11-24, con Sentry. Caduca hacia el **2027-02-22** | `0.6.0`, tag `v0.6.0`, del 2026-12-02, con la migración local de los objetivos semanales y las metas de límite | `habitos`: al día hasta `20261202120000_limit_goals`, aplicada el 2026-12-02 |
| **Desarrollo** (Hábitos Dev) | `0.3.0 (1)`, del 2026-11-24 | `0.5.0`, del 2026-12-02, desde la rama del PR 144, con la migración local de los objetivos semanales y las metas de límite | `habitos-dev`: al día hasta `20261202120000_limit_goals`, aplicada el 2026-12-02 |

Las migraciones de la nube las aplica el usuario. Lo que dice esta tabla sobre ellas es lo último registrado: antes de publicar, compruébalo con `supabase migration list`.

La `0.6.0` llegó a los probadores el 2026-12-02 como actualización del binario `0.3.0 (3)`, sin build. Trae los límites en los objetivos semanales y las metas ([ADR-0029](adr/0029-limites-en-los-objetivos-semanales-y-las-metas-con-el-mismo-tipo-que-los-habitos.md)), el botón de color junto al nombre, la línea sobre el grupo de cumplidos y el orden de la lista por color o alfabético. Lleva la migración local que vuelve a crear `weekly_goals` y `long_term_goals`, así que **no se puede deshacer**: cualquier fallo se corrige publicando otra hacia delante ([despliegue.md](despliegue.md#actualizaciones-con-una-migración-local)).

## Qué viene después

1. **Versión `0.7.0`, por OTA,** con los hábitos puntuales ([ADR-0030](adr/0030-habitos-puntuales-como-habitos-con-una-columna-recurring.md), PR [#147](https://github.com/jota-marcar/habitos/pull/147)), las estadísticas (sección 3.10 de la especificación, [ADR-0031](adr/0031-estadisticas-calculadas-en-el-dispositivo-sin-libreria-de-graficos.md), [#151](https://github.com/jota-marcar/habitos/pull/151)), las transiciones suaves ([ADR-0032](adr/0032-transiciones-suaves-con-las-animaciones-de-layout-de-reanimated.md), [#152](https://github.com/jota-marcar/habitos/pull/152)) y la pantalla de inicio de sesión rediseñada ([#154](https://github.com/jota-marcar/habitos/pull/154)). Desde `v0.6.0` no cambian `app.json`, `app.config.ts`, `package.json` ni `.gitignore`, y la huella coincide con la del build de desarrollo (comprobado el 2026-12-03), así que no hace falta un build. Lleva la migración de la nube `20261202180000_one_off_habits` y una migración local, así que la actualización **no se podrá deshacer**: cualquier fallo se corrige publicando otra hacia delante ([despliegue.md](despliegue.md#actualizaciones-con-una-migración-local)).
   1. **En curso:** preparar la versión (`node scripts/bump-version.mjs`).
   2. Aplicar `20261202180000_one_off_habits` en `habitos-dev` y comprobarlo con `supabase migration list --remote`.
   3. Probarla en Hábitos Dev con `npm run update:dev` desde `main`: la migración local sobre los datos de la `0.6.0`, un hábito puntual y su sincronización, las estadísticas, las transiciones y el inicio de sesión.
   4. Aplicar la migración en `habitos`, la de producción, y comprobarlo con `supabase migration list --remote=REF_PROD`.
   5. Publicarla en producción con `npm run update:prod`.
2. **Limpieza y pulido:** las funcionalidades están cerradas (hábitos, objetivos semanales, metas y estadísticas). Lo que queda es pulir lo hecho, sin funcionalidades nuevas.
3. **Pendiente de la auditoría del 2026-11-22:** TypeScript más estricto (C5: `noUncheckedIndexedAccess` y `no-floating-promises`). Las otras 46 propuestas están resueltas.

**Para el próximo build:** cambian la huella nativa, así que hacerlos antes bloquearía las OTA a los binarios instalados.

- Quitar la dependencia `expo-system-ui`. En iOS solo pone el color de fondo de la vista raíz, y la app no lo configura. Quitarla también de `ignoreDependencies` en `knip.jsonc`.
- Pasar `npx knip` al script `verify` y quitar su paso propio de `ci.yml`.
- Aplicar los 8 parches de la SDK que señala `expo-doctor` con `npx expo install --fix`: `expo` 58.1, `expo-crypto`, `expo-dev-client`, `expo-notifications`, `expo-router`, `expo-splash-screen`, `expo-updates` y `jest-expo`. Comprobado el 2026-12-01: cambian casi todos los módulos nativos.

## Decisiones pendientes

| Decisión | Recomendación | Dónde |
|----------|---------------|-------|
| Publicar en la App Store o quedarse en TestFlight | Por debatir: la app es para uso personal y de portfolio. En TestFlight cada build caduca a los 90 días, así que habría que hacer uno antes del 2027-02-22. La App Store pediría una política de privacidad (la app envía informes de errores anónimos a Sentry), revisar el inicio de sesión obligatorio y el nonce del inicio de sesión con Google, y valorar pasar Supabase a Pro (desde 25 USD/mes): Free no tiene copias automáticas y pausa los proyectos tras 1 semana sin actividad | [ADR-0003](adr/0003-supabase-como-backend.md), [ADR-0017](adr/0017-inicio-de-sesion-nativo-con-apple-y-google-y-sesion-en-el-llavero.md), [Riesgos](arquitectura.md#9-riesgos-conocidos) |
| Purgar las filas borradas, ya vacías | No hace falta aún: ocupan poco y sin ellas un dispositivo antiguo no sabría qué se borró | [ADR-0009](adr/0009-sql-directo-y-migraciones-propias-en-la-capa-de-datos-local.md), [ADR-0023](adr/0023-vaciar-las-filas-borradas-y-hacer-definitivo-el-borrado.md) |
| Mismo correo con Apple y con Google | Comprobar si da una sola cuenta. Con "Ocultar mi correo" de Apple serían dos | [ADR-0017](adr/0017-inicio-de-sesion-nativo-con-apple-y-google-y-sesion-en-el-llavero.md) |

**Huella nativa, comprobada el 2026-11-23:** la calculada en Windows con las variables de EAS coincide con la de los builds de desarrollo y de producción, hechos en macOS ([ADR-0020](adr/0020-actualizaciones-ota-con-eas-update-primero-en-desarrollo-y-despues-en-produccion.md)). `update:dev` y `update:prod` lo vuelven a comprobar antes de publicar.
