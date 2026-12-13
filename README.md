# Bluetooth Rapaz

Encuentra tus auriculares, tu reloj o tu teléfono desde la terminal del Mac. Elige el dispositivo, camina unos pasos y mira cómo cambia la señal. Si pasas de −80 a −58 dBm y la lectura se mantiene, prueba a buscar en esa zona.

<p align="center">
  <img src="images/caza.png" alt="Rapaz sigue los anuncios BLE del dispositivo número 11 con una señal de −58 dBm" width="90%">
</p>

Las cuatro capturas muestran una sesión real en macOS con `--passive --redact --lang es`. El número **#11** permite seguir el mismo dispositivo en la lista y en la búsqueda sin mostrar su nombre, dirección MAC ni UUID.

## Primeros pasos

Necesitas [Bun](https://bun.com/) 1.4.0 o posterior. Para buscar dispositivos también necesitas macOS 13 o posterior y Swift 5.9 o posterior. Si te faltan las herramientas de Apple, ejecuta `xcode-select --install`. Usa tu cuenta habitual, sin `sudo`.

Desde la carpeta del proyecto, empieza con una búsqueda pasiva. Podrás reconocer tus dispositivos por el nombre y seguir sus anuncios Bluetooth sin abrir una conexión.

```sh
./install.sh
./start.sh --passive
```

Al abrir Rapaz, concede acceso a Bluetooth a la terminal que estés usando. Si lo denegaste, revisa [Ajustes del Sistema → Privacidad y seguridad → Bluetooth](https://support.apple.com/es-es/guide/mac-help/mchl211c911f/mac). Una sesión SSH puede tener permisos distintos.

**Para compartir pantalla**, arranca con `./start.sh --passive --redact`. Así ocultas los datos de los dispositivos desde el primer fotograma.

**Para probarlo en macOS o Linux sin Bluetooth**, ejecuta `./start.sh --demo --lang es`. La demo usa datos simulados y prescinde de Swift. En el primer arranque se instalan las dependencias de `bun.lock`. Se recomienda una terminal de al menos 80 columnas y 24 filas.

## Buscar un dispositivo

<p align="center">
  <img src="images/portada.png" alt="Portada de Bluetooth Rapaz en español y modo privado" width="49%">
  <img src="images/lista.png" alt="Lista privada con la fila número 11 seleccionada, señal de −58 dBm y fuente BLE" width="49%">
</p>

1. Despierta el dispositivo. Si está en un estuche, ábrelo. Espera unos segundos para que aparezca en la lista.
2. Rapaz resalta la primera fila con señal. Elige la tuya con las flechas o `j/k` y pulsa Intro. La selección sigue al dispositivo aunque las filas cambien de orden.
3. Camina despacio y detente unos segundos después de cada cambio de dirección. Si la señal baja de forma sostenida, vuelve sobre tus pasos. Cuando veas **¡SEÑAL MUY FUERTE!**, revisa los objetos cercanos.
4. Pulsa `s` en macOS para activar los clics de proximidad. Con Esc vuelves a la lista y con `q` sales de Rapaz.

### Modos de búsqueda y comandos

| Comando | Comportamiento |
| --- | --- |
| `./start.sh` | Muestra la lista. Al seleccionar un dispositivo BLE intenta establecer un enlace GATT para medir la señal. |
| `./start.sh --passive` | Sigue anuncios BLE sin abrir conexiones GATT. Para equipos clásicos consulta lo que macOS ya conoce. |
| `./start.sh --redact` | Oculta nombres, alias, tipos e identificadores desde la primera pantalla y durante toda la sesión. Usa números locales. |
| `./start.sh --passive --redact` | Combina búsqueda sin conexión y pantalla privada. |
| `./start.sh --lang en` | Empieza en inglés. La tecla `i` cambia el idioma. |
| `./start.sh --doctor` | Comprueba los requisitos y el ejecutable sin iniciar el Bluetooth. Añade `--demo` para comprobar solo el simulador. |
| `./start.sh --help` | Muestra las opciones y su uso. |

Usa Rapaz con dispositivos propios o autorizados. El nombre anunciado puede repetirse o cambiar. La app selecciona por identificador. Un mismo equipo puede ocupar dos filas si aparece por BLE y por Bluetooth clásico. Los números son temporales y pueden cambiar si el dispositivo desaparece y vuelve.

### Cómo interpretar la señal

| Fuente | Qué significa |
| --- | --- |
| BLE | Anuncios de dispositivos cercanos. Algunos equipos anuncian con poca frecuencia. |
| GATT | Lecturas del enlace BLE, aproximadamente cada 0,3 s cuando se consigue conectar. |
| CLS | Información de dispositivos emparejados de `system_profiler`. Una fila sin dBm puede corresponder a un equipo desconectado. |

El RSSI mide la potencia recibida en dBm. Compara siempre las lecturas del mismo dispositivo y de la misma fuente. La pantalla usa la mediana de los últimos 4 segundos y compara esa ventana con los 8 segundos anteriores. Si no hay muestras recientes, conserva la última hasta 10 segundos. Después deja de mostrarla como actual. Los clics se silencian tras unos 4 segundos sin lecturas.

Las distancias son orientativas. Las paredes, el metal y tu cuerpo pueden cambiar la lectura. Rapaz no conoce la dirección del objeto ni puede hacerlo sonar. Si el dispositivo deja de emitir, la señal puede perderse. Si cambia de identificador, vuelve a seleccionarlo.

## Opciones y privacidad

Pulsa `o`, navega con las flechas, cambia con Intro o espacio y cierra con Esc. Pulsa `?` para consultar la ayuda.

<p align="center">
  <img src="images/opciones.png" alt="Opciones de idioma, sonido, tema y privacidad" width="80%">
</p>

Las preferencias se guardan en texto claro en `~/.config/bluetooth-rapaz/config.json`. Si quieres usar alias, puedes editar el archivo con la aplicación cerrada. Los alias se aplican por nombre y pueden coincidir en varias filas.

```json
{
  "lang": "auto",
  "sound": false,
  "theme": "rapaz",
  "showUnnamed": true,
  "redact": false,
  "tickMs": 150,
  "aliases": {
    "auriculares del salón": "Mis cascos"
  }
}
```

- Elige `auto`, `es` o `en` y uno de los temas `rapaz`, `aurora`, `alba` o `mono`.
- El refresco admite entre 75 y 1000 ms. El valor predeterminado es 150 ms.

### Datos locales y seguridad

Rapaz procesa los identificadores y las lecturas en memoria, sin telemetría ni historial de búsquedas. El modo privado oculta los datos en pantalla. El proceso de Bluetooth sigue usando el identificador para distinguir dos dispositivos con el mismo nombre.

- El archivo de preferencias tiene permisos `0600`. Los alias pueden incluir nombres reales. Evita compartirlo.
- Si actualizas desde la versión 0.1.0, revisa `~/.config/bluetooth-rapaz/devices.json`. Puede contener nombres y UUID. Rapaz ya no lo lee ni lo crea. Puedes borrarlo si quieres retirar esos datos.
- Para comunicar un fallo de seguridad, usa **Security → Report a vulnerability** en GitHub si está disponible o solicita un canal privado. Indica las versiones de Rapaz, macOS y Bun. Evita adjuntar datos personales o la salida de `system_profiler`.

## Si algo falla

| Síntoma | Qué hacer |
| --- | --- |
| Falta Bun o el helper | Ejecuta `./start.sh --doctor`. Instala Bun si falta y ejecuta `./install.sh`. |
| SIN PERMISO | Comprueba el permiso de la terminal local del Mac y vuelve a abrirla. La demo sigue disponible. |
| APAGADO | Enciende Bluetooth. La lista se reanuda y puedes volver a elegir el objetivo. |
| La lista está vacía | Espera unos segundos, despierta el aparato y activa **Mostrar anónimos** en opciones. |
| Sin lecturas | Acércate, comprueba que el aparato emite y elige su fila BLE si también aparece como clásico desconectado. |
| Las opciones no se guardan | Comprueba los permisos del directorio de configuración y que el archivo no supere 64 KiB. |

## Desarrollo y pruebas

```sh
./install.sh --demo
bun run check
bun audit
shellcheck start.sh install.sh

# En macOS
./install.sh
swift test --package-path helper
bun test/real.ts
bun test/real.ts --classic
```

`bun test` ejecuta las pruebas automáticas sin radio. `bun run check` añade la comprobación de tipos. Las dos últimas órdenes son voluntarias y requieren permiso. La primera exige al menos una lectura BLE con señal y comprueba la pantalla privada. La segunda busca una lectura de un equipo clásico que ya esté conectado. Ambas devuelven un código distinto de cero cuando no pueden confirmar el resultado.

La interfaz de [OpenTUI](https://opentui.com/) y el helper Swift se comunican mediante NDJSON por entrada y salida estándar. El helper vive en `helper/.build/release/rapaz-helper`. Para desarrollo, `--helper RUTA` ejecuta un binario local con los permisos del usuario. Usa únicamente código de confianza. Este parámetro se excluye con `--demo` y `--passive`.

Consulta las novedades y los cambios de compatibilidad en el [historial de cambios](CHANGELOG.md).
