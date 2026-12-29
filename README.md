<div align="center">

<img src="./docs/screenshots/banner.jpg" alt="Una ciudad de cine — Caza del tesoro geolocalizada por Valladolid" width="100%" />

# Una ciudad de cine: explora Valladolid mediante una caza del tesoro

**Aplicación web progresiva (PWA) educativa de cazas del tesoro geolocalizadas con mapas en vivo, dossier fotográfico y generador de rutas con inteligencia artificial.**

[![React 19](https://img.shields.io/badge/React-19-262626?style=for-the-badge&logo=react&logoColor=FED560)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-262626?style=for-the-badge&logo=typescript&logoColor=FED560)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-262626?style=for-the-badge&logo=vite&logoColor=FED560)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-262626?style=for-the-badge&logo=tailwindcss&logoColor=FED560)](https://tailwindcss.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Firestore_%26_Auth-262626?style=for-the-badge&logo=firebase&logoColor=FED560)](https://firebase.google.com/)
[![Gemini AI](https://img.shields.io/badge/Gemini_AI-Rutas_con_IA-262626?style=for-the-badge&logo=googlegemini&logoColor=FED560)](https://ai.google.dev/)
[![PWA / Android TWA](https://img.shields.io/badge/PWA_%2F_APK-Android_TWA-262626?style=for-the-badge&logo=android&logoColor=FED560)](https://www.pwabuilder.com/)

[Abrir la aplicación](https://ais-pre-2g5d4v6ep2xqqwnnhdwebn-800822518509.europe-west1.run.app) · [Funcionalidades](#-funcionalidades-principales) · [Tutorial rápido](#-tutorial-paso-a-paso) · [Crea tu propia ruta con IA](#-crea-tu-propia-ruta-con-ia) · [APK Android](#-empaquetado-como-apk-android-sin-barra-de-url) · [Cita académica](#-cita-académica)

</div>

---

## Acerca del proyecto

**«Una ciudad de cine: explora Valladolid mediante una caza del tesoro»** es una experiencia didáctica móvil diseñada para el aprendizaje del patrimonio histórico y urbano mediante la investigación sobre el terreno.

En la propuesta narrativa original, el alumnado asume el papel de un **equipo técnico de la Valladolid Movie Commission** (grupos de 4 estudiantes) encargado de elaborar un *book* visual con fotografías y datos históricos verificados de 8 enclaves del centro histórico de Valladolid para proponer localizaciones de una película histórica.

Además de la ruta predeterminada **«Caza del tesoro por Valladolid (2026)»**, el profesorado dispone de un estudio completo para diseñar nuevas cazas en cualquier ciudad, generar itinerarios completos en segundos con **IA**, importar actividades existentes de **Moodle** y seguir el progreso de los equipos en tiempo real.

---

## Funcionalidades principales

### Para el alumnado (móvil / PWA / APK)
- **Acceso inmediato sin registro**: botón **Iniciar la caza** (modo invitado con la ruta predeterminada) o entrada mediante un **código de aula de 6 caracteres**.
- **Navegación en 4 pestañas**:
  - **Plano**: mapa interactivo de Google Maps con ubicación GPS en directo, radios de validación (geofencing) y botón **Manda tu ubicación**.
  - **Prueba**: lectura de la pista histórica, pista adicional, preguntas tipo test y subida de evidencias fotográficas (con acceso rápido **Ir al Plano** para validar la llegada).
  - **Dossier**: ficha de investigación por parada con **lista de comprobación de información (4 ítems)** y **lista fotográfica (5 tomas)** que desbloquean el avance a la siguiente estación.
  - **Registro**: historial completo del equipo, puntuaciones y estado de revisión.
- **Instalable en el móvil**: funciona como Progressive Web App (PWA) y puede empaquetarse como APK de Android (TWA) sin barra de direcciones.

### Para el profesorado (Panel del Profesor)
- **Biblioteca «Tus cazas del tesoro»**: al iniciar sesión con Google, el panel abre directamente la vista general con todas las rutas creadas, borradores y códigos de aula.
- **Crea tu propia ruta con IA**: asistente guiado con cuestionario estructurado (ciudad, etapa educativa, duración, tema e instrucciones libres), vista previa editable sobre el mapa y guardado como borrador o caza activa.
- **Restaurar / Preparar «Caza del tesoro por Valladolid (2026)»**: botón con modal de confirmación para generar o restaurar la ruta predeterminada de 8 paradas sin perder su código de aula.
- **Importación desde Moodle**: soporte directo para archivos `.mbz` (copias de seguridad del módulo *TreasureHunt*), `treasurehunt.xml` y `.geojson`.
- **Seguimiento en directo y evaluación**: monitor de equipos, revisión y valoración de fotografías enviadas, guía didáctica integrada y exportación de resultados en **CSV** compatible con Moodle.
- **Ruta global predeterminada** (perfil administrador): opción para marcar una caza como la experiencia predeterminada que se abre desde **Iniciar la caza**.

---

## La ruta predeterminada: Valladolid (2026)

| # | Parada | Enfoque didáctico |
| :-: | :--- | :--- |
| 1 | **Antigua Casa de Beneficencia (s. XVI)** | Cambio y continuidad en las funciones históricas del edificio |
| 2 | **Palacio de los Vivero** | Contraste con el pasado y placa de la boda de los Reyes Católicos (1469) |
| 3 | **Colegio de San Gregorio** | Análisis iconográfico y escultórico de la fachada histórica |
| 4 | **Escultura «Lo profundo es el aire»** | Diálogo entre patrimonio contemporáneo y entorno histórico |
| 5 | **Palacio de Pimentel y estatua de Felipe II** | Fuentes primarias, arquitectura palaciega y personajes vinculados |
| 6 | **Palacio Real** | Usos institucionales a lo largo de la historia de la ciudad |
| 7 | **Entorno de Fabio Nelli y Palacio de Valverde** | Lectura espacial y orientación hacia el conjunto urbano (incluye reto RV) |
| 8 | **El Viejo Coso (cierre)** | Síntesis final y cierre del *book* de localizaciones |

---

## Galería visual

### Generador de rutas con IA
<p align="center">
  <img src="./docs/screenshots/generador-ia.jpg" alt="Vista conceptual del generador de rutas con IA en el Panel del Profesor" width="90%" />
</p>

### Patrimonio protagonista en Valladolid
<table>
  <tr>
    <td align="center" width="33%">
      <img src="./src/assets/images/real_san_pablo_1.jpg" alt="Iglesia de San Pablo, Valladolid" width="100%" /><br />
      <sub><strong>Iglesia de San Pablo</strong><br />Fachada principal del centro histórico</sub>
    </td>
    <td align="center" width="33%">
      <img src="./src/assets/images/real_san_pablo_1820.jpg" alt="Acuarela histórica de la Plaza de San Pablo (1820)" width="100%" /><br />
      <sub><strong>Plaza de San Pablo (1820)</strong><br />Contraste entre fuentes históricas y presente</sub>
    </td>
    <td align="center" width="33%">
      <img src="./src/assets/images/real_san_gregorio.jpg" alt="Detalle escultórico del Colegio de San Gregorio" width="100%" /><br />
      <sub><strong>Colegio de San Gregorio</strong><br />Detalle escultórico para el fotorreportaje</sub>
    </td>
  </tr>
</table>

> **Consejo para completar la galería:** puedes añadir capturas reales de tu teléfono en `docs/screenshots/` (por ejemplo `plano-movil.png`, `dossier.png`, `panel-profesor.png`) y enlazarlas aquí con el mismo formato Markdown.

---

## Tutorial paso a paso

### 1. Cómo jugar (Alumnado)
1. **Entra a la caza**: pulsa **Iniciar la caza** para jugar en modo invitado con la ruta predeterminada, o introduce el **código de 6 caracteres** facilitado por tu docente y el nombre de tu equipo.
2. **Desplázate con el «Plano»**: permite el acceso a la ubicación GPS en el navegador o en la app. Cuando estés dentro del círculo de la parada, pulsa **Manda tu ubicación**.
3. **Resuelve la «Prueba»**: lee la pista histórica, responde al reto planteado (si lo hay) y sube la fotografía solicitada. Si aún no has validado el GPS, usa **Ir al Plano** para regresar al mapa.
4. **Completa el «Dossier»**: registra los **4 datos clave** del edificio y marca/adjunta las **5 tomas fotográficas** de la lista de comprobación para desbloquear la siguiente parada.
5. **Revisa tu progreso**: consulta el **Registro** para ver tu puntuación, las paradas completadas y los comentarios del profesorado.

### 2. Cómo crear y gestionar rutas (Profesorado)
1. Pulsa **Panel del Profesor** en la página principal e inicia sesión con tu cuenta de Google.
2. Aterrizarás en **«Tus cazas del tesoro»**, desde donde puedes elegir una de tres opciones:
   - **Generar con IA**: describe la ciudad, temática, duración y nivel educativo; revisa y ajusta las paradas en el mapa interactivo y guarda la ruta como borrador o activa.
   - **Restaurar / Preparar Valladolid (2026)**: crea o restaura la caza predeterminada de 8 paradas con confirmación previa (si eres administrador, podrás marcarla también como la caza global predeterminada).
   - **Importar Moodle**: sube un archivo `.mbz`, `treasurehunt.xml` o `.geojson` para convertir tu actividad previa en una caza web lista para usar.
3. Activa la ruta y comparte con el aula el **código de 6 caracteres**.
4. Desde la pestaña de seguimiento, supervisa a los equipos en directo, revisa sus evidencias fotográficas y **exporta las calificaciones en CSV**.

---

## Crea tu propia ruta con IA

La aplicación integra un servidor Express (`server.ts`) conectado al SDK `@google/genai` que genera itinerarios educativos estructurados y listos para usar en el aula:

1. Abre el **Panel del Profesor** y pulsa **Generar con IA**.
2. Completa el cuestionario guiado (ciudad o barrio, materia, nivel educativo, número de paradas e instrucciones adicionales).
3. El servidor valida tu sesión de **Firebase Auth** (ID token con correo verificado), consulta al modelo de Gemini en modo estructurado y devuelve las paradas con coordenadas, pistas, preguntas, retos fotográficos y puntuación.
4. Revisa las ubicaciones en el **mapa editable**, ajusta textos o radios si lo necesitas y pulsa **Guardar**.

> La clave `GEMINI_API_KEY` se utiliza exclusivamente en el backend (`server.ts`) y **nunca** se expone al navegador.

---

## Empaquetado como APK Android sin barra de URL

La aplicación incluye soporte completo para **Digital Asset Links** (`.well-known/assetlinks.json`), necesario para que un APK generado con **PWABuilder** (Trusted Web Activity / TWA) se abra a pantalla completa sin mostrar la barra de direcciones del navegador.

1. El archivo se encuentra en [`public/.well-known/assetlinks.json`](./public/.well-known/assetlinks.json) con el paquete `studio.ai.caza_del_tesoro_una_ciudad_de_cine.twa`.
2. El servidor (`server.ts`) expone explícitamente `GET /.well-known/assetlinks.json` con cabecera `application/json` tanto en desarrollo como en producción, y el Service Worker (`vite.config.ts`) lo excluye del *fallback* SPA (`navigateFallbackDenylist`).
3. **Importante al volver a empaquetar en PWABuilder**: guarda siempre el archivo `.keystore` generado. Si creas una firma nueva, la huella **SHA-256** cambiará y deberás actualizar `sha256_cert_fingerprints` en `public/.well-known/assetlinks.json` y volver a publicar la aplicación.
4. Para verificar que está correctamente publicado, comprueba en el navegador:
   ```text
   https://<tu-dominio>/.well-known/assetlinks.json
   ```

---

## Instalación local y variables de entorno

### Requisitos previos
- **Node.js** 20 o superior
- Proyecto de **Firebase** con **Firestore** y **Authentication** (inicio de sesión con Google)
- Clave de **Google Maps Platform** (Maps JavaScript API)
- Clave de **Gemini API** (solo necesaria para el generador de rutas con IA)

### Pasos

```bash
# 1. Clonar el repositorio
git clone <url-de-tu-repositorio>
cd <carpeta-del-repositorio>

# 2. Instalar dependencias
npm install

# 3. Configurar variables de entorno
cp .env.example .env
# Rellena GEMINI_API_KEY, VITE_GOOGLE_MAPS_API_KEY y APP_URL

# 4. Ejecutar en desarrollo (Express + Vite en el puerto 3000)
npm run dev

# 5. Compilar y ejecutar en producción
npm run build
npm start
```

### Variables de entorno (`.env.example`)

| Variable | Ámbito | Descripción |
| :--- | :---: | :--- |
| `GEMINI_API_KEY` | Servidor | Clave de API de Gemini para el endpoint `/api/ai/generate-hunt` |
| `VITE_GOOGLE_MAPS_API_KEY` | Cliente | Clave de Google Maps Platform para mapas interactivos y geofencing |
| `APP_URL` | Servidor | URL pública donde está alojada la aplicación |

### Scripts disponibles

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia `server.ts` (Express + middleware de Vite) en el puerto `3000` |
| `npm run build` | Compila el frontend con Vite en `dist/` (incluyendo PWA y `.well-known/`) |
| `npm start` | Arranca el servidor de producción (`node server.ts`) |
| `npm run lint` | Ejecuta la comprobación de tipos con TypeScript (`tsc --noEmit`) |

---

## Seguridad y arquitectura

- **Backend**: `server.ts` con Express, validación de tokens mediante `firebase-admin/auth` (`verifyIdToken`) sin necesidad de credenciales IAM adicionales, sanitización estricta de salidas JSON de IA y reintentos con espera exponencial.
- **Base de datos y reglas**: `firestore.rules` controla el acceso por propietario y rol, permitiendo lectura pública segura solo de los datos necesarios para jugar por código de aula o en modo invitado.
- **Estructura principal del proyecto**:

```text
├── docs/screenshots/              # Recursos visuales del README y portada de GitHub
├── public/
│   ├── .well-known/assetlinks.json # Verificación Digital Asset Links (APK / TWA)
│   └── pwa-*.png, app-logo.png    # Iconos de la aplicación instalable (PWA)
├── src/
│   ├── assets/images/             # Fotografías de Valladolid y recursos visuales
│   ├── components/
│   │   ├── AIGuideSection.tsx     # Guía visual «Crea tu propia ruta con IA»
│   │   ├── AIHuntGenerator.tsx    # Asistente de generación de rutas con IA
│   │   ├── CineGuidePanel.tsx     # Carta y guía didáctica Valladolid Movie Commission
│   │   ├── DossierView.tsx        # Lista de comprobación (4 datos + 5 fotos)
│   │   ├── FieldMap.tsx           # Mapa interactivo y geofencing GPS
│   │   ├── LandingView.tsx        # Portada principal y acceso por código / invitado
│   │   ├── MoodleImportModal.tsx  # Importador .mbz, treasurehunt.xml y .geojson
│   │   ├── PWAControls.tsx        # Controles de instalación y actualización PWA
│   │   ├── StudentPlayer.tsx      # Experiencia de juego (Plano, Prueba, Dossier, Registro)
│   │   └── TeacherStudio.tsx      # Panel del Profesor y biblioteca de cazas
│   ├── data/ciudadDeCine.ts       # Datos y 8 paradas de «Una ciudad de cine»
│   └── lib/firestoreApi.ts        # Capa de acceso a Firebase Firestore
├── firestore.rules                # Reglas de seguridad de Firestore
├── server.ts                      # Servidor Express, ruta IA y assetlinks.json
├── vite.config.ts                 # Configuración de Vite y vite-plugin-pwa
└── .env.example                   # Plantilla de variables de entorno (sin secretos)
```

---

## Cita académica

Si utilizas o adaptas esta propuesta didáctica en tu docencia o investigación, por favor cita la publicación de referencia:

> de la Calle Carracedo, M., López Torres, E. y Miguel-Revilla, D. (2026). *Una ciudad de cine: explora Valladolid mediante una caza del tesoro*. **Íber. Didáctica de las Ciencias Sociales, Geografía e Historia**, núm. 124 (pp. 15–19), julio 2026.

Proyecto desarrollado en el marco del **GID INNÓDICS · Universidad de Valladolid (Grupo VaDHis)** y el PID *«La Caza del Tesoro con IA y otras tecnologías emergentes para la enseñanza-aprendizaje del entorno local»* (Vicerrectorado de Innovación Docente y Transformación Digital, UVa).

---

## Créditos de imágenes

- **Iglesia de San Pablo**: Fernandopascullo, vía Wikimedia Commons (CC BY-SA 4.0).
- **Acuarela histórica de la Plaza de San Pablo (1820)**: Valentín Carderera y Solano, vía Wikimedia Commons (dominio público).
- **Detalle escultórico (Colegio de San Gregorio)**: Rowanwindwhistler, vía Wikimedia Commons (CC BY-SA 3.0).
- **Banner y recurso gráfico del generador con IA**: ilustraciones conceptuales creadas para la documentación del repositorio (`docs/screenshots/`).
