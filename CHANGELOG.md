# Historial de cambios

Este proyecto sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el [versionado semántico](https://semver.org/lang/es/).

## [0.2.0] — En preparación

### Añadido

- Con `--passive` puedes seguir anuncios BLE sin abrir una conexión GATT. Combínalo con `--redact` para compartir pantalla sin mostrar nombres, alias, direcciones ni UUID.
- Cada dispositivo recibe un número temporal que aparece tanto en la lista como en la búsqueda.
- `--doctor` comprueba la instalación sin activar la radio. También se incluyen `--help`, `--version` e indicaciones para resolver problemas de permisos.
- El README muestra una búsqueda real en macOS con la vista privada activada.

### Corregido

- Al arrancar, el cursor pasa a la primera fila con señal si solo habían aparecido equipos emparejados sin lectura. Si ya elegiste una fila, Rapaz conserva tu selección.
- Intro abre el dispositivo que aparece seleccionado aunque cambie el orden, se oculten anónimos o varios dispositivos compartan nombre.
- Al detener una búsqueda se liberan las conexiones y los temporizadores. Las lecturas antiguas caducan y al volver a encender Bluetooth se reanuda el escaneo.
- La consulta de equipos clásicos se ejecuta en segundo plano. La portada cabe en una terminal de 80×24 y la demo funciona en Linux sin Swift.

### Seguridad y privacidad

- Rapaz limita el tamaño de los mensajes, valida los datos recibidos y filtra caracteres de control antes de mostrar texto en la terminal.
- Las preferencias se escriben de forma atómica con permisos privados. Rapaz deja de guardar nombres y UUID en `devices.json`. Si actualizas desde 0.1.0, puedes eliminar la caché anterior siguiendo el [README](README.md#datos-locales-y-seguridad).
- La instalación usa las versiones fijadas en `bun.lock` y desactiva los scripts de los paquetes. Bun se instala por separado.

### Compatibilidad y desarrollo

- Bun 1.4.0 o posterior. Probado con Bun 1.4.5, OpenTUI 0.9.17 y TypeScript 7.0.2.
- El ejecutable Swift selecciona por identificador con `track --id`. Se retira `--name` para evitar ambigüedades.
- Se incorporan pruebas de Bun y Swift, comprobaciones para Linux y macOS en GitHub Actions y actualizaciones de Dependabot.

## [0.1.0] — 2026-08-15

Primer lanzamiento público.

### Añadido

- **Reconocimiento**: escaneo BLE continuo + dispositivos emparejados
  (clásicos), lista ordenada por señal con barras, pico visto y chip de
  fuente (GATT/BLE/CLS); los anónimos de solo UUID van en sección aparte
  con las direcciones rotativas de Apple acortadas.
- **Caza guiada**: eliges «el tuyo» y un guía te instruye en grande —
  «¡Buen rumbo!», «Se enfría — date la vuelta», «gira 90°» — con
  distancia orientativa por banda (~1 m, misma mesa, misma habitación),
  fase de afinado «pasos cortos», celebración «¡AQUÍ ESTÁ!» con lista
  de escondites, y recuperación de señal perdida.
- **Tres fuentes de RSSI** ordenadas por calidad: enlace GATT
  (`readRSSI()` a ~3 Hz con reconexión automática), anuncios BLE
  pasivos, y clásico vía `system_profiler` contando solo valores nuevos
  (macOS cachea 3-12 s).
- **Señal honesta**: mediana de 4 s para el valor mostrado (un reflejo
  no mueve la aguja), tendencia comparando 4 s contra los 8 s previos,
  chispa de historial y clics de sensor de aparcamiento (1/s → 14/s
  entre −95 y −50 dBm) gestionados por el helper con AudioToolbox.
- **Portada** con precarga animada (barra, spinner, estado de la radio)
  y versión; revisible desde opciones, se retira sola o con cualquier tecla.
- **Opciones persistentes** en `~/.config/bluetooth-rapaz/config.json`:
  idioma (es/en/auto), sonido por defecto, tema, mostrar anónimos,
  redacción de nombres para grabar vídeo, ritmo de repintado y
  **alias de nombres** (con normalización de espacios Unicode: el
  espacio duro de los Apple Watch casa con espacios normales).
- **Cuatro temas**: rapaz (oscuro cian), aurora (verdes y violetas),
  alba (claro) y mono (alto contraste; la cercanía se lee como brillo).
- **UI/UX**: filas con selección a todo lo ancho, reglas con título
  empotrado, teclas como chips, escalas bajo las barras, ayuda y
  panel de opciones con caja y título.
- **Instalación en dos comandos**: `./install.sh` (Bun, CLT,
  dependencias, helper) y `./start.sh` (auto-repara y arranca);
  modo demo sin radio (`bun demo`).
- **Pruebas**: 15 comprobaciones headless de la UI (alias, redacción,
  opciones, caza, máquina de estados del guía) y prueba end-to-end con
  radio real.

### Notas

- Requiere macOS 13+, permiso de Bluetooth para el terminal.
- Da distancia, no dirección: una antena no tiene rumbo.
