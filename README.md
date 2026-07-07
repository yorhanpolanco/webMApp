# 🎥 Convertidor Múltiple de Videos MP4 a WebM (Desktop Application)

Una aplicación de escritorio profesional, de alto rendimiento y segura construida sobre **Electron**, **Node.js** y **FFmpeg** para la conversión paralela de videos MP4 al formato WebM (VP9 + Opus).

Diseñada con un enfoque en la eficiencia de recursos y la experiencia de usuario (UX), esta herramienta implementa un sistema de colas asínconas con priorización inteligente para procesar múltiples archivos de manera óptima.

---

## ✨ Características Principales

*   **⚡ Arquitectura Concurrent Batch**: Permite el encolamiento ilimitado de videos, ejecutando de forma simultánea hasta un máximo de 3 conversiones para evitar la saturación de CPU y excesiva E/S de disco.
*   **🧠 Algoritmo Shortest Job First (SJF)**: Optimiza el tiempo medio de espera en la cola. Al agregar múltiples archivos, la cola de espera se ordena dinámicamente según el tamaño del archivo, procesando los archivos más pequeños primero.
*   **🎨 Interfaz de Usuario Premium**: Interfaz moderna, minimalista y responsiva con barra de título personalizada integrada (*frameless design*), retroalimentación visual en tiempo real y soporte para estados de conversión (Esperando, Convirtiendo, Completado, Cancelado, Error).
*   **🛡️ Diseño de Seguridad Robusto**: Implementa las mejores prácticas de seguridad de Electron mediante la separación estricta de procesos (`contextIsolation: true`, `nodeIntegration: false`) a través de un puente seguro (`preload.js`).
*   **🛠️ Gestión de Ciclo de Vida del FFmpeg**: Soporte para la cancelación en caliente de tareas activas con terminación forzada del proceso FFmpeg (`SIGKILL`) y eliminación automática de fragmentos de archivos temporales residuales.
*   **📁 Acceso Directo de Salida**: Localización inmediata con un clic del archivo convertido dentro de la carpeta contenedora en el explorador de archivos nativo.

---

## 🛠️ Stack Tecnológico

*   **Framework**: Electron (v43+)
*   **Runtime**: Node.js (v16+)
*   **Procesamiento de Video**: FFmpeg integrado mediante `@ffmpeg-installer/ffmpeg` y `fluent-ffmpeg` para una portabilidad completa sin dependencias externas del sistema operativo.
*   **Empaquetado**: `electron-builder` configurado para compilaciones portables optimizadas.

---

## 📂 Estructura del Proyecto

El proyecto sigue una estructura limpia y desacoplada que separa las responsabilidades de interfaz, orquestación y procesamiento de medios:

```text
webMApp/
│
├── build/                # Recursos de compilación y empaquetado (íconos, etc.)
├── src/
│   ├── main.js           # Proceso Principal (IPC, ventanas y diálogos del OS)
│   ├── preload.js        # Context Bridge seguro para comunicación IPC
│   ├── renderer.js       # Proceso de Renderizado (Gestión del DOM y eventos de UI)
│   ├── JobQueue.js       # Gestor de la Cola de Conversión (Algoritmo SJF)
│   ├── ConversionService.js # Envoltura de FFmpeg para la lógica de transcodificación
│   ├── index.html        # Estructura de la aplicación
│   └── styles.css        # Diseño e identidad visual moderna
│
├── package.json          # Manifest del proyecto y dependencias
└── README.md             # Documentación técnica (este archivo)
```

---

## 🚀 Instalación y Desarrollo

### Prerrequisitos

*   [Node.js](https://nodejs.org/) (Versión recomendada: >= 18.x)
*   npm (Versión recomendada: >= 9.x)

### 1. Clonar el Repositorio

```bash
git clone <repo-url>
cd webMApp
```

### 2. Instalar Dependencias

Instala los módulos necesarios, incluidos los instaladores binarios de FFmpeg correspondientes al sistema operativo actual:

```bash
npm install
```

### 3. Ejecutar en Modo de Desarrollo

Inicia la aplicación de escritorio en modo sandbox local:

```bash
npm start
```

### 4. Compilar para Producción

Genera un ejecutable portable autónomo para Windows (`.exe` portable) listo para su distribución:

```bash
npm run dist
```

---

## ⚙️ Parámetros de Transcodificación (FFmpeg)

El convertidor está preconfigurado con un perfil óptimo que balancea la velocidad de codificación con la fidelidad de la imagen final utilizando codecs modernos:

### Códecs Utilizados
*   **Video**: VP9 (`libvpx-vp9`) - Codec de código abierto con una tasa de compresión altamente eficiente.
*   **Audio**: Opus (`libopus`) - Codec de audio de ultra-baja latencia y fidelidad superior a tasas de bits bajas.

### Configuración del Comando FFmpeg

```javascript
.inputOptions([
  '-fflags +genpts+discardcorrupt', // Repara marcas de tiempo y descarta frames corruptos
  '-avoid_negative_ts make_zero',   // Alinea las pistas de audio/video a cero
  '-err_detect ignore_err'          // Previene interrupciones abruptas por errores leves de decodificación
])
.outputOptions([
  '-r 30',                          // Fuerza salida a 30 FPS constantes
  '-vsync 1',                       // Sincronización del stream de video CFR
  '-crf 32',                        // Calidad Constante (Rango 0-63, 32 ofrece un gran equilibrio peso/calidad)
  '-b:v 0',                         // Obligatorio para habilitar el modo CRF puro en VP9
  '-deadline realtime',             // Configura velocidad de encoding en tiempo real (prioriza rendimiento)
  '-max_muxing_queue_size 4096'     // Incrementa el búfer para evitar errores de multiplexado en pistas complejas
])
```

---

## 🧠 Flujo de Trabajo Técnico (Detrás de Escena)

1.  **Selección de Archivos**: El renderizador solicita abrir el buscador de archivos del OS a través de un canal seguro de IPC (`dialog:openFiles`). El proceso principal valida la existencia física del archivo y verifica permisos de escritura temporal en el directorio destino antes de aceptar el archivo.
2.  **Encolamiento y Planificación (SJF)**: El `JobQueue` recibe la información del archivo y genera un ID de UUID único. Introduce el trabajo en la lista de espera y la ordena inmediatamente usando un criterio de ordenamiento ascendente por tamaño de archivo (`size`), asegurando que las conversiones rápidas ocurran primero.
3.  **Gestión de Hilos de FFmpeg**: Cuando hay espacio disponible en el pool (máximo 3 activos), el `JobQueue` extrae el siguiente ID y arranca `ConversionService.start()`. Este servicio inicia un subproceso hijo de FFmpeg.
4.  **Flujo Bidireccional de Progreso**: La salida estándar del proceso FFmpeg calcula de forma continua el porcentaje transcurrido y lo transmite de vuelta al Proceso Principal. Este lo retransmite al Renderer mediante `webContents.send('job:update')` para actualizar dinámicamente las barras de progreso sin bloquear la interfaz.
5.  **Ciclo de Salida e Interrupción**: Si una tarea finaliza con éxito, el sistema habilita el botón para revelar el archivo en el Explorador de Archivos de Windows. Si la tarea es cancelada por el usuario, el servicio de conversión detiene inmediatamente el subproceso de FFmpeg enviando una señal `SIGKILL`, aguarda un breve desfase de 500 ms para liberar los punteros del sistema de archivos y destruye el archivo temporal/parcial generado.

---

## 📄 Licencia

Este proyecto está bajo la Licencia **MIT**. Consulta el archivo [LICENSE](file:///c:/webMApp/LICENSE) para más detalles.

