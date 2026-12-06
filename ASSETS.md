# ASSETS Y LICENCIAS

Manifiesto de todo recurso externo incorporado al repositorio. Si un asset no figura aquí, no debe asumirse su licencia.

| Recurso | Autor / origen | Licencia | Fecha | Uso |
| --- | --- | --- | --- | --- |
| Three.js 0.170 | Three.js Authors · https://threejs.org | MIT | 2026-12-05 (verificación) | Motor de render, post-proceso y utilidades |
| Vite 7 | Vite contributors · https://vite.dev | MIT | 2026-12-05 (verificación) | Bundler y servidor de desarrollo |
| `@rollup/wasm-node` 4.70 | Rollup contributors | MIT | 2026-12-05 | Workaround obligatorio: Application Control bloquea los binarios nativos de Rollup en el equipo de desarrollo |
| Bebas Neue | Fontsource · Dharmatype | SIL Open Font License 1.1 | 2026-12-05 (verificación) | Tipografía de títulos |
| Special Elite | Fontsource · Astigmatic | SIL Open Font License 1.1 | 2026-12-05 (verificación) | Tipografía documental |
| IBM Plex Mono | Fontsource · IBM | SIL Open Font License 1.1 | 2026-12-05 (verificación) | Tipografía de consola e interfaz |
| Xbot.glb | Mixamo / Adobe, vía ejemplos de Three.js | Sujeto a los términos de Mixamo / Adobe | preexistente | Rig humanoide base para viajeros y Timmy |

## Notas

- **No se incorporaron assets externos nuevos** en esta iteración. Escenarios, materiales, texturas, iluminación, interfaz y audio siguen siendo procedurales o código original.
- **Xbot** no se redistribuye como asset suelto ni se presenta como CC0. Antes de una publicación comercial debe revisarse la licencia vigente de Mixamo / Adobe.
- Las fuentes se sirven localmente desde `node_modules` mediante Fontsource; no hay CDN en runtime.
- Cualquier asset futuro debe registrarse aquí con autor, URL, licencia, fecha y uso antes de integrarse.
