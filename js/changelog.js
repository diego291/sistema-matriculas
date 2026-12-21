/* Versión y novedades del sistema. La versión (APP_VERSION) la actualiza tools/stamp.py en cada publicación. */
window.APP_VERSION = '202612212022';
window.APP_CHANGELOG = [
  { fecha: '21/12/2026', titulo: 'Corrección automática de sección en bachillerato', items: [
    'Si un alumno de bachillerato (o el bloque guardado) trae sección Matutino/Vespertino, se cambia solo a «Jornada» con la misma letra.'] },
  { fecha: '21/12/2026', titulo: 'Secciones de bachillerato solo Jornada', items: [
    'En Educación Media la lista de secciones solo ofrece las «Jornada» (como en SIGES), para que no se creen tarjetas duplicadas por elegir «Matutino».'] },
  { fecha: '21/12/2026', titulo: 'Opción en el bloque de matrícula', items: [
    'El bloque de matrícula ahora muestra «Opción» cuando eliges Bachillerato Técnico Vocacional (por defecto Salud y Bienestar Social) y la aplica a los alumnos del bloque.',
    'Si un alumno cambia a otra modalidad que no es técnica, la Opción se quita sola; al cambiarlo a técnico, se pone sola y se ve al instante en la ficha.'] },
  { fecha: '21/12/2026', titulo: 'Selector General | Técnico también en Noveno', items: [
    'Los alumnos que aún figuran en Noveno Grado también tienen el selector General | Técnico; al elegir, pasan a Primer Año de ese bachillerato.'] },
  { fecha: '21/12/2026', titulo: 'Buscador sin tildes', items: [
    'El buscador ignora tildes y mayúsculas: «sofia» encuentra «Sofía».'] },
  { fecha: '21/12/2026', titulo: 'Pase a bachillerato General o Técnico', items: [
    'En la lista de Primer Año de bachillerato, cada fila trae un selector General | Técnico. Un clic fija la modalidad, la opción (Técnico: Salud y Bienestar Social), Primer Año, sección A - Jornada, año 2027 y fecha de ingreso.',
    'La fila muestra una etiqueta con el bachillerato elegido.'] },
  { fecha: '21/12/2026', titulo: 'Fecha de ingreso obligatoria', items: [
    'La fecha de ingreso es obligatoria y se llena sola con 01/01/2027 en todos los alumnos que no la tengan.'] },
  { fecha: '21/12/2026', titulo: 'Campo «Opción» para bachillerato técnico', items: [
    'Nuevo campo «Opción» en Datos de ingreso (solo bachillerato técnico), como lista desplegable con las 59 opciones de SIGES. Por defecto SALUD Y BIENESTAR SOCIAL, y sale en el CSV para el script.'] },
  { fecha: '21/12/2026', titulo: 'Bachillerato General y Técnico separados', items: [
    'En el cuadro de secciones, los años de bachillerato aparecen separados: «General» (azul) y «Técnico» (naranja). Al tocar un recuadro se filtra la lista solo con esa modalidad y aparece un chip «Bachillerato General/Técnico» que se puede quitar.'] },
  { fecha: '21/12/2026', titulo: 'Colores de carga: cargados, nuevos y con cambios', items: [
    'Fila verde: matrícula cargada (SIGES y Pacamara; con otra escuela basta Pacamara). Fila azul: nuevo ingreso que todavía no se carga. Fila lila: otra escuela. Fila naranja: ya estaba cargado pero cambió después.',
    'Para los naranja aparece «✔ Ya lo actualicé»: lo pulsas cuando pasaste los cambios a SIGES/Pacamara y la fila vuelve a verde.',
    'Arriba del cuadro de secciones se ven los totales «🆕 nuevos por cargar» y «✎ con cambios» (tócalos para ver la lista). También están en el filtro Estado.'] },
  { fecha: '21/12/2026', titulo: 'Fila morada para «Otra escuela»', items: [
    'Los alumnos marcados con matrícula en otra escuela se ven con toda la fila en color morado y una barra morada a la izquierda, para identificarlos rápido en la lista.'] },
  { fecha: '21/12/2026', titulo: 'Otra escuela: en SIGES no, en Pacamara sí', items: [
    'Un alumno marcado «🏫 Otra escuela» ya no lleva marca de «cargado en SIGES» (si la tenía, se quita) y no se puede volver a poner. En Pacamara sí se marca normal.',
    'Para esos alumnos basta con estar cargados en Pacamara para contarlos como listos. El script de SIGES también los salta.'] },
  { fecha: '21/12/2026', titulo: 'Cuadro de secciones: alumnos en otra escuela', items: [
    'Cada sección muestra cuántos pendientes lo son porque tienen matrícula abierta en otra escuela (🏫), con una barra verde / lila / rayada.',
    'Si lo único que falta en una sección es de otra escuela, el recuadro queda lila con borde discontinuo. Arriba se ve el total.'] },
  { fecha: '18/12/2026', titulo: 'Responsable sin DUI', items: [
    'Si el responsable tiene NIE, NUI u «Otra identificación» (por ejemplo extranjeros), ya no se pide el DUI ni cuenta como dato faltante.'] },
  { fecha: '18/12/2026', titulo: 'Arreglo: «No se pudo guardar en el navegador»', items: [
    'Los alumnos ahora se guardan en un almacén del navegador sin el límite de 5 MB que se estaba llenando. Al abrir la página se pasan solos; no se pierde nada.'] },
  { fecha: '18/12/2026', titulo: 'Sincronización más rápida', items: [
    'Los cambios de las demás personas llegan en unos 10 segundos (antes hasta 60) y al volver a la pestaña se sincroniza al instante.',
    'Tus cambios se envían a la hoja en menos de 1 segundo (antes 1,5 s) y la página ya no recorre toda la hoja al abrirse.'] },
  { fecha: '18/12/2026', titulo: 'DUI y responsable en la lista', items: [
    'Debajo del NIE de cada alumno se ve ahora el responsable y su DUI (o «Sin DUI» si falta).'] },
  { fecha: '17/12/2026', titulo: 'Marca «Matrícula abierta en otra escuela»', items: [
    'Cada alumno tiene el botón «🏫 Otra escuela» en la lista y en la ficha. Al marcarlo aparece una etiqueta morada en su fila y queda guardado quién y cuándo lo marcó; al tocarlo de nuevo se quita.',
    'En el filtro «Estado» hay una opción nueva para ver solo a los alumnos con matrícula abierta en otra escuela.'] },
  { fecha: '17/12/2026', titulo: 'Modo «Solo completados»', items: [
    'Ahora la lista, «Revisar y exportar» y la descarga del CSV muestran únicamente a los alumnos con todos los datos obligatorios llenos. Los incompletos quedan ocultos para que te enfoques en matricular a los que sí tienes.',
    'El botón «✔ Solo completados» junto a los filtros indica cuántos hay ocultos y, si lo tocas, vuelves a ver a todos. Se recuerda en tu navegador.'] },
  { fecha: '17/12/2026', titulo: 'Departamento y municipio del responsable: SAN SALVADOR a los que ya estaban completos', items: [
    'Al abrir la página se rellena, una sola vez, SAN SALVADOR / SAN SALVADOR en los alumnos a los que solo les faltaba ese dato. Los demás no se tocan.'] },
  { fecha: '17/12/2026', titulo: 'Departamento y municipio de nacimiento del responsable', items: [
    'SIGES los pide como obligatorios en el responsable: ahora la app los marca con asterisco y cuentan en «Faltan N datos», en el panel de cada alumno y en «Revisar y exportar». Los alumnos que ya estaban completos y no los tienen pasan a pendientes; los que ya marcaste como cargados siguen contando como cargados.'] },
  { fecha: '17/12/2026', titulo: 'Marcar como cargados en ambos sistemas', items: [
    'Botón «✔ Marcar cargados» en la lista: marca en SIGES y Pacamara, con tu nombre y la fecha, a los alumnos con datos completos del último CSV que descargaste. Los incompletos no se tocan. También se puede elegir por sección.',
    'Nuevo panel «Cargados en SIGES y Pacamara por sección»: cada sección cambia de color. Verde cuando todos sus alumnos completos ya están cargados, amarillo si faltan, gris si no hay ninguno. Al tocar una sección filtra la lista.'] },
  { fecha: '17/12/2026', titulo: 'Panel de datos faltantes bajo cada alumno', items: [
    'Al tocar a un alumno en la lista se despliega, justo debajo, un panel solo con los campos obligatorios que le faltan, ordenados por Datos de ingreso, Estudiante y Responsable. Lo que escribes se guarda solo y el «Faltan N datos» baja en vivo.',
    'Atajos: «Usar el del estudiante / responsable» en teléfono y correo (el correo institucional no se copia), «Copiar del responsable / estudiante» en domicilio y «Usar el bloque» en los datos de ingreso.',
    '«Guardar y siguiente alumno» (o Ctrl+Enter) pasa al siguiente. Para abrir la ficha completa usa el botón «Abrir ficha».'] },
  { fecha: '17/12/2026', titulo: 'Lista en filas de dos líneas', items: [
    'La lista ya no se sale de la pantalla: cada alumno ocupa dos líneas (nombre, NIE, grado, sección y responsable) y a la derecha van los estados de SIGES, Pacamara, datos y expediente.',
    'Los botones visibles son «Abrir ficha» y «Verificar». Cargar, Duplicar y Borrar están en el menú de los tres puntos (⋯).'] },
  { fecha: '17/12/2026', titulo: 'Expedientes: «Sin revisar» y contador de revisados', items: [
    'En la columna Físico, el alumno cuyo expediente aún no se revisa muestra «Sin revisar» en gris (no quiere decir que falten documentos) junto al botón Verificar.',
    'Arriba de la lista aparece «expedientes revisados N de M» según el filtro: por ejemplo, de un grado y sección.'] },
  { fecha: '17/12/2026', titulo: 'Pacamara solo cuenta si ya está matriculado', items: [
    'El indicador verde de Pacamara ahora sale solo cuando marcas «Cargado en Pacamara». Antes salía verde con solo tener una sección en Pacamara (la de 2026), y los indicadores contaban a todos como matriculados.'] },
  { fecha: '16/12/2026', titulo: 'Indicadores: verificar a los matriculados, cargar a los demás', items: [
    '«Ya en SIGES: verificar documentos» cuenta solo a los alumnos que ya aparecen en SIGES y todavía no tienen la revisión de documentos físicos; al pulsarlo filtra la lista.',
    '«Por cargar en SIGES o Pacamara» es el grupo que falta matricular. En «Estado» hay un filtro nuevo con los matriculados por verificar, y en «Más indicadores» queda también el total sin verificar.'] },
  { fecha: '16/12/2026', titulo: 'Revisión antes de exportar', items: [
    '«Revisar y exportar» muestra, antes de descargar, quién tiene errores o pendientes: campos obligatorios y formatos, correos con mayúsculas o mal escritos (clase.edu.sv, gmial.com…), correos de relleno (asd@gmail.com), correo que no coincide con el NIE, teléfonos raros, NIE o nombres repetidos, edad que no calza con el grado y documentos pendientes.',
    'Cada problema se corrige ahí mismo: botón «Corregir» donde hay arreglo seguro, o el campo para escribirlo. «Corregir automáticamente» arregla todos los correos de una vez.',
    'Se puede descargar todo o solo los que no tienen errores. Los ya matriculados en SIGES no se revisan (el script los omite), salvo que lo marques.'] },
  { fecha: '16/12/2026', titulo: 'Correos siempre en minúsculas', items: [
    'Al escribir un correo se pasa a minúsculas (SIGES lo rechaza con mayúsculas) y los datos para el script también salen en minúsculas.'] },
  { fecha: '16/12/2026', titulo: 'Campos de SIGES al día', items: [
    'Responsable: se agregan Convivencia familiar, Embarazo y Fecha probable parto, que SIGES muestra en ese paso.',
    'Alumnos sin NIE/NUI/DUI: ahora se piden Zona, Departamento y Municipio de residencia, porque SIGES no los trae solo y rechaza el paso sin ellos. Con NIE no se piden (SIGES los trae del registro).'] },
  { fecha: '16/12/2026', titulo: 'Autollenado sugiere el botón de Confirmación', items: [
    'En la pantalla de Confirmación de SIGES, el script resalta en verde «Confirmar y matricular nuevo estudiante en la misma sección» cuando el siguiente alumno es del mismo grado y sección; si no, «Confirmar y matricular nuevo estudiante»; y «Confirmar y salir» para el último. Solo lo resalta: nunca lo pulsa.'] },
  { fecha: '16/12/2026', titulo: 'Sin NIE se ve claro', items: [
    'Con «Aún no tiene NIE» marcada, el campo NIE queda en gris con «No aplica: aún no tiene NIE» y sin el asterisco de obligatorio.'] },
  { fecha: '16/12/2026', titulo: 'Nuevo estudiante pregunta por el grado y sección', items: [
    'Con la lista filtrada a un grado o sección, «+ Nuevo estudiante» (y «Guardar y nuevo») pregunta si se matricula ahí. Con «Sí», se llenan solos nivel, ciclo, modalidades, grado, año y sección; con «No», queda vacío. Sin filtro no pregunta.'] },
  { fecha: '16/12/2026', titulo: 'Una sola ficha para alumnos nuevos', items: [
    'Se quita el botón «Nuevo ingreso»: «+ Nuevo estudiante» crea al alumno como nuevo ingreso y usa la misma ficha con todos los obligatorios, así ya no aparece «Completo» con la ficha vacía.',
    'Con «Aún no tiene NIE» marcada ya no se pide el NIE.',
    'Si un alumno tiene grado pero le falta nivel, ciclo o modalidades (viene de Pacamara), se completan solos para que se vean en las listas desplegables.',
    'Se corrige un «null» que salía suelto en las secciones.'] },
  { fecha: '16/12/2026', titulo: 'Alumnos nuevos ya no desaparecen del filtro', items: [
    'Si la lista está filtrada a un grado, sección o ciclo, el alumno nuevo nace con esos valores (y el nivel, modalidades y año de ese grado), así que sigue apareciendo en la lista que estás viendo.',
    'Grado y sección pasan a ser obligatorios.'] },
  { fecha: '16/12/2026', titulo: 'Se ve a quién le llenas cada sección', items: [
    'En la cabecera de cada sección del llenado rápido aparece el nombre completo y el NIE del alumno, o el nombre y DUI del responsable, según la sección.'] },
  { fecha: '16/12/2026', titulo: 'Secciones completas muestran lo obligatorio', items: [
    'Si una sección no tiene faltantes ni campos editados, ahora muestra sus campos obligatorios ya llenos (y grado y sección) en vez de quedar vacía; el resto sigue en «Ver los demás campos».'] },
  { fecha: '16/12/2026', titulo: 'Campos editados se quedan marcados', items: [
    'Cada campo que editas queda en verde con «✔ editado», lo que había antes, la hora y quién lo cambió, y se queda a la vista aunque cierres y abras la ficha.',
    'Arriba de la ficha hay un cuadro «Lo que editaste en esta ficha» con antes y después, «Deshacer» por cada cambio y «Limpiar marcas». Se guarda en la hoja en la columna nueva «Matrícula - Cambios».'] },
  { fecha: '16/12/2026', titulo: 'Llenado rápido: acordeón inteligente', items: [
    'La ficha del alumno ahora es una sola página con secciones desplegables (Estudiante, Responsable, Contacto y dirección, Datos del hogar, Grado y sección). Se abren solas las que tienen faltantes y muestran solo los campos que faltan; el resto está en «Ver los demás campos».',
    'Barra fija abajo: «Siguiente pendiente» salta al próximo obligatorio y «Completar» (Ctrl + Enter) guarda y vuelve a la lista.'] },
  { fecha: '16/12/2026', titulo: 'Llenado rápido: «Ver solo lo que falta»', items: [
    'Con «Ver solo lo que falta» activo ya no se quedan visibles el segundo nombre y apellido ni otros campos opcionales: solo aparece lo que realmente falta.'] },
  { fecha: '16/12/2026', titulo: 'Arreglo: ya no se pisan los datos al actualizar', items: [
    'El correo automático ya no reescribe ni sube registros al abrir o actualizar la página. Solo se pone en pantalla al abrir la ficha y se guarda cuando se edita; cuenta como lleno para «Completado» y va en los datos del script.'] },
  { fecha: '16/12/2026', titulo: 'Ctrl + Enter para completar', items: [
    'En la ficha del alumno, Ctrl + Enter guarda: si los obligatorios están llenos, sale «Matrícula completada» y vuelve a la lista; si falta algo, avisa cuántos faltan y se pone en el primero.'] },
  { fecha: '16/12/2026', titulo: 'Correo del responsable obligatorio', items: [
    'El correo del responsable ahora es obligatorio (ficha rápida, nuevo ingreso y cuenta para «Completado»). El teléfono 1 del responsable ya lo era.'] },
  { fecha: '16/12/2026', titulo: 'Correo automático', items: [
    'El correo del estudiante se completa solo con NIE@clases.edu.sv. Se llena al escribir el NIE y también en los alumnos que ya tienen NIE y no tienen correo. Si ya tiene otro correo, no se toca. Si corriges el NIE, el correo automático se corrige con él.'] },
  { fecha: '16/12/2026', titulo: 'Correo y teléfono obligatorios', items: [
    'En nuevo ingreso la ficha rápida ahora pide el correo del estudiante (SIGES lo exige) y el teléfono del responsable.',
    'El teléfono 1 del responsable pasa a ser obligatorio para todos, y cuenta para marcar «Completado».'] },
  { fecha: '16/12/2026', titulo: 'Casilla «Aún no tiene NIE»', items: [
    'En la ficha del estudiante (llenado rápido y paso Identificación) hay una casilla «Nuevo ingreso: aún no tiene NIE». Al marcarla ya no se exige identificación y el alumno puede quedar completado. Se guarda en una columna nueva «Matrícula - Sin NIE».'] },
  { fecha: '16/12/2026', titulo: 'Lista dividida: pendientes y completados', items: [
    'La lista se separa en dos grupos desplegables: «Pendientes de completar» (abierto) y «Completados» (cerrado), con su contador. Completado = todos los obligatorios llenos. Cada grupo sigue en orden alfabético y respeta los filtros.'] },
  { fecha: '16/12/2026', titulo: 'Al completar, vuelve a la lista', items: [
    'Al marcar «Expediente completo y coincide» (o cargado en SIGES y Pacamara en nuevo ingreso) sale un mensaje de matrícula completada y se regresa al inicio de la lista, con los filtros de ciclo, grado y sección a la vista.'] },
  { fecha: '16/12/2026', titulo: 'Barra de búsqueda fija', items: [
    'La búsqueda y los filtros se quedan fijos arriba al bajar por la lista.'] },
  { fecha: '16/12/2026', titulo: 'Script de autollenado y marca de completados', items: [
    'Botón «⚙ Datos para el script»: copia los datos del filtro (solo completados, si quieres) para SIGES o Pacamara. También hay «Copiar para el script» dentro de «Cargar».',
    'Nuevo script autollenado.js: rellena el formulario campo por campo, salta el que falle y te deja un reporte. Nunca guarda: tú revisas y guardas. NIE y DUI los escribes tú, salvo que marques la casilla.',
    'Los alumnos con todos los obligatorios llenos aparecen como «✔ Completado» y se pueden filtrar.',
    'Los documentos marcados como «Falta» se anotan solos en Observaciones («Docs faltantes: …»).'] },
  { fecha: '16/12/2026', titulo: 'Checklist de documentos', items: [
    'Botón «☑ Checklist de documentos» en la lista: una fila por alumno con casillas para Partida, DUI del responsable, Foto, Certificado, Conducta y NIE. Un toque cambia: vacío → ✔ recibido → ✗ falta → N/A.',
    '«Todos ✔» por alumno, contador por columna y resumen (Completo / Faltan / Sin revisar). Respeta los filtros de ciclo, grado y sección.',
    '«Imprimir checklist» saca la hoja por sección con el estado de cada documento.'] },
  { fecha: '16/12/2026', titulo: 'Verificación más simple según el tipo de ingreso', items: [
    'Antiguo ingreso: un cuadro corto con el estado (verificado o pendiente), los botones «Expediente completo y coincide» / «Verificado, faltan documentos» y «Quitar verificación». «Expediente completo» marca como recibidos los documentos aún sin revisar.',
    'Nuevo ingreso: seguimiento de documentos y botones «Marcar cargado en SIGES» y «Marcar cargado en Pacamara».',
    'Tipo de ingreso, origen, estado SIGES, fecha y quién verificó quedan en «Más detalles».'] },
  { fecha: '16/12/2026', titulo: 'Llenado rápido: solo lo obligatorio', items: [
    'Al abrir un alumno ahora ves UNA sola página con solo los campos obligatorios de SIGES y Pacamara (estudiante, responsable, grado y sección), con los que faltan marcados.',
    'Contador «Faltan N obligatorios» que baja mientras escribes, y casilla «Ver solo lo que falta» para esconder lo ya lleno.',
    'Botones para copiar dirección y reutilizar responsable en la misma página. La ficha completa por pasos sigue disponible con «Ficha completa por pasos».'] },
  { fecha: '16/12/2026', titulo: 'Copiar direcciones sin volver a escribirlas', items: [
    'En «Estudiante · Dirección»: «Copiar dirección del responsable» y «Copiar de otro alumno» (hermano o vecino; salen primero los del mismo responsable o apellido).',
    'En «Responsable · Contacto y dirección»: «Copiar dirección del estudiante» y «Copiar de otro alumno».',
    'Al copiar de otro alumno puedes pasar la dirección también al responsable con una casilla.'] },
  { fecha: '16/12/2026', titulo: 'Lista junto a la ficha, filtros nuevos y más velocidad', items: [
    'Al abrir un alumno, a la izquierda queda la lista del filtro: cambias de alumno con un clic o con «Anterior / Siguiente».',
    'Filtros nuevos: botones Ciclo, Grado, Sección y Estado con casillas; los elegidos aparecen como etiquetas y se quitan con un clic.',
    'Indicadores compactos arriba (por verificar, documentos faltantes, falta en SIGES o Pacamara, nuevos ingresos); tocar uno filtra la lista.',
    'Más rápido: la lista dibuja 100 alumnos a la vez («Mostrar 100 más») y la búsqueda espera a que termines de escribir.'] },
  { fecha: '16/12/2026', titulo: 'Sincronización rápida, documentos, avisos y ayuda de carga', items: [
    'Sincronización más rápida y automática: solo baja lo que cambió y se actualiza sola cada minuto (requiere pegar el nuevo Code.gs).',
    'Si otra persona tiene abierto al mismo alumno, aparece un aviso y una marca ✎ en la lista.',
    'Documentos con casillas (Recibido / Falta / No aplica), columna «Documentos», filtros y botón «Documentos faltantes» para imprimir por grado y sección.',
    'Botón «Cargar»: muestra los datos en el orden de SIGES o Pacamara con botón «Copiar» y la marca «Ya lo cargué».',
    'Respaldo diario de la hoja en tu Drive (carpeta «Respaldos matrícula»), una vez instalado desde Code.gs.'] },
  { fecha: '16/12/2026', titulo: 'Aviso de nueva versión y Novedades', items: [
    'Cuando hay una versión nueva del sistema aparece un aviso arriba con el botón «Recargar ahora».',
    'Nuevo botón «Novedades» con lo que se ha ido agregando.',
    'Se elige quién digita desde una lista; se puede agregar más personas y queda para todo el equipo.',
    'La sincronización ya no sube la pantalla ni borra lo que estás escribiendo.'] },
  { fecha: '16/12/2026', titulo: 'Base de Pacamara, bloque de matrícula y nuevo ingreso rápido', items: [
    'Buscas a un alumno por apellido o NIE y lo matriculas con todos sus datos ya cargados.',
    'Bloque de matrícula: eliges grado y sección una vez y todos los que matricules entran ahí.',
    '«+ Nuevo ingreso» solo pide lo básico; el resto se carga directo en SIGES y Pacamara.',
    'La verificación contra el expediente físico quedó al final de la ficha.'] },
  { fecha: '16/12/2026', titulo: 'Orden alfabético, filtros y marcas de matrícula', items: [
    'Lista ordenada por apellido y nombre.',
    'Filtros múltiples de ciclo, grado y sección, con buscador y conteo.',
    'Marcas SIGES y Pacamara en cada alumno, y filtros por estar en uno, ambos o ninguno.'] },
  { fecha: '16/12/2026', titulo: 'Verificación contra expediente físico y actividad', items: [
    'Botón «Verificar» por alumno, hoja de verificación para imprimir y avance por grado.',
    'Botón «Actividad» con los últimos cambios del equipo.'] },
];
