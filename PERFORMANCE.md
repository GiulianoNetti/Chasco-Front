# PERFORMANCE

Registro de mediciones reproducibles. Los números de triángulos provienen de `renderer.info` e incluyen los pases de sombra; no son FPS ni geometría visible pura. Ninguna cifra de FPS se publica sin medición en el equipo de prueba.

## Metodología

1. `npm run dev` o `npm run preview`.
2. Abrir la escena, esperar a que se estabilicen carga y texturas.
3. Leer `window.__world.renderer.info` y contar luces/sombras con la consola del navegador.
4. Registrar draw calls, triángulos reportados, geometrías, texturas, luces y shadow casters por separado.
5. Comparar siempre la misma escena, resolución y preset.

## Línea base (antes de la fase de rendimiento)

| Escena | Draw calls | Triángulos reportados | Geometrías | Texturas | Luces | Shadow casters |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Menú | 662 | 861.426 | 183 | 26 | 7 | 198 |
| Garita | 2.014 | 3.693.370 | 449 | 49 | 10 | 222 |

- Xbot: ≈49.112 triángulos por personaje (sin LOD).
- Bundle inicial medido en la línea base: pendiente de registrar con el mismo comando.

## Presupuesto de referencia

| Métrica | Objetivo |
| --- | ---: |
| Draw calls por escena | ≤ 400 |
| Triángulos visibles + sombras | ≤ 1,2 M |
| Luces con sombra | 1–2 |
| Triángulos por NPC | 3–8 k + LOD |
| Chunk inicial | ≤ 300 kB gzip |

## Después de la fase de rendimiento

Pendiente de completar con las mediciones posteriores. No se escribirán valores hasta medirlos en el navegador.

## Build

Registrar tamaño comprimido y sin comprimir por separado, sin mezclarlos.
