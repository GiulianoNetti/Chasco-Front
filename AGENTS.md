# AGENTS.md — SultXy · Chascomús Frontera

Este documento es la referencia permanente para cualquier persona o agente que trabaje en el proyecto. Tiene prioridad sobre supuestos genéricos. Si una tarea contradice estas reglas, hay que detenerse y resolver la contradicción antes de tocar código.

## 1. Identidad

- **Producto:** *Chascomús Frontera*, juego narrativo de inspección sanitaria en primera persona.
- **Estudio / marca:** **SultXy**. La marca aparece de forma discreta y coherente en título, carga, créditos, metadata y documentación.
- **Título principal:** `CHASCOMÚS FRONTERA`. No se traduce.
- **Tono:** thriller burocrático y humano, decadencia costera, lluvia, burocracia, miedo y culpa. Ficción. Ninguna institución real debe quedar implicada.
- **Prohibido:** toda referencia al origen educativo del proyecto — escuela, colegio, séptimo año, profesor, materia, trabajo práctico, evaluación, prototipo educativo o "ámbito educativo" — en la experiencia del jugador, el README de producto o los créditos. La ficción puede mencionar una escuela como lugar del mundo; lo que no se admite es presentar el juego como trabajo escolar. El archivo histórico `original/` puede conservarse como archivo, pero no se publica ni se usa como texto de producto.

## 2. Stack y comandos

- **Runtime:** Vite 7 + Three.js `0.170.0`. JavaScript ES modules, sin TypeScript.
- **Fuentes:** Fontsource local (Bebas Neue, Special Elite, IBM Plex Mono). Sin CDN en runtime.
- **Build:** `npm run build` → `dist/`.
- **Dev:** `npm run dev` → `http://127.0.0.1:5173/`.
- **Preview:** `npm run preview` → `http://127.0.0.1:4173/`.
- **Tests:** `npm test` → `node --test tests/*.test.js`.
- **Restricción de entorno:** Rollup nativo está bloqueado por Application Control. Se usa `rollup: npm:@rollup/wasm-node@4.70.0` y el `overrides` correspondiente. No quitar ese workaround.
- **Git:** el repositorio existe. No reescribir historia ni borrar el commit inicial. Commits pequeños y descriptivos por fase.

## 3. Reglas de trabajo

1. Trabajar por fases: identidad → cámara → rendimiento → personajes → escenarios → UI/audio → sistemas → pruebas → entrega.
2. Antes de cambios masivos, verificar el estado con `git status` y mantener el árbol limpio al cerrar cada fase.
3. No declarar una mejora como terminada sin ejecutar tests, build y una verificación en navegador.
4. No inventar métricas de FPS, capturas, assets, licencias ni resultados de pruebas.
5. No eliminar funcionalidades para que el build compile.
6. No reemplazar arte detallado por cubos, cápsulas o primitivas como solución final.
7. Si falta un recurso externo, implementar lo posible y documentar exactamente qué falta.
8. Mantener compatibilidad de guardado. Cualquier cambio de estructura requiere migración probada con datos existentes.
9. Priorizar resultados funcionales y verificables sobre cantidad de archivos modificados.

## 4. Sistemas protegidos (no romper)

- Los **13 finales** de `src/data/endings.js` y su evaluación determinista **first match wins**.
- La **galería de finales** y su persistencia (`chascomusFrontera_v3_endings`).
- Las **partidas guardadas** (`chascomusFrontera_v3`) y las configuraciones (`chascomusFrontera_v3_settings`).
- La **economía**, la deuda, los préstamos, la compra/venta de objetos y la progresión de siete jornadas.
- **Timmy**, su salud, ánimo, hambre, medicina, diálogos y el bucle casa ↔ garita.
- Las decisiones **admitir / cuarentena / rechazar**, incluyendo su uso con documentos abiertos.
- Los **cuatro documentos**, sus reglas diarias, la generación de viajeros y las consecuencias.
- **Español e inglés** completos y con paridad de claves.
- Opciones de **accesibilidad**: grano de película, movimiento reducido, sensibilidad, volúmenes y calidad gráfica.
- El **pointer lock** convencional y la pausa con `ESC`.

## 5. Arquitectura y convenciones

```
src/
  core/      Locale, SaveManager, AudioManager, utilidades puras
  data/      i18n, finales, historia, items, datos de mundo
  game/      Game (flujo), Documents, RuleEngine, TravelerGenerator
  ui/        UI (DOM), Casino, DocumentBoard
  world/     World (renderer/post), PlayerController, CharacterFactory,
             Materials, Rain, scenes/{Booth,House,Menu}Scene
tests/       pruebas de lógica pura con node:test
public/      assets servidos (GLB, fuentes si aplica)
assets-src/  fuentes de assets, no se sirve
original/    archivo histórico, no se publica
```

- Módulos ES con nombres claros; sin dependencias nuevas salvo justificación y licencia compatible.
- La lógica pura (reglas, finales, matemática de cámara, normalización de settings) debe poder testearse en Node sin DOM.
- Evitar estado global fuera de `window.__world` / `window.__ui`, que existen solo para QA.
- No introducir `any` conceptual: validar datos de guardado y assets.
- DOM para documentos, papel, HUD y menús; WebGL para el mundo. No reconstruir la UI diegética en WebGL.
- Todo texto visible pasa por `i18n` (ES/EN). No hardcodear español en la UI.
- Los cambios de settings se persisten en `SaveManager`.

## 6. Cámara y controles

