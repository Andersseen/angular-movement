# Spec 031 — Interrumpir una animación sin saltos

- **Status:** implementada; aprobada por Andrii el 2026-12-24, con las salidas que interrumpen una entrada incluidas
- **Created:** 2026-12-23
- **Last updated:** 2026-12-24
- **Breaks public API:** no. Cambia el comportamiento visible de API estables al interrumpirlas
- **Related:** auditoría externa, fase 3; spec 028 (`MoveAnimator` con estado de destino)

## Problema

Al cambiar de estado a mitad de animación, las directivas cancelan y vuelven a empezar desde un extremo.
Medido en Chromium con la librería compilada, a mitad de un recorrido lineal de 1 s:

| Directiva                      | Antes de interrumpir | Primer fotograma después |
| ------------------------------ | -------------------- | ------------------------ |
| `moveVariants`                 | 100 px, opacidad 0,6 | 200 px, opacidad 0,2     |
| `moveAnimation`                | 100 px, opacidad 0,6 | 200 px, opacidad 0,2     |
| `moveWhileHover` (al salir)    | 20 px, opacidad 0,75 | 40 px, opacidad 0,5      |
| `moveWhileFocus` (al salir)    | 20 px, opacidad 0,75 | 40 px, opacidad 0,5      |
| `moveWhileTap` (al soltar)     | escala 0,8           | escala 0,6               |
| `*movePresence` (al reabrir)   | 50 px, opacidad 0,5  | 0 px, opacidad 1         |
| `*movePresenceFor` (al volver) | 50 px, opacidad 0,5  | 0 px, opacidad 1         |

Con muelle pasa lo mismo: `moveVariants` salta de 229 px a 200 px en el rebote.

## Solución propuesta

Una función interna, `continueFrames()`, junto a `animate-to-state.ts`; `LeaveCycle` la usa para la salida
y la vuelta de un elemento. Antes de cancelar, lee el valor
visible de cada propiedad que se va a animar y lo pone como primer valor de los fotogramas nuevos. Después
se cancela el reproductor anterior **de esa misma directiva** y el motor anima como hasta ahora.

Comparte con `animateToState` la lectura de lo visible, pero no la llama. `animateToState` cancela cualquier
animación del elemento y escribe `transform`, así que rompería `lift` + `press`. Aquí cada directiva toca solo
sus canales (`translate` una, `scale` la otra) y las dos se siguen combinando.

Solo cambia lo que se interrumpe. Una animación que termina o que empieza en reposo da los mismos fotogramas.

### Qué cambia en cada directiva

1. **`moveVariants` y `moveAnimation`:** el estado nuevo empieza en lo visible.
2. **`moveWhileHover`, `moveWhileTap` y `moveWhileFocus`:** entrar y salir empiezan en lo visible.
3. **`cancelLeave()`** en `moveLeave`, `[move]`, `moveVariants` y `moveAnimation`, usado por `*movePresence` y
   `*movePresenceFor`: el elemento vuelve desde donde está hasta su reposo, con la duración, la curva o el
   muelle de la salida y sin retraso. Al acabar, sus estilos en línea quedan como antes de la salida.

### Casos

| Caso                                    | Comportamiento                                                                                                                                                                |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Más de dos valores                      | Hacia un estado: `[visible, b, c]`. Al volver de hover, tap, focus o una salida: directo al reposo, `[visible, reposo]`, sin repasar los intermedios                          |
| `times`                                 | Se conservan, porque el número de fotogramas no cambia                                                                                                                        |
| `transition` por propiedad              | Igual que hoy, con cada propiedad desde su valor visible                                                                                                                      |
| Propiedad que el estado nuevo no nombra | Termina de ir a su destino anterior, que es donde estaría si nadie la hubiera interrumpido. Hoy salta                                                                         |
| `staggerChildren` y retrasos            | Se respetan. Durante la espera, el elemento se queda quieto donde estaba                                                                                                      |
| Duración                                | La configurada, aunque quede menos recorrido. No se acorta                                                                                                                    |
| `moveReverseDuration`                   | Igual que hoy. `0` sigue siendo un cambio inmediato                                                                                                                           |
| Muelle                                  | Empieza en la posición visible con velocidad 0. No hay salto de posición, pero sí un cambio de velocidad. Conservarla exige un muelle por canal; se deja como mejora separada |
| Unidades y `calc()`                     | Lo visible se lee en px y el navegador interpola hasta la unidad de destino                                                                                                   |
| SVG (`pathLength`, `pathOffset`)        | Se leen `stroke-dasharray` y `stroke-dashoffset` ya calculados                                                                                                                |
| `transform` en línea                    | La base del autor se conserva; se continúa solo el desplazamiento añadido                                                                                                     |
| Movimiento reducido y `disabled`        | Igual que hoy: cambio inmediato. Con `reducedMotion: 'fade'`, la opacidad empieza en la visible                                                                               |
| Servidor                                | Igual que hoy: no se anima                                                                                                                                                    |

## Cerrar mientras entra

Es el mismo salto, en sentido contrario, y la auditoría no lo pedía. Si se cierra un panel a mitad de
`moveEnter` o `[move]`, la salida empieza en el extremo: de 50 px y opacidad 0,5 a 0 px y opacidad 1.

Andrii aprobó incluirlo. La salida empieza en lo visible. Si el elemento se vuelve a mostrar, termina la
entrada que se había interrumpido.

## Fuera de alcance

- Conservar la velocidad del muelle entre directivas.
- `moveTarget`, `moveTrigger`, `moveLayout`, `moveDrag` y `injectMotionScope`.
- Dos directivas que animan la misma propiedad: sigue ganando la última.
- API, selectores o entradas nuevas.

## Criterios de aceptación

- [x] `e2e-library/interruption.spec.ts` interrumpe cada directiva al 25, 50 y 75 %, con y sin muelle. El
      primer fotograma queda a menos de 0,5 px y 0,01 de opacidad o escala de lo visible, en Chromium,
      Firefox y WebKit
- [x] `lift` y `press` a la vez se combinan antes, durante y después de interrumpir cualquiera de los dos
- [x] Tests de cada fila de la tabla de casos
- [x] Los tests actuales pasan sin relajarlos
- [x] `measure-bundle.mjs`: ninguna directiva sube más de 2 KB comprimidos; si alguna lo hace, se avisa
- [x] CHANGELOG.md y docs/ai/STATE.md al día

## Plan

- [x] 1. `engines/continue-frames.ts` y sus tests
- [x] 2. `moveVariants` y `moveAnimation`
- [x] 3. Hover, tap y focus
- [x] 4. `cancelLeave()` en presencia y listas
- [x] 5. Las salidas que interrumpen una entrada
