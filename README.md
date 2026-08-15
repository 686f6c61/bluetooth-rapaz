# Bluetooth Rapaz

Encuentra dispositivos Bluetooth perdidos siguiendo la señal, desde el
terminal de macOS. Como un ave rapaz: sobrevuela la habitación guiándose
por la fuerza de la señal (RSSI) hasta dar con la presa.

Interfaz hecha con [OpenTUI](https://opentui.com), en **español e
inglés** (tecla `i` para cambiar).

<p align="center">
  <img src="images/portada.png" alt="Portada de Bluetooth Rapaz" width="49%">
  <img src="images/lista.png" alt="Lista de dispositivos por señal" width="49%">
</p>
<p align="center">
  <em>La portada con el pájaro, y la lista preguntando «¿Ves el tuyo?»</em>
</p>

## Puesta en marcha

Lo más rápido — dos comandos que lo hacen todo (Bun, compilador,
dependencias y helper):

```sh
./install.sh      # una sola vez
./start.sh        # cada vez que quieras usarlo
```

`start.sh` recompila solo lo que falte y admite los mismos argumentos
que la app: `./start.sh --demo` (simulador), `./start.sh --lang en`, …

Si prefieres ver los pasos que `install.sh` ejecuta por ti:

**1. Instala [Bun](https://bun.sh)** (el runtime de la interfaz):

```sh
curl -fsSL https://bun.sh/install | bash
```

**2. Instala las Command Line Tools de Xcode** (compilan la radio en
Swift; si ya tienes Xcode, ya las tienes):

```sh
xcode-select --install
```

**3. Descarga las dependencias**, desde la carpeta del proyecto:

```sh
bun install
```

**4. Compila el helper** (la parte que habla con el Bluetooth):

```sh
bun run build:helper
```

**5. Arranca:**

```sh
bun start
```

La primera vez, macOS pedirá **permiso de Bluetooth** para tu terminal:
concédelo (es la radio; sin él no hay nada que rastrear). Si el aviso no
aparece o lo denegaste: **Ajustes del Sistema > Privacidad y seguridad >
Bluetooth**, activa tu terminal (Terminal, iTerm, Warp…) y vuelve a
arrancar la app. Requiere macOS 13 o superior.

## Cómo encontrar un dispositivo

1. Al arrancar, la portada presenta el ave, el nombre en grande y la
   versión, con una barra de precarga mientras la radio despierta; se
   retira sola en cuanto hay dispositivos (o con cualquier tecla).
2. La lista pregunta **«¿Ves el tuyo?»**: es un escaneo continuo
   ordenado por fuerza de señal (el más cerca, arriba). Elígelo con `j/k`
   y `⏎` — a partir de ahí, solo ese cuenta.
3. **El guía te lleva de la mano.** Una antena no da rumbo, pero el
   movimiento sí: camina despacio en cualquier dirección y la app te
   dice qué hacer:
   - *«¡Buen rumbo! La señal sube, sigue así»* — no cambies de dirección.
   - *«Se enfría — date la vuelta»* — volviendo por donde viniste.
   - *«La señal no cambia — gira 90°»* — prueba otro rumbo.
   - La sublínea da la distancia orientativa: *misma habitación · ~5-8 m*,
     *misma mesa · ~2-3 m*…
4. Al acercarte el guía cambia de fase: *«¡Muy cerca! Pasos cortos, muy
   despacio»* — ya no hace falta caminar largo, solo barrer la zona.
5. Con señal de brazo (≥ −45 dBm), celebración: **«¡AQUÍ ESTÁ!»** con
   la lista de escondites típicos: cojines, papeles, bolsillos, sofá…
   Si la señal se pierde por el camino: *«vuelve sobre tus pasos»*.

<p align="center">
  <img src="images/caza.png" alt="Caza guiada: el guía dice «¡Buen rumbo!»" width="80%">
</p>
<p align="center">
  <em>La caza en plena acción: el guía anima, la señal en grande y la tendencia ▲</em>
</p>

6. Pulsa `s` si prefieres oírlo: clics que se aceleran como un sensor de
   aparcamiento — puedes barrer la habitación mirándola, no la pantalla.
7. `esc` vuelve a la lista, `q` sale.

Consejo: fíate de la **tendencia**, no de lecturas sueltas — un muro o
un cuerpo delante atenúa la señal más que diez metros de salón.

### ¿Quieres probarlo sin radio?

```sh
bun demo          # simulador: la app completa con datos falsos
bun start --lang en   # arrancar directo en inglés
```

## Solución de problemas

| Síntoma | Qué hacer |
| --- | --- |
| `Swift helper not found` | `./start.sh` lo recompila solo (o `./install.sh` reinstala todo) |
| Cabecera con `BT SIN PERMISO` | Concede Bluetooth a tu terminal (ruta arriba) y reinicia la app |
| Cabecera con `BT APAGADO` | Enciende el Bluetooth del Mac |
| La lista no se llena | El dispositivo debe estar **encendido y despierto**; los AirPods en el estuche no emiten (ábrelo); espera 10-20 s |
| No veo mi dispositivo | Puede estar como fila anónima de solo UUID (los Apple rotan su dirección); acércate o activa "Mostrar anónimos" en `o` |
| No suenan los clics | Actívalos con `s` en la caza, y revisa que "Sonido" esté en `sí` en `o` |
| Edité `config.json` a mano | Reinicia la app: el fichero se lee al arrancar (los cambios desde `o` sí son inmediatos) |

## Configuración

Pulsa `o` en la app para abrir **OPCIONES** (navega con `j/k`, cambia con
`⏎`, cierra con `esc`). Todo se guarda al instante en
`~/.config/bluetooth-rapaz/config.json`. La última fila, **Ver la
portada**, es una acción: `⏎` vuelve a mostrar la intro (se quita con
`esc`).

<p align="center">
  <img src="images/opciones.png" alt="Pantalla de opciones" width="80%">
</p>


| Opción             | Valores            | Qué hace                                              |
| ------------------ | ------------------ | ----------------------------------------------------- |
| `lang`             | `auto`/`es`/`en`   | Idioma de la interfaz                                 |
| `sound`            | `true`/`false`     | Sonido **por defecto** al cazar (se cambia en vivo con `s`) |
| `theme`            | `rapaz`/`aurora`/`alba`/`mono` | Tema visual                            |
| `showUnnamed`      | `true`/`false`     | Ocultar las filas anónimas de solo UUID               |
| `redact`           | `true`/`false`     | Enmascarar nombres (para grabar vídeo)               |
| `tickMs`           | nº (150)           | Ritmo de repintado de la UI en ms                     |
| `aliases`          | objeto             | Nombres de pantalla por dispositivo (ver abajo)      |

Temas:

- **rapaz** — oscuro con cian (el original)
- **aurora** — oscuro con verdes y violetas
- **alba** — claro, para salas luminosas o pantallas de día
- **mono** — blanco y negro de alto contraste; la cercanía se lee como brillo

### Alias de nombres

Para que un dispositivo se muestre con otro nombre (tu seudónimo, por
ejemplo, en vez del nombre real que emite), añade entradas a `aliases`:
la clave es el nombre real en minúsculas (los espacios raros como el
espacio duro de los Apple Watch se normalizan) y el valor, el que
quieres ver:

```json
"aliases": {
  "apple watch de rafael": "Apple Watch de 686f6c61"
}
```

## Ritmos de refresco

| Qué                        | Cada cuánto                                     |
| -------------------------- | ----------------------------------------------- |
| Anuncios BLE de la radio   | continuo (varios por segundo y dispositivo)     |
| Eventos de lista           | 1 s por dispositivo (clásico: cada 2 s)          |
| Lecturas GATT en caza      | 0,3 s (~3 Hz)                                   |
| Sondéo clásico             | 0,4 s, pero solo cuenta valores nuevos (3-12 s) |
| Repintado de la UI         | `tickMs` (150 ms por defecto)                   |
| Valor mostrado             | mediana de los últimos 4 s                      |
| Tendencia                  | últimos 4 s frente a los 8 s previos            |

## Cómo funciona

La señal RSSI (dBm, negativa) dice a qué distancia está el dispositivo:
más cerca de cero = más cerca. Es un indicador **grueso** —muros, metal
y cuerpos la atenúan— así que se trabaja con tendencia, no con lecturas
sueltas:

| dBm        | Significado              |
| ---------- | ------------------------ |
| −45 o más  | a el alcance de la mano  |
| −60        | misma mesa               |
| −72        | misma habitación         |
| −85        | lejos, o detrás de algo  |

Tres fuentes de señal, de mejor a peor calidad:

1. **Enlace GATT** — tras conectar por BLE, `readRSSI()` da lecturas
   frescas ~3 veces por segundo. Es la buena.
2. **Anuncios BLE** — pasivos; escasos porque Apple rota la dirección
   de anuncio cada ~15 minutos.
3. **Clásico** — `system_profiler`, por dirección pública estable.
   macOS la cachea 3-12 s: solo cuenta un valor cuando cambia.

El número mostrado es la **mediana** de los últimos 4 s (un reflejo no
mueve la aguja), la **tendencia** compara los últimos 4 s contra los 8 s
anteriores, y los **clics** aceleran de 1/s a 14/s entre −95 y −50 dBm.
El silencio significa señal vieja, no que el dispositivo no esté.

## Arquitectura

```
index.ts                UI (OpenTUI + Bun): survey, caza, i18n, ayuda
src/                    i18n · lógica de señal · store · cliente · demo
helper/ (SwiftPM)       rapaz-helper: CoreBluetooth + system_profiler
test/                   pruebas headless de la UI y end-to-end real
```

La UI y la radio son procesos separados que hablan NDJSON por stdio
(eventos de dispositivo/lectura/estado en un sentido; comandos
`track`/`release`/`sound` en el otro). El binario vive en
`helper/.build/release/rapaz-helper`.

```sh
bun test            # pruebas headless de la UI (sin radio)
bun test/real.ts    # prueba end-to-end con la radio real
```

## Limitaciones honestas

- Da **distancia, no dirección**: una antena no tiene rumbo. Camina
  despacio y deja que la flecha trabaje.
- Solo encuentra dispositivos **encendidos** y a ~10-20 m en interior
  (menos a través de muros).
- Los AirPods dentro del estuche con la tapa cerrada apenas emiten;
  si están emparejados con otro aparato puede que ni anuncien.
- No puede hacer sonar el dispositivo (eso es cosa de Encontrar).
- El mismo aparato puede asomar como varias filas anónimas (Apple rota
  direcciones); si trae nombre, se funden en una.

## Teclas

| Tecla   | Acción                                  |
| ------- | --------------------------------------- |
| `j/k` `↑/↓` | elegir dispositivo                 |
| `⏎`     | cazar el seleccionado                   |
| `esc`   | volver a la lista                       |
| `s`     | clics de proximidad on/off (persiste)   |
| `o`     | opciones (idioma, sonido, tema...)      |
| `i`     | cambiar idioma (es/en)                  |
| `?`     | ayuda                                   |
| `q`     | salir                                   |
