# Spec 032 — No repetir la entrada del contenido que ya vino del servidor

- **Status:** draft (propuesta; no se implementa sin el visto bueno de Andrii)
- **Created:** 2026-12-23
- **Last updated:** 2026-12-23
- **Breaks public API:** no. Añade una opción; el comportamiento por defecto no cambia
- **Related:** auditoría externa, fase 4

## Problema

El navegador pinta el HTML del servidor. Al hidratar, `moveEnter`, `[move]`, `[moveAnimation]`, `moveInView`
y `moveText` aplican su primer fotograma, que suele ser invisible, y el contenido vuelve a entrar.

## Solución propuesta

```ts
provideMovement({ hydratedEntrances: 'skip' }); // por defecto, 'play': como hasta ahora
```

Con `'skip'`, un elemento que ya estaba en el HTML del servidor se queda como está. Lo creado después en el
cliente entra como siempre, y las salidas no cambian.

| Directiva                                                 | Con `'skip'`, sobre un elemento del servidor                                                      |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `moveEnter`, `[move]` / `moveAnimate`                     | No se anima la entrada                                                                            |
| `[moveAnimation]`                                         | Toma `animate` como estado actual sin animarlo; los cambios posteriores sí se animan              |
| `moveInView`, `moveText`                                  | Si ya está en pantalla, no se anima. Si queda más abajo, se oculta fuera de la vista y entra bien |
| `moveVariants`, gestos, `moveLoop`, `moveScroll`, salidas | Sin cambios                                                                                       |

## Cómo distinguir lo que vino del servidor

| Opción                                                  | Resultado                                                                                                                                  |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Anotar los elementos que existen antes de arrancar**  | Propuesta. La hidratación reutiliza esos mismos nodos, así que basta con preguntar si el elemento está en la lista                         |
| Todo lo creado antes de que la aplicación se estabilice | Falla en dos sentidos: salta contenido creado solo en el cliente y no cubre los bloques `@defer (hydrate on …)`, que se hidratan más tarde |
| Mirar si el elemento ya está en el documento            | No sirve: en el cliente también lo está cuando su padre ya está insertado                                                                  |
| Los atributos internos de Angular (`ngh`)               | No son API pública y Angular los borra al hidratar                                                                                         |

La lista es un `WeakSet` que se llena una vez al arrancar y solo si la opción está activa. Coste: un recorrido
de los elementos de la página. Si no hay HTML del servidor o la hidratación está desactivada, Angular crea
nodos nuevos, no están en la lista y todo se anima como ahora. Lo mismo ocurre con `ngSkipHydration`.

## Fuera de alcance

- Cambiar el valor por defecto. Se podría estudiar para la 2.0.
- Animar contenido del servidor antes de hidratar. Para eso está CSS, y así lo dice la documentación.

## Criterios de aceptación

- [ ] En una aplicación real con SSR, Angular 21 y 22: con `'skip'`, la opacidad del contenido visible no baja
      de 1 en ningún fotograma desde el primer pintado
- [ ] Lo creado después en el cliente se anima, también dentro de un bloque hidratado
- [ ] Un bloque `@defer (hydrate on interaction)` no repite su entrada
- [ ] Sin la opción, el comportamiento es idéntico al actual
- [ ] Presupuestos de tamaño, CHANGELOG.md y docs/ai/STATE.md al día
