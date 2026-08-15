# Changelog

Los formatos y el esfuerzo siguen [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/),
y el proyecto se rige por [SemVer](https://semver.org/lang/es/).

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
