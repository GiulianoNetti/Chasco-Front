# PERFORMANCE

Registro de mediciones reproducibles. Los números de triángulos provienen de `renderer.info` e incluyen los pases de sombra; no son FPS ni geometría visible pura. Ninguna cifra de FPS se publica sin medición en el equipo de prueba.

## Metodología

1. `npm run dev` o `npm run preview`.
2. Abrir la escena, esperar a que se estabilicen carga y texturas.
3. Fijar el preset **Medio** y DPR 1, y desactivar la reducción adaptativa (`window.__world._qualityReduced = true`).
4. Desactivar el reset automático de estadísticas, resetear y renderizar **un** cuadro completo:
   ```js
   renderer.info.autoReset = false;
   renderer.info.reset();
   composer.render();
   ```
5. Leer `renderer.info.render.calls`, `renderer.info.render.triangles`, `renderer.info.memory.*`, y contar luces/sombras recorriendo la escena.
6. Comparar siempre la misma escena, resolución y preset.

La línea base se midió ejecutando el commit inicial `7160ee1` en un worktree temporal con el mismo método, el mismo equipo y el mismo DPR. El worktree usó un enlace a `node_modules`; las fuentes locales devolvieron 403 por la lista de acceso de Vite y cayeron a la fuente de respaldo, un detalle que no afecta las métricas 3D. Los números antiguos de la primera exploración (662 / 2.014 draw calls) se obtuvieron con un método distinto y **no** se usan para comparar.

## Antes / después de la fusión estática (preset Medio, DPR 1, un cuadro)

| Escena | Draw calls antes | Draw calls después | Triángulos antes | Triángulos después | Luces con sombra antes | Luces con sombra después | Shadow casters antes | Shadow casters después |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Menú | 314 | 152 | 427.953 | 413.861 | 1 | 1 | 191 | 17 |
| Garita | 937 | 317 | 1.394.231 | 481.221 | 2 | 1 | 198 | 17 |
| Casa | 596 | 213 | 663.763 | 663.107 | 2 | 2 | 195 | 18 |

Variación: menú −51,6 % de draw calls; garita −66,2 % de draw calls y −65,5 % de triángulos reportados; casa −64,3 % de draw calls. La casa conserva sus dos luces con sombra porque separan cocina y living; la garita pasó a una sola luz con sombra.

### Memoria y programas (después de la fusión)

| Escena | Mallas | Geometrías únicas | Materiales únicos | Texturas | Programas | Mallas fusionadas / eliminadas |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Menú | 133 | 127 | 76 | 26 | 25 | 4 grupos / 104 mallas |
| Garita | 155 | 151 | 103 | 45 | 43 | 11 grupos / 126 mallas |
| Casa | 154 | 154 | 132 | 59 | 53 | 9 grupos / 112 mallas |

### Instantánea post Fase 5 (personajes y escenas)

Medida durante la verificación de las fases 4/5 con el mismo `composer.render()` y `renderer.info` reseteado. Incluye viajeros, paraguas, ondulaciones de lluvia y detalles nuevos. La garita sube respecto de la foto post-fusión de la fase 3 por los personajes y los efectos, pero sigue dentro del presupuesto de draw calls.

| Escena | Draw calls | Triángulos | Luces con sombra | Shadow casters | Notas |
| --- | ---: | ---: | ---: | ---: | --- |
| Menú | 129 | 415.825 | 1 | 17 | NPCs de menú con paraguas activos. |
| Garita | 328 | 639.216 | 1 | 19 | Incluye viajero en cola y efectos de lluvia; sigue bajo 400 calls. |
| Casa | 192 | 319.305 | 2 | 18 | Medida sin Timmy instanciado (`buildHouse()` + `setScene` para no mutar la partida). |

Estas cifras no son FPS. El costo por NPC (Xbot ≈49k triángulos) sigue siendo la deuda principal de triángulos.

## Cambios aplicados

- **Fusión estática por firma de material** (`src/world/mergeStatic.js`): agrupa mallas opacas estáticas con geometría y material equivalentes, hornea la matriz de mundo y las dibuja como una sola malla. Respeta objetos registrados, interactuables, skinned meshes, instancias, transparencias, morph targets y materiales con hooks personalizados.
- **Presupuesto de sombras**: solo personajes y los mayores props focales proyectan sombra. La garita dejó de usar un `PointLight` con sombra cúbica (seis pases) y conserva el `SpotLight` del exterior.
- **Materiales y geometrías compartidas** en bucles de props (barrera, calefactor, silla, manchas de piso).
- **Presets Bajo / Medio / Alto**: DPR, tamaño de sombra, bloom y presupuesto de casters.
- **Chunk separado de Three.js** en `vite.config.js` para cachear la dependencia más grande entre versiones del juego.
- **Personajes y detalles fuera de la fusión estática**: se agregan en runtime y no reciben presupuesto de sombra completo; solo los cuerpos skinned proyectan sombra.

## Build

Medido con `npm run build`. Comprimido y sin comprimir se registran por separado. La fila “actual” corresponde a la entrega de las fases 1–8.

| Artefacto | Sin comprimir | Gzip |
| --- | ---: | ---: |
| Entrada del juego (fase 3) | 275,54 kB | 85,33 kB |
| Three.js (fase 3) | 608,49 kB | 155,33 kB |
| CSS (fase 3) | 66,53 kB | 13,63 kB |
| Total inicial JS + CSS (fase 3) | 950,56 kB | 254,29 kB |
| Entrada del juego (actual) | 288,29 kB | 89,24 kB |
| Three.js (actual) | 609,46 kB | 155,61 kB |
| CSS (actual) | 66,78 kB | 13,68 kB |
| Total inicial JS + CSS (actual) | 964,53 kB | 258,53 kB |

El total gzip inicial apenas cambia respecto de la fase 3. La entrada real que bloquea el primer render queda en 89,24 kB gzip y Three.js en un chunk aparte cacheable de 155,61 kB. El total inicial sigue por debajo de la referencia de 300 kB gzip.

## Personajes

- Xbot: ≈49.112 triángulos por personaje, sin LOD. Es el principal motivo por el que la garita y la casa se acercan al medio millón de triángulos reportados.
- Mitigación actual: una sola luz con sombra en la garita y presupuesto de 16–26 casters; los personajes conservan sombra.
- Pendiente real: reducir el costo por NPC (LOD o malla simplificada con skinning) sin reemplazar el rig ni romper las animaciones. No se declara resuelto.

## Pendientes

- Medir FPS reales con un método repetible en el equipo de prueba. No se publican estimaciones.
- Evaluar compresión KTX2/Meshopt si se incorporan texturas o GLB externos; los materiales actuales son procedurales.
- Reducir triángulos por NPC (objetivo de referencia 3–8 k + LOD). Requiere una malla alternativa con skinning o un LOD por distancia probado visualmente.

## Presupuesto de referencia

| Métrica | Objetivo | Estado actual |
| --- | ---: | --- |
| Draw calls por escena | ≤ 400 | Menú 129 · Garita 328 · Casa 192 |
| Triángulos visibles + sombras | ≤ 1,2 M | Menú 0,416 M · Garita 0,639 M · Casa 0,319 M |
| Luces con sombra | 1–2 | Menú 1 · Garita 1 · Casa 2 |
| Triángulos por NPC | 3–8 k + LOD | ≈49 k, sin LOD (pendiente) |
| Chunk inicial | ≤ 300 kB gzip | 258,53 kB total; entrada 89,24 kB |
