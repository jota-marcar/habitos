# Claude Code en este proyecto

> **En una frase:** Claude propone y tú decides; Claude implementa hasta el Pull Request y tú haces el merge.

Este documento se lee en un minuto. El detalle técnico está plegado al final y en los propios ficheros.

## El ciclo de un cambio

```mermaid
flowchart LR
    A[Debate] -->|tu visto bueno| B[Rama nueva]
    B --> C[Claude edita]
    C -->|formato y lint automáticos| D[npm run verify]
    D --> E["/pr: revisión y CI"]
    E --> F[Tú: merge]
    F --> G["/sync"]
```

1. **Debate.** Claude presenta opciones, riesgos y una recomendación. No toca nada hasta que digas que sí.
2. **Desarrollo.** Con tu visto bueno, Claude trabaja sin interrumpirte: rama, código, tests, commit, push y Pull Request.
3. **Tú haces el merge.** Claude nunca lo hace.

## Los tres comandos que usas

| Escribe | Qué hace | Cuándo |
|---------|----------|--------|
| `/pr` | Revisa el cambio, abre el Pull Request y espera a que la CI pase | Al terminar un cambio (Claude suele hacerlo solo) |
| `/sync` | Pone al día `main`, las ramas apiladas y borra las ya fusionadas | Después de cada merge |
| `/adr` | Crea una decisión de arquitectura nueva, o acepta una | Ante una decisión técnica importante |

## Qué hace Claude solo, qué te pregunta y qué nunca hace

**Lo hace solo:** consultar y trabajar con git (sin tocar `main`), subir la rama, abrir y editar el Pull Request, y ejecutar los comandos de verificación (`npm run …`, tests, lint).

**Te pregunta antes:**

- Lo que reescribe o borra en GitHub (`git push --force`, borrar ramas) y el merge.
- Lo que borra en local (`git reset --hard`, `git clean`).
- Instalar o quitar dependencias, porque ejecutan código de terceros.
- Los builds de EAS, porque son limitados.
- Las actualizaciones OTA, porque las de producción llegan a los probadores.

**Nunca lo hace:** hacer commit o push en `main`, leer ficheros `.env`, ejecutar nada contra Supabase en la nube ni publicar en producción por su cuenta.

La lista exacta está en [.claude/settings.json](../.claude/settings.json).

## Protecciones automáticas

No dependen de que Claude se acuerde: se cumplen siempre.

| Protección | Qué evita |
|------------|-----------|
| Hook [`protect-main`](../.claude/hooks/protect-main.mjs) | Commits y push directos en `main` |
| Hook [`format`](../.claude/hooks/format.mjs) | Código sin formato o con errores de ESLint tras cada edición |
| Regla de capas en [ESLint](../eslint.config.js) | Que una capa importe de otra que no le toca ([ADR-0025](adr/0025-capa-compartida-y-regla-de-dependencias-entre-capas-impuesta-con-eslint.md)) |
| Test de [`app.json`](../src/__tests__/app-json.test.ts) | Que se cuelen valores de desarrollo que escribe EAS ([ADR-0008](adr/0008-variantes-de-desarrollo-y-produccion.md)) |
| [`build.mjs`](../scripts/build.mjs) y [`update.mjs`](../scripts/update.mjs) | Publicar con cambios sin commit, producción desde algo que no sea `main` al día, o una OTA sin `SENTRY_AUTH_TOKEN` para subir los source maps ([ADR-0026](adr/0026-informes-de-errores-anonimos-con-sentry.md)) |
| Revisión `/code-review` dentro de `/pr` | Fallos que se escapan a quien escribió el código |
| [`knip`](../knip.jsonc) en la CI | Ficheros, exports y dependencias que ya no se usan |
| [CI](../.github/workflows/ci.yml) en cada Pull Request | Que llegue a `main` algo que no pasa `verify` o las pruebas de la base de datos |

