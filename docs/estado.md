# Estado del proyecto

Qué hay publicado, qué viene ahora y qué falta por decidir. Una sesión nueva puede empezar por aquí. Se actualiza en el mismo Pull Request que cambia algo de lo que cuenta, y al publicar.

**Última actualización:** 2026-12-02.

## Qué hay publicado

| Entorno | Binario | Actualización OTA | Nube |
|---------|---------|-------------------|------|
| **Producción** (Hábitos, TestFlight) | `0.3.0 (3)`, tag `v0.3.0`, del 2026-11-24, con Sentry. Caduca hacia el **2027-02-22** | `0.5.0`, tag `v0.5.0`, del 2026-12-02, con la migración local de los hábitos de límite | `habitos`: al día hasta `20261130120000_limit_habits`, aplicada el 2026-12-02 |
| **Desarrollo** (Hábitos Dev) | `0.3.0 (1)`, del 2026-11-24 | `0.5.0`, del 2026-12-02, desde la rama del PR 144, con la migración local de los objetivos semanales y las metas de límite | `habitos-dev`: al día hasta `20261202120000_limit_goals`, aplicada el 2026-12-02 |

Las migraciones de la nube las aplica el usuario. Lo que dice esta tabla sobre ellas es lo último registrado: antes de publicar, compruébalo con `supabase migration list`.

La `0.5.0` llegó a los probadores el 2026-12-02 como actualización del binario `0.3.0 (3)`, sin build. Trae los hábitos de límite (RF-64, [ADR-0028](adr/0028-habitos-de-limite-como-tercer-tipo-de-habito.md)), los botones nativos en la cabecera de los formularios (INC-11) y las actualizaciones de dependencias por avisos de seguridad. Lleva la migración local de los hábitos de límite, que vuelve a crear la tabla `habits`, así que **no se puede deshacer**: cualquier fallo se corrige publicando otra hacia delante ([despliegue.md](despliegue.md#actualizaciones-con-una-migración-local)).

## Qué viene después

1. **Versión `0.6.0`, por OTA, con los límites en los objetivos semanales y las metas** ([ADR-0029](adr/0029-limites-en-los-objetivos-semanales-y-las-metas-con-el-mismo-tipo-que-los-habitos.md), PR [#144](https://github.com/jota-marcar/habitos/pull/144)), el botón de color junto al nombre ([#141](https://github.com/jota-marcar/habitos/pull/141)), la línea sobre el grupo de cumplidos ([#142](https://github.com/jota-marcar/habitos/pull/142)) y el orden de la lista por color o alfabético ([#143](https://github.com/jota-marcar/habitos/pull/143)). Desde `v0.5.0` no cambian `app.json`, `app.config.ts`, `package.json` ni `.gitignore`, así que no hace falta un build. Lleva una migración local que vuelve a crear `weekly_goals` y `long_term_goals`, así que la actualización **no se podrá deshacer**: cualquier fallo se corrige publicando otra hacia delante ([despliegue.md](despliegue.md#actualizaciones-con-una-migración-local)).
   1. **En curso:** preparar la versión (`node scripts/bump-version.mjs`).
   2. Probarla en Hábitos Dev desde `main`: la migración local sobre los datos de la `0.5.0`, los límites en los objetivos y las metas, también su sincronización.
   3. Aplicar `20261202120000_limit_goals` en `habitos`, la de producción, y comprobarlo con `supabase migration list`.
   4. Publicarla en producción con `npm run update:prod`, que lanza el usuario.
2. **Cambios generales en la aplicación:** por definir y debatir con el usuario.
3. **Estadísticas** ([IDEA-06](ideas.md#idea-06-estadísticas)): por debatir. Si no necesitan una librería nativa de gráficos, pueden salir por OTA; si la necesitan, hace falta un build.
4. **Ideas por debatir:** las propuestas sin decidir están en [ideas.md](ideas.md), que se revisa a medida que avanza el desarrollo.
5. **Pendiente de la auditoría del 2026-11-22:** TypeScript más estricto (C5: `noUncheckedIndexedAccess` y `no-floating-promises`). Las otras 46 propuestas están resueltas.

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
