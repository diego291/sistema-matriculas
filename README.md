# Matrícula SIGES + Pacamara

Formulario web para registrar la matrícula **una sola vez** con todos los campos que piden SIGES y Pacamara (137 campos, unidos y sin repetir). Los datos quedan en una **hoja de Google** que sirve de base de datos; de ahí salen luego a cada sistema.

- Formulario por pasos, igual que el asistente de SIGES: identificación, estudiante, responsable, datos de ingreso.
- Cada campo indica si lo pide **SIGES**, **Pacamara** o **Ambos**, y marca los obligatorios.
- Listas desplegables con los textos exactos de SIGES. La traducción a Pacamara está en `js/schema.js` (`equiv`).
- Validación de DUI (9 dígitos, sin guion), fechas, teléfonos (8 dígitos) y correo.
- Nombre en partida de nacimiento automático a partir de nombres y apellidos.
- **Duplicar** hermanos (copia apellidos, responsable, domicilio y hogar) y **reutilizar responsable** por DUI.
- Datos de ingreso comunes (sede, nivel, año lectivo, grado, sección) que se llenan solos en cada estudiante nuevo.
- Funciona sin internet: guarda en el navegador y sube los cambios a la hoja cuando vuelve la conexión.
- Importar y exportar CSV con las mismas columnas de la plantilla de Excel (`plantilla/`).

## Puesta en marcha (una vez, ~10 minutos)

### 1. La hoja de Google
1. Crea una hoja de cálculo nueva en Google Drive.
2. **Extensiones → Apps Script**. Borra el contenido y pega `apps-script/Code.gs`.
3. En la primera línea cambia `TOKEN` por un código largo (solo lo conocerá tu equipo).
4. **Implementar → Nueva implementación → Aplicación web**
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier persona**
5. Autoriza los permisos y copia la **URL** que termina en `/exec`.

### 2. La web en GitHub Pages
1. En el repositorio: **Settings → Pages → Deploy from a branch → `main` → carpeta donde está `index.html`** (raíz o `/docs`; si se subió en una carpeta, ver nota abajo).
2. Abre la dirección que GitHub te da.

### 3. Conectarlas
La URL del script y la sede educativa ya vienen escritas en `js/config.js`. El **código de acceso** no se guarda en el repositorio (la web es pública): se entrega con un enlace privado.

Envía a cada persona (por WhatsApp o correo, nunca publicado) este enlace, cambiando `CODIGO` por el `TOKEN` de `Code.gs`:

```
https://diego291.github.io/sistema-matriculas/#k=CODIGO
```

Al abrirlo una vez, el código queda guardado en ese navegador y desaparece de la barra de direcciones; después basta con la dirección normal. El estado arriba debe decir **Sincronizado**.

## Uso diario

1. **+ Nuevo estudiante** y llena los pasos de izquierda a derecha. Los números rojos del menú son lo que falta.
2. Para hermanos usa **Duplicar** en la lista. Para el mismo responsable de otro estudiante, escribe su DUI y pulsa **Copiar sus datos**.
3. Filtro **Todos / SIGES / Pacamara** para ver solo lo que pide cada sistema.
4. **Exportar CSV** deja un archivo con las mismas columnas de `plantilla/Plantilla_Matricula_SIGES_Pacamara.xlsx`.

## Seguridad de los datos (son datos de menores)

- El repositorio solo contiene **código**; ningún dato de estudiantes se sube a GitHub.
- Los registros viven en tu hoja de Google y en el navegador de quien los digita.
- La URL del script es pública, pero toda petición exige el **código de acceso**. No lo publiques ni lo escribas en el repositorio.
- Si el código se filtra: cámbialo en `Code.gs` y vuelve a implementar (**Administrar implementaciones → Editar → Nueva versión**).
- En equipos compartidos, borra los datos del sitio al terminar (Configuración del navegador).

## Archivos

| Ruta | Para qué |
|---|---|
| `index.html`, `css/`, `js/app.js` | La aplicación (sin dependencias ni compilación) |
| `js/config.js` | URL del script y valores fijos del centro (sede educativa) |
| `js/schema.js` | Campos, catálogos y equivalencias SIGES ↔ Pacamara |
| `apps-script/Code.gs` | API que lee y escribe la hoja de Google |
| `plantilla/` | Plantilla de Excel equivalente |
| `tools/` | Scripts con los que se generaron la plantilla y `schema.js` (referencia) |

## Notas

- Si el proyecto está en una subcarpeta del repositorio, GitHub Pages lo publica en `https://<usuario>.github.io/<repo>/<carpeta>/`.
- Los catálogos largos de SIGES (Ocupación, Ciclo, Modalidad, municipios) son de texto libre: escribe el nombre exacto.
- Si cambian los campos de SIGES o Pacamara, se edita `tools/build.py`, se genera de nuevo con `tools/gen_schema.py` y se actualiza `js/schema.js`.