## Dónde vive cada cosa

| Pieza | Para qué | Cuándo la lee Claude |
|-------|----------|----------------------|
| [CLAUDE.md](../CLAUDE.md) | Reglas que hacen falta en cualquier tarea | En cada sesión |
| [.claude/rules/](../.claude/rules/) | Reglas de un área: [dominio](../.claude/rules/dominio.md), [datos](../.claude/rules/datos-y-sincronizacion.md) y [Supabase](../.claude/rules/supabase.md) | Solo al tocar ficheros de esa área |
| [.claude/settings.json](../.claude/settings.json) | Permisos y hooks | No la lee: la aplica Claude Code |
| [.claude/skills/](../.claude/skills/) | `/pr`, `/sync` y `/adr` | Al usar el comando |
| Memoria de Claude (fuera del repo) | Tus preferencias y lecciones que no se deducen del código | En cada sesión (solo el índice) |

Lo que lee en cada sesión cuesta en cada mensaje, así que se mantiene corto. Lo que solo importa a un área va en una regla de `.claude/rules/`.

## Cómo trabajamos

- **Una sesión por tarea o Pull Request.** Una sesión larga es lenta, cara y pierde detalle al resumirse.
- **El contexto vive en el repositorio**, no en la conversación: especificación, arquitectura, ADR, [estado](estado.md) o memoria.
- **Lo voluminoso, aparte.** Registros de CI, documentación larga o búsquedas amplias los lee un subagente (`Explore`), que devuelve solo la conclusión.
- **Prevenir antes que deshacer.** Ante un error, se cambia el diseño que lo provoca.

## Cómo crece

- **Regla de tres:** la primera vez se hace a mano, la segunda se observa y la tercera se automatiza (script, skill, hook o test).
- **Lo que debe cumplirse siempre va en un hook o un test**, no en una instrucción.
- **Cada pieza nueva entra por Pull Request** y se anota en este documento.

## Descartado

| Pieza | Por qué no |
|-------|------------|
| MCP de Supabase | Chocaría con la regla de no ejecutar nada contra la nube |
| MCP de GitHub y de Expo | `gh` cubre lo necesario; el de Expo pide un plan de pago y un Mac |
| Hook que pase `verify` antes de cada commit | Tarda casi un minuto y la CI casi nunca falla |
| Subagentes propios (revisor, tests) | `/code-review` y los tests en la misma sesión bastan |
| Sistema multiagente | Sobredimensionado para una persona y una app de este tamaño |
| Vista previa en el navegador | La app es solo para iOS y usa módulos nativos |
| `AGENTS.md` | Claude Code solo lo lee si no hay `CLAUDE.md` |

**En espera:** el plugin oficial `expo` para Claude Code, si aparece fricción con las APIs de Expo.

---

## Detalles técnicos

<details>
<summary>Permisos: excepciones y matices</summary>

- Subir y abrir el PR no pide confirmación porque revisas cada PR antes del merge, y `main` la protegen el hook y GitHub.
- Las reglas de "pregunta" están duplicadas para Bash y PowerShell, que tiene su propia sintaxis.
- `/sync` sube con `--force-with-lease` las ramas apiladas que acaba de rebasar, sin preguntar: el permiso cubre al script, no a cada comando que ejecuta. Solo lo hace si la rama no había cambiado en GitHub y `verify` pasa.
- La prohibición de leer `.env` cubre las herramientas de Claude y comandos como `cat`, pero no a un script que abra el fichero por su cuenta.
- `attribution.commit` vacío quita la línea `Co-Authored-By` de los commits. Los PR sí indican que se han generado con Claude Code.
- Cada persona puede añadir sus preferencias en `.claude/settings.local.json`, que no se versiona.

</details>

<details>
<summary>Hook <code>protect-main</code></summary>

Se ejecuta antes de cada comando de Bash o PowerShell.

