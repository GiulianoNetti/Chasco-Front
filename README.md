# CHASCOMÚS FRONTERA

Juego narrativo de inspección sanitaria en primera persona. Siete jornadas en la garita de control, siete noches en una casa que se cae a pedazos, y una deuda que nunca duerme.

Construido con **Vite + Three.js**. La interfaz completa está disponible en **español e inglés**.

---

## Requisitos

- Node.js 18 o superior
- Un navegador con WebGL 2 (Chrome, Edge, Firefox)
- Ratón y teclado

## Instalación y ejecución

```bash
npm install
npm run dev
```

Abrí `http://127.0.0.1:5173/`.

### Producción

```bash
npm run build
npm run preview
```

El resultado queda en `dist/`. Se puede publicar como sitio estático.

### Pruebas

```bash
npm test
```

Son 37 pruebas de lógica pura: reglas, viajeros, documentos, desenlaces y paridad de traducciones.

---

## Controles

### Garita

| Acción | Control |
| --- | --- |
| Caminar | `WASD` / flechas |
| Mirar | Ratón (clic para capturar el puntero) |
| Interactuar | `E` |
| Inspeccionar documentos | `Q` |
| Permitir | `1` |
| Cuarentena | `2` |
| Rechazar | `3` |
| Pausa / configuración | `Esc` |

Los tres sellos funcionan también con el visor de documentos abierto.

### Casa

Caminá hasta los objetos y usá `E`: heladera, cama, Timmy, teléfono, ropa, juguetes, consola. Los botones rápidos de la HUD hacen lo mismo.

---

## Qué contiene

- **Garita en 3D**: cabina, ventanilla, cola exterior, lluvia, relámpagos, luces parpadeantes, polvo en suspensión, monitores y documentos físicos sobre el escritorio.
- **Viajeros animados**: modelo GLB con animaciones de caminar, esperar, aceptar, negar y reaccionar. Caras, pelo, barbijo, lentes y gorra procedurales. Parpadeo y micro-movimientos de mirada.
- **Reglas cambiantes**: cada día agrega exigencias y excepciones. Los documentos muestran edad, origen, temperatura, síntomas, permisos y motivos de viaje.
- **Casa explorable**: cocina, mesa, habitación de Timmy, ropa, juguetes, consola y objetos personales. Comida, medicina, deuda, salud y vínculo con Timmy.
- **Apuestas**: tragamonedas, ruleta rusa, deudas, usureros, venta de objetos de Timmy y una decisión irreversible que no se muestra de forma gráfica.
- **Consecuencias**: despidos, quiebra económica, deuda impagable, deterioro familiar, colapso sanitario y trece desenlaces posibles.
- **Registro de desenlaces**: la galería del título conserva los finales vistos y el mejor puntaje de cada uno, aunque empieces una partida nueva.
- **Accesibilidad**: volumen general, música y efectos separados, silencio, subtítulos, sensibilidad, reducción de movimiento y grano de película desactivable.
- **Audio procedural**: ambiente, lluvia, pasos, interacciones, interfaz y música generada con WebAudio.

---

## Estructura

```
src/
  main.js                 arranque, carga y conexión de sistemas
  core/
    AudioManager.js       música, ambiente y efectos procedurales
    Locale.js             localización ES/EN
    SaveManager.js        partida, configuración y registro de finales
    utils.js              utilidades compartidas
  data/
    i18n.js               todos los textos en español e inglés
    endings.js            catálogo y evaluación determinista de finales
    items.js              economía y objetos vendibles
    story.js              relatos, eventos y diálogos de Timmy
    worldData.js          estado inicial y datos del mundo
  game/
    Game.js               orquestador de jornadas, decisiones y finales
    RuleEngine.js         reglas sanitarias por día
    TravelerGenerator.js  generación de viajeros y colas
    Documents.js          documentos y anomalías
  ui/
    UI.js                 títulos, HUD, reportes, configuración, finales
    DocumentBoard.js      visor de documentos y sellos
    Casino.js             tragamonedas y ruleta
  world/
    World.js              renderer, post-proceso y cambio de escenas
    PlayerController.js   movimiento, colisiones y mirada
    CharacterFactory.js   carga del GLB y variación de personajes
    Materials.js          materiales y texturas procedurales
    Rain.js               lluvia
    scenes/
      MenuScene.js        escena del título
      BoothScene.js       garita, exterior y cola
      HouseScene.js       casa y Timmy
tests/                    pruebas de lógica
public/models/Xbot.glb    modelo humanoides
original/                 fuentes del ZIP original, conservadas
assets-src/Xbot.glb       copia cruda del modelo extraído
```

---

## Guardado

La partida y la configuración se guardan en `localStorage`:

- `chascomusFrontera_v3` — partida en curso
- `chascomusFrontera_v3_settings` — idioma, audio, accesibilidad
- `chascomusFrontera_v3_endings` — registro de finales vistos

Desde configuración se puede borrar la partida guardada sin borrar el registro de finales.

---

## Decisiones técnicas

- **Render**: `EffectComposer` con bloom, viñeta, grano y corrección de color. Calidad adaptativa si baja el rendimiento.
- **Escenas reutilizadas** entre días y noches; los materiales y accesorios de cada viajero se liberan al salir.
- **Lógica pura** separada del render para poder probarla con Node.
- **Rollup WASM**: en este equipo, Windows Application Control bloquea los binarios nativos de Rollup. `package.json` fuerza `@rollup/wasm-node`; no lo quites si el build falla con un error de binario.
- **Audio** generado en tiempo de ejecución, sin archivos externos, para mantener el proyecto liviano.

---

## Créditos y licencias

- [Three.js](https://threejs.org) — MIT.
- Tipografías: Bebas Neue, Special Elite e IBM Plex Mono vía Fontsource (SIL Open Font License).
- Personaje **Xbot** de Mixamo / Adobe, tomado de los ejemplos de Three.js. Se usa como base provisional para viajeros y Timmy; la cara, el pelo y la ropa se agregan por código. Verificá las condiciones de Mixamo antes de publicar el juego fuera de un ámbito educativo.
- El resto del código y los textos fueron escritos para este proyecto.

## Nota sobre el original

El ZIP original se conserva sin modificar en `original/files (1)/`. Se reutilizaron la premisa, la estructura de siete días, las reglas sanitarias y parte del tono. Se descartó el render 2D y el empaquetado monolítico para reemplazarlos por una arquitectura modular con Three.js, escenas 3D reales, guardado, localización completa y pruebas automatizadas.