- **Pointer Lock** es el modo principal.
- Un clic sobre el canvas (o el botón Reanudar) captura el mouse.
- Con el mouse capturado, `mousemove` controla la cámara **sin mantener ningún botón**.
- `ESC` libera el cursor y abre la pausa.
- Los overlays (documentos, configuración, reportes) deben dejar el estado de captura consistente: nunca habilitar movimiento con el cursor visible sin aviso.
- Sensibilidad horizontal y vertical independientes; inversión de eje Y; límites de pitch.
- "Arrastrar para mirar" puede existir como opción accesible, nunca como comportamiento por defecto.
- No rotar la cámara al hacer clic sobre UI ni al capturar el mouse.

## 7. Dirección artística

- **Paleta:** asfalto mojado, verde enfermo, sodio cálido, tungsteno de casa, negro azulado de la noche.
- **Garita:** burocracia gastada, vidrio sucio, metal, cables, papeles, sellos, radio, calefactor, carteles.
- **Exterior:** ruta 2, niebla, lluvia, charcos, alambrado, torre de luz, barrera, cola de personas, resplandor del pueblo.
- **Casa:** intimidad deteriorada, cocina, pieza de Timmy, televisor, teléfono, humedad, ventanas clausuradas.
- **Personajes:** legibles, con silueta y vestuario variado; ojos, pestañeo, mirada y respiración; ropa superpuesta al rig; animaciones contextuales.
- **Materiales:** PBR con albedo/normal/roughness/AO; texturas procedurales coherentes; desgaste y decals; emisivos en carteles.
- **Iluminación:** localizada, con contraste interior/exterior; una o dos luces con sombra por escena.
- **Post:** bloom suave, viñeta, grano opcional, grading por escena. Nada de efectos permanentes que ensucien la lectura.
- **Audio:** ambiente, lluvia, viento, pasos, papel, sellos, objetos, casa, radio, TV, casino y stingers. Volúmenes separados, defaults moderados.

## 8. Rendimiento

Medir siempre antes y después. Registrar por separado: draw calls, triángulos, sombras, luces, geometrías, texturas, programas, memoria, tiempo de carga y tamaño de bundle (comprimido vs sin comprimir).

Presupuesto de referencia (no resultados inventados):

| Métrica | Objetivo |
|---|---:|
| Draw calls por escena | ≤ 400 |
| Triángulos visibles + sombras | ≤ 1,2 M |
| Luces con sombra | 1–2 |
| Triángulos por NPC | 3–8 k + LOD |
| Chunk inicial | ≤ 300 kB gzip |

Técnicas obligatorias cuando correspondan:
- `InstancedMesh` para elementos repetidos.
- Fusión de geometría estática por material.
- Materiales y geometrías compartidas.
- Frustum culling activo; no forzar `frustumCulled = false` sin razón.
- LOD para personajes y props.
- Presupuestos de sombra: solo lo importante proyecta sombra.
- Presets **Bajo / Medio / Alto** que ajusten DPR, sombras, bloom, LOD, partículas y niebla.
- Carga diferida y code splitting para escenas/datos pesados.
- Texturas comprimidas (KTX2/Basis) y GLB con Meshopt cuando se incorporen assets.
- No reducir calidad visual de forma indiscriminada para mejorar números.

## 9. Assets y licencias

- Todo asset externo debe tener licencia compatible y verificable.
- Registrar en `ASSETS.md`: nombre, autor, origen/URL, licencia, fecha de incorporación y uso.
- Preferir **CC0**: Quaternius, KayKit, Kenney, Poly Haven, ambientCG, Freesound (filtro CC0), OpenGameArt.
- **CC-BY** permitido solo con atribución visible en créditos y en `ASSETS.md`.
- **Mixamo/Xbot:** se mantiene el rig actual con su aviso legal. No redistribuir el GLB como asset suelto; no afirmar que es CC0.
- Fuentes: SIL OFL. Three.js y Vite: MIT.
- No inventar atribuciones ni afirmar que un recurso fue incorporado si no está en el repositorio.

## 10. Persistencia

- Claves actuales: `chascomusFrontera_v3`, `chascomusFrontera_v3_settings`, `chascomusFrontera_v3_endings`.
- No borrar el progreso del jugador sin autorización explícita.
- Los cambios de `DEFAULT_SETTINGS` deben migrar valores viejos sin perder configuración.
- Versionar el save y escribir migraciones idempotentes y testeadas.
- La galería de finales se conserva aunque se inicie una partida nueva.

## 11. Pruebas y aceptación

Antes de cerrar una fase:

1. `npm test` en verde.
2. `npm run build` sin errores.
3. Preview de producción sin errores de consola.
4. Verificación manual del flujo afectado.
5. Comprobación de que los sistemas protegidos siguen funcionando.
6. Registro de cambios y pendientes.

Cobertura mínima adicional:
- Matemática de cámara (sensibilidad X/Y, invertir Y, pitch clamp).
- Normalización/migración de settings.
- Decisiones con documentos abiertos.
- Paridad i18n ES/EN.
- Prioridad determinista de finales.
- Compatibilidad de saves existentes.
- Manifiesto de licencias de assets.

Criterio de "terminado": funciona, está testeado, está localizado, no rompe guardados y no introduce errores de consola.

## 12. Entrega

El informe final debe incluir:
- Mejoras implementadas y archivos/sistemas modificados.
- Assets incorporados con licencia.
- Mediciones comparables antes/después.
- Pruebas ejecutadas y resultados.
- Estado de los 13 finales y de las partidas guardadas.
- Pendientes y limitaciones reales.
- Instrucciones de ejecución y compilación.

## 13. Limitaciones conocidas

- El arte es procedural y modular; no hay un equipo de arte dedicado.
- El rig Xbot es el punto de partida, no el techo de calidad.
- Sin backend: guardado local en `localStorage`.
- La voz completa queda fuera de alcance; se usan barks y texto.
- Cualquier promesa de FPS debe provenir de una medición reproducible en el equipo de prueba.