- Bloquea `git commit` en `main` y `git push` hacia `main`: explícito (`origin main`, `HEAD:main`, `HEAD:refs/heads/main`), a través de `HEAD`, implícito estando en `main`, o con `--all` y `--mirror`.
- Pide confirmación en los push que las reglas de permisos no distinguen: banderas combinadas (`-uf`, `-ud`) y `--prune`.
- Lo prueba [protect-main-hook.test.js](../src/__tests__/protect-main-hook.test.js) sobre un repositorio desechable.

**Limitaciones:** mira la rama del directorio de la sesión, así que no detecta `cd otro-repo && git commit`. No ve un git dentro de `$(...)` o de `bash -c "..."`, y toma `echo git commit` en `main` por un commit. Sin Node en el `PATH`, falla sin bloquear. GitHub lo impediría igualmente en el servidor.

</details>

<details>
<summary>Hook <code>format</code></summary>

Se ejecuta después de cada edición con Edit o Write.

- Formatea con Prettier respetando `.prettierignore`, que deja fuera el Markdown para no reformatear las tablas de `docs/`.
- En código ejecuta `eslint --fix` y devuelve a Claude los errores que no se corrigen solos.
- No comprueba tipos: `tsc` tarda demasiado para cada edición. Eso lo hace `npm run verify`.

**Limitaciones:** tarda unos 3 segundos por edición en Windows. Sin `node_modules` no hace nada. Un fichero cambiado desde la terminal no pasa por él; lo detecta `npm run verify`.

</details>

<details>
<summary>Skills: dónde está el detalle</summary>

Cada skill explica sus pasos en su `SKILL.md` y deja lo determinista en scripts:

- [`/pr`](../.claude/skills/pr/SKILL.md): [context.mjs](../.claude/skills/pr/context.mjs) comprueba la rama antes de empezar y [checks.mjs](../.claude/skills/pr/checks.mjs) espera a la CI. Si el cambio toca código, pasa `/code-review medium`. Empezó como prueba de 5 PR en el PR 95; tras unos 25 encontró fallos reales (los PR 103 y 123, por ejemplo), así que se queda.
- [`/sync`](../.claude/skills/sync/SKILL.md): [sync.mjs](../.claude/skills/sync/sync.mjs), probado por [sync-script.test.js](../src/__tests__/sync-script.test.js). Rebasa con `git rebase --onto` las ramas apiladas porque, con squash merge, un `git merge` daba conflictos casi siempre (PR 27, 28 y 32). Ejecuta `npm ci` en el checkout de `main` si sus dependencias no están al día, porque las publicaciones salen de allí.
- [`/adr`](../.claude/skills/adr/SKILL.md): [next.mjs](../.claude/skills/adr/next.mjs) calcula número y fichero, y [accept.mjs](../.claude/skills/adr/accept.mjs) acepta un ADR solo cuando lo dices de forma expresa.

Los scripts comparten [gh-path.mjs](../.claude/lib/gh-path.mjs), que encuentra GitHub CLI aunque no esté en el `PATH`.

</details>

<details>
<summary>CI</summary>

- [ci.yml](../.github/workflows/ci.yml), en cada Pull Request: **Verify** (con `npx knip`) y **Database**, obligatorios para el merge, y **Audit** (`npm run audit-deps`), que solo informa.
- `knip` va en un paso propio y no dentro de `npm run verify` hasta el próximo build, porque cambiar los `scripts` de `package.json` cambia la huella nativa. Lo que ejecuta Node o Deno sin que nadie lo importe (hooks, scripts, Edge Functions) se declara como entrada en [knip.jsonc](../knip.jsonc).
- [weekly-review.yml](../.github/workflows/weekly-review.yml), cada lunes: `npm run audit-deps` y `npx expo-doctor`. Si falla, GitHub avisa por correo.

Más detalle en [CONTRIBUTING.md](../CONTRIBUTING.md#8-integración-continua).

</details>
