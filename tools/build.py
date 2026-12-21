import sys
sys.path.insert(0, "/home/claude/matricula-web/tools")
from catalogs import CAT, EQUIV
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter as L
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.comments import Comment

S, P, A = "SIGES", "Pacamara", "Ambos"
ID, DATE, TXT = "id", "date", "txt"

# (columna, paso, sistema, obligatorio_en, campo_siges, campo_pacamara, catálogo|formato, nota, ejemplo)
C = []
def add(*a): C.append(a)

# ---------- Estudiante: identificación
g = "Estudiante · Identificación"
add("Est - NIE", g, A, "SIGES (al menos 1 ID)", "NIE", "NIE", ID, "SIGES exige al menos una identificación (NIE, NUI, DUI u otra). Pacamara: opcional.", "1234567")
add("Est - NUI", g, S, "", "NUI", "", ID, "", "")
add("Est - DUI", g, S, "", "DUI", "", ID, "9 dígitos sin guion (ej. 058385048). Pacamara lo guarda con guion: se agrega al cargarlo.", "")
add("Est - Otra identificación", g, S, "", "Otra identificación (tipo y número)", "", TXT, "Ej.: Pasaporte 123456.", "")
# ---------- Estudiante: datos personales
g = "Estudiante · Datos personales"
add("Est - Primer nombre", g, A, "Ambos", "Primer nombre", "Nombre (junto con 2º y 3º)", TXT, "Pacamara tiene un solo campo «Nombre»: se arma uniendo 1º + 2º + 3º nombre.", "MARIA")
add("Est - Segundo nombre", g, A, "", "Segundo nombre", "Nombre (junto con 1º y 3º)", TXT, "", "JOSE")
add("Est - Tercer nombre", g, A, "", "Tercer nombre", "Nombre (junto con 1º y 2º)", TXT, "", "")
add("Est - Primer apellido", g, A, "Ambos", "Primer apellido", "Apellidos (junto con 2º y 3º)", TXT, "Pacamara tiene un solo campo «Apellidos»: se arma uniendo 1º + 2º + 3º apellido.", "EJEMPLO")
add("Est - Segundo apellido", g, A, "", "Segundo apellido", "Apellidos (junto con 1º y 3º)", TXT, "", "PRUEBA")
add("Est - Tercer apellido", g, A, "", "Tercer apellido", "Apellidos (junto con 1º y 2º)", TXT, "", "")
add("Est - Nombre en partida nacimiento", g, S, "", "Nombre en partida nacimiento", "", TXT, "Nombre completo tal como aparece en la partida.", "MARIA JOSE EJEMPLO PRUEBA")
add("Est - Fecha nacimiento", g, A, "Ambos", "Fecha Nacimiento", "Fecha de nacimiento", DATE, "dd/mm/aaaa.", "08/02/2020")
add("Est - Nacionalidad", g, A, "Ambos", "Nacionalidad", "Nacionalidad", "NACIONALIDAD", "Ver hoja Equivalencias.", "Salvadoreña")
add("Est - Presenta partida", g, A, "", "Partida de nacimiento: Presenta", "Posee partida de nacimiento", "SINO", "", "Sí")
add("Est - Partida año", g, S, "", "Partida: Año", "", TXT, "", "2020")
add("Est - Partida número", g, S, "", "Partida: Número", "", TXT, "", "123")
add("Est - Partida folio", g, S, "", "Partida: Folio", "", TXT, "", "45")
add("Est - Partida libro", g, S, "", "Partida: Libro", "", TXT, "", "6")
add("Est - Partida complemento", g, S, "", "Partida: Complemento", "", TXT, "", "")
add("Est - Partida departamento", g, S, "", "Partida: Departamento", "", "DEPARTAMENTO", "", "SAN SALVADOR")
add("Est - Partida municipio", g, S, "", "Partida: Municipio", "", TXT, "Municipio exacto del catálogo de SIGES.", "SAN SALVADOR")
add("Est - Naturalizado", g, S, "", "Naturalizado", "", "SINO", "", "No")
add("Est - Departamento nacimiento", g, S, "", "Departamento nacimiento", "", "DEPARTAMENTO", "", "SAN SALVADOR")
add("Est - Municipio nacimiento", g, A, "", "Municipio nacimiento", "Municipio de nacimiento", TXT, "Municipio exacto del catálogo (el mismo nombre sirve en ambos sistemas).", "SAN SALVADOR")
add("Est - Sexo", g, A, "Pacamara", "Sexo", "Sexo", "SEXO", "Pacamara usa Masculino/Femenino (ver Equivalencias).", "Mujer")
add("Est - Estado familiar", g, A, "Pacamara", "Estado Familiar", "Estado civil", "ESTADO_FAMILIAR", "", "Soltero")
add("Est - Etnia", g, A, "Pacamara", "Etnia", "Etnia", "ETNIA", "", "No Aplica")
add("Est - Tiene discapacidad", g, S, "", "¿Tiene alguna discapacidad?", "", "SINO", "En Pacamara se marcan las condiciones puntuales (columnas siguientes).", "No")
for n, lab in [("Autismo (TEA)", "Transtorno del espectro autista"), ("Sordera", "Sordera"), ("Ceguera", "Ceguera"),
               ("Baja visión", "Baja visión"), ("Discapacidad motora", "Discapacidad motora"),
               ("Discapacidad intelectual", "Discapacidad intelectual"), ("Síndrome de Down", "Síndrome de Down")]:
    add("Est - " + n, g, P, "", "", lab, "SINO", "Pacamara: casilla de salud.", "No")
add("Est - Otra condición de salud", g, P, "", "", "Otro (texto)", TXT, "", "")
add("Est - Embarazo", g, A, "", "Embarazo", "Embarazo", "SINO", "", "No")
add("Est - Fecha probable parto", g, S, "", "Fecha probable parto", "", DATE, "Solo si Embarazo = Sí.", "")
add("Est - Convivencia familiar", g, A, "Pacamara", "Convivencia familiar", "Personas con quienes vive el estudiante", "CONVIVENCIA", "Ver Equivalencias. El texto «NO VICE» es tal cual está en SIGES.", "CON MADRE Y PADRE")
add("Est - Estado persona", g, S, "", "Estado persona", "", "ESTADO_PERSONA", "", "Vive")
add("Est - Correo electrónico", g, A, "SIGES", "Correo electrónico", "Correo electrónico personal", TXT, "SIGES no deja avanzar sin correo. Pacamara: opcional.", "ejemplo@correo.com")
add("Est - Tipo teléfono", g, S, "", "Teléfonos: Tipo de tel.", "", "TIPO_TEL", "", "Movil")
add("Est - Teléfono 1", g, A, "", "Teléfonos: Teléfono", "Teléfono de contacto 1", ID, "", "70001234")
add("Est - Teléfono 2", g, A, "", "Teléfonos (segundo)", "Teléfono de contacto 2", ID, "", "")
# ---------- Estudiante: dirección
g = "Estudiante · Dirección"
add("Est - Zona", g, S, "", "Zona", "", "ZONA", "", "Urbana")
add("Est - Departamento residencia", g, S, "", "Departamento", "", "DEPARTAMENTO", "", "SAN SALVADOR")
add("Est - Municipio residencia", g, A, "", "Municipio", "Municipio de residencia", TXT, "Municipio exacto del catálogo.", "SAN SALVADOR")
add("Est - Distrito", g, S, "", "Distrito", "", TXT, "", "SAN SALVADOR")
add("Est - Cantón", g, S, "", "Cantón", "", TXT, "", "")
add("Est - Caserío", g, S, "", "Caserío", "", TXT, "", "")
add("Est - Tipo calle", g, S, "", "Tipo calle", "", "TIPO_CALLE", "", "Pavimento")
add("Est - Dirección", g, A, "SIGES", "Dirección*", "Dirección de residencia", TXT, "", "COL. EJEMPLO, CALLE 1, CASA 2")
# ---------- Estudiante: otros datos / socioeconómicos
g = "Estudiante · Otros datos"
add("Est - Medio de transporte", g, A, "", "Medio de transporte", "Utiliza Vehículo / transporte público / Camina / Otro", "TRANSPORTE", "Una opción. En Pacamara se traduce a la casilla correspondiente (ver Equivalencias).", "Público")
add("Est - Factor riesgo", g, S, "", "Factor riesgo", "", TXT, "", "")
add("Est - Trabaja", g, A, "SIGES", "¿Trabaja el o la estudiante?*", "¿El Estudiante trabaja?", "SINO", "", "No")
add("Est - Dependencia económica", g, A, "Ambos", "Dependencia económica del o de la estudiante*", "Dependencia economica", "DEPENDENCIA", "Ver Equivalencias.", "Padre y Madre")
add("Est - Ocupación", g, S, "", "Ocupación del o de la estudiante", "", TXT, "Texto exacto del catálogo SIGES (131 opciones). Dejar vacío si no trabaja.", "")
add("Est - Tipo de sangre", g, A, "", "Tipo de sangre", "Tipo de sangre", "SANGRE", "", "O Positivo")
add("Est - Propiedad vivienda", g, S, "", "Propiedad de la vivienda", "", TXT, "Campo de texto libre en SIGES.", "Propia")
add("Est - Toma medicamento permanente", g, P, "", "", "¿Toma algún medicamento prescrito permanentemente?", "SINO", "", "No")
add("Est - Medicamentos", g, P, "", "", "Escriba el nombre de los medicamentos", TXT, "Solo si toma medicamento.", "")
add("Est - Acceso internet", g, S, "", "Acceso Internet", "", "SINO", "", "Sí")
add("Est - Recibe remesas", g, S, "", "Recibe remesas", "", "SINO", "", "No")
add("Est - Tiene hijos", g, S, "", "¿El o la estudiante tiene hijos o hijas?", "", "SINO", "", "No")
add("Est - Personas emigradas", g, S, "", "Número de personas del grupo familiar que han emigrado", "", TXT, "Número entero.", "0")
add("Est - Retornado", g, S, "", "Retornado", "", "SINO", "", "No")
add("Est - Dormitorios", g, S, "", "¿Cuántos dormitorios tiene su casa?", "", TXT, "Número entero.", "2")
add("Est - Hogar: Refrigerador", g, A, "", "En su hogar cuenta con: Refrigerador", "Posee refrigerador", "SINO", "", "Sí")
add("Est - Hogar: Televisor", g, A, "", "En su hogar cuenta con: Televisión", "Posee televisor", "SINO", "", "Sí")
add("Est - Hogar: Celular con internet", g, A, "", "En su hogar cuenta con: Celular con acceso a internet", "Posee celular con acceso a internet", "SINO", "", "Sí")
add("Est - Hogar: Radio o equipo de sonido", g, P, "", "", "Posee radio o equipo de sonido", "SINO", "", "No")
add("Est - Hogar: Computadora", g, P, "", "", "Posee computadora", "SINO", "", "No")
add("Est - Hogar: Tablet", g, P, "", "", "Posee tablet", "SINO", "", "No")
add("Est - Energía eléctrica", g, A, "", "¿Cuenta con servicio de energía eléctrica en su casa?", "Posee energía eléctrica", "SINO", "", "Sí")
add("Est - Ingresos familiares", g, S, "", "Ingresos familiares", "", "INGRESOS", "", "$351.00 a $525.00")
add("Est - Fuente de agua", g, A, "Pacamara", "Fuente principal de abastecimiento de agua", "Fuente de agua", "AGUA", "Ver Equivalencias.", "Servicio de agua por cañería interna a la casa")
add("Est - Material del piso", g, A, "Pacamara", "Material principal del piso", "Piso", "PISO", "Ver Equivalencias.", "Ladrillos de cemento")
add("Est - Tipo de sanitario", g, A, "Pacamara", "Tipo de servicio sanitario", "Tipo de sanitario", "SANITARIO", "SIGES mezcla opciones de infraestructura escolar; aquí solo las de vivienda. Ver Equivalencias.", "Tasa conectada a sistema de alcantarillado")
add("Est - Internet residencial", g, A, "", "¿Tiene conexión a Internet residencial?", "Internet residencial", "SINO", "", "Sí")
add("Est - Compañía de internet", g, P, "", "", "Compania internet", "COMPANIA_INTERNET", "Solo si tiene internet residencial.", "Tigo")
add("Est - Distancia al centro (km)", g, A, "Pacamara", "Distancia al centro educativo (km)", "Distancia de vivienda al centro escolar", TXT, "Número. Pacamara lo exige.", "2")
add("Est - Personas que viven con el estudiante", g, S, "", "Cantidad de personas que viven con el estudiante", "", TXT, "Número entero.", "4")
add("Est - Canal 10", g, S, "", "¿Puede sintonizar en su casa canal 10?", "", "SINO", "", "Sí")
add("Est - Franja educativa", g, S, "", "¿Sintoniza la franja educativa?", "", "SINO", "", "No")
add("Est - Estudiantes misma casa", g, P, "", "", "Estudiantes en la misma casa", TXT, "Pacamara: lista desplegable (no se pudo leer su catálogo; verificar al cargar).", "")
add("Est - Escuela previa", g, P, "", "", "Escuela previa", TXT, "Nombre exacto del centro como aparece en Pacamara.", "")
# ---------- Responsable: identificación
g = "Responsable · Identificación"
add("Resp - NIE", g, S, "", "NIE", "", ID, "", "")
add("Resp - NUI", g, S, "", "NUI", "", ID, "", "")
add("Resp - DUI", g, A, "Ambos", "DUI", "DUI", ID, "Pacamara lo exige; SIGES pide al menos una identificación. 9 dígitos sin guion (ej. 058385048). Si el responsable no tiene DUI (p. ej. extranjero) basta llenar NIE, NUI u «Otra identificación» y no se pedirá el DUI.", "000000000")
add("Resp - Otra identificación", g, S, "", "Otra identificación", "", TXT, "", "")
add("Resp - Es familiar", g, S, "", "¿Es Familiar?", "", "SINO", "", "Sí")
add("Resp - Tipo parentesco", g, A, "Pacamara", "Tipo parentesco", "Relación familiar de responsable con estudiante", "PARENTESCO", "Ver Equivalencias.", "Madre")
# ---------- Responsable: datos personales
g = "Responsable · Datos personales"
add("Resp - Primer nombre", g, A, "Ambos", "Primer nombre", "Nombre (junto con 2º y 3º)", TXT, "", "ANA")
add("Resp - Segundo nombre", g, A, "", "Segundo nombre", "Nombre (junto con 1º y 3º)", TXT, "", "LUCIA")
add("Resp - Tercer nombre", g, A, "", "Tercer nombre", "Nombre (junto con 1º y 2º)", TXT, "", "")
add("Resp - Primer apellido", g, A, "Ambos", "Primer apellido", "Apellidos (junto con 2º y 3º)", TXT, "", "EJEMPLO")
add("Resp - Segundo apellido", g, A, "", "Segundo apellido", "Apellidos (junto con 1º y 3º)", TXT, "", "MUESTRA")
add("Resp - Tercer apellido", g, A, "", "Tercer apellido", "Apellidos (junto con 1º y 2º)", TXT, "", "")
add("Resp - Nombre en partida nacimiento", g, S, "", "Nombre en partida nacimiento", "", TXT, "", "ANA LUCIA EJEMPLO MUESTRA")
add("Resp - Fecha nacimiento", g, A, "Ambos", "Fecha Nacimiento", "Fecha de nacimiento", DATE, "dd/mm/aaaa.", "15/05/1990")
add("Resp - Nacionalidad", g, S, "", "Nacionalidad", "", "NACIONALIDAD", "", "Salvadoreña")
add("Resp - Naturalizado", g, S, "", "Naturalizado", "", "SINO", "", "No")
add("Resp - Departamento nacimiento", g, S, "", "Departamento nacimiento", "", "DEPARTAMENTO", "", "")
add("Resp - Municipio nacimiento", g, S, "", "Municipio nacimiento", "", TXT, "", "")
add("Resp - Sexo", g, A, "Ambos", "Sexo", "Sexo", "SEXO", "", "Mujer")
add("Resp - Estado familiar", g, S, "", "Estado Familiar", "", "ESTADO_FAMILIAR", "", "Soltero")
add("Resp - Etnia", g, S, "", "Etnia", "", "ETNIA", "", "No Aplica")
add("Resp - Tiene discapacidad", g, S, "", "¿Tiene alguna discapacidad?", "", "SINO", "", "No")
add("Resp - Estado persona", g, S, "", "Estado persona", "", "ESTADO_PERSONA", "", "Vive")
add("Resp - Embarazo", g, S, "", "Embarazo", "", "SINO", "", "No")
add("Resp - Fecha probable parto", g, S, "", "Fecha probable parto", "", DATE, "Solo si Embarazo = Sí.", "")
add("Resp - Convivencia familiar", g, S, "", "Convivencia familiar", "", "CONVIVENCIA", "Ver Equivalencias.", "")
# ---------- Responsable: contacto y dirección
g = "Responsable · Contacto y dirección"
add("Resp - Correo electrónico", g, A, "Ambos", "Correo electrónico", "Correo electrónico personal", TXT, "", "")
add("Resp - Tipo teléfono", g, S, "", "Teléfonos: Tipo de tel.", "", "TIPO_TEL", "", "Movil")
add("Resp - Teléfono 1", g, A, "Ambos", "Teléfonos: Teléfono", "Teléfono de contacto 1", ID, "Obligatorio: teléfono de contacto del responsable.", "70005678")
add("Resp - Teléfono 2", g, A, "", "Teléfonos (segundo)", "Teléfono de contacto 2", ID, "", "")
add("Resp - Zona", g, S, "", "Zona", "", "ZONA", "", "Urbana")
add("Resp - Departamento", g, S, "", "Departamento", "", "DEPARTAMENTO", "", "SAN SALVADOR")
add("Resp - Municipio", g, S, "", "Municipio", "", TXT, "", "SAN SALVADOR")
add("Resp - Distrito", g, S, "", "Distrito", "", TXT, "", "SAN SALVADOR")
add("Resp - Cantón", g, S, "", "Cantón", "", TXT, "", "")
add("Resp - Caserío", g, S, "", "Caserío", "", TXT, "", "")
add("Resp - Tipo calle", g, S, "", "Tipo calle", "", "TIPO_CALLE", "", "Pavimento")
add("Resp - Dirección", g, A, "SIGES", "Dirección*", "Direccion de residencia", TXT, "", "COL. EJEMPLO, CALLE 1, CASA 2")
# ---------- Responsable: otros
g = "Responsable · Otros datos"
add("Resp - Profesión u oficio", g, S, "", "Profesión u Oficio", "", TXT, "El catálogo de SIGES cargó vacío; escribir texto.", "")
add("Resp - Escolaridad", g, S, "", "Escolaridad", "", "ESCOLARIDAD", "", "Noveno grado")
add("Resp - Ocupación", g, S, "", "Ocupación", "", TXT, "Texto exacto del catálogo SIGES (132 opciones).", "")
add("Resp - Situación laboral", g, P, "Pacamara", "", "Situación Laboral", "SITUACION_LABORAL", "", "Ama de Casa")
add("Resp - Observaciones", g, P, "", "", "Observaciones", TXT, "", "")
# ---------- Datos de ingreso
g = "Datos de ingreso"
add("Ingreso - Sección actual (referencia)", g, P, "", "", "Sección (valor actual)", TXT, "Solo referencia: sección en la que está hoy (viene de la base de Pacamara).", "PRIMER GRADO A")
add("Ingreso - Sede educativa", g, S, "", "Sede Educativa", "", TXT, "Viene prefijada por el usuario de SIGES.", "")
add("Ingreso - Nivel", g, S, "", "Nivel", "", "NIVEL", "Los demás campos (Ciclo, Modalidad, Grado, Año, Sección) dependen del Nivel en SIGES.", "Educación Básica")
add("Ingreso - Ciclo", g, S, "", "Ciclo", "", TXT, "Texto exacto del catálogo (se carga según Nivel).", "")
add("Ingreso - Modalidad educativa", g, S, "", "Modalidad educativa", "", TXT, "Texto exacto del catálogo.", "")
add("Ingreso - Modalidad atención", g, S, "", "Modalidad Atención", "", TXT, "Texto exacto del catálogo.", "")
add("Ingreso - Opción", g, S, "SIGES", "Opción", "", "OPCION", "Solo bachillerato técnico (lista de SIGES). Por defecto SALUD Y BIENESTAR SOCIAL.", "SALUD Y BIENESTAR SOCIAL")
add("Ingreso - Grado", g, A, "Ambos", "Grado", "Sección (incluye el grado)", TXT, "Pacamara guarda grado + letra juntos (ej. PRIMER GRADO A).", "Primer grado")
add("Ingreso - Año lectivo", g, S, "", "Año lectivo", "", TXT, "", "2027")
add("Ingreso - Sección", g, A, "Ambos", "Sección", "Sección", TXT, "Letra (A, B, C, D).", "A")
add("Ingreso - Fecha de ingreso", g, S, "SIGES", "Fecha de ingreso", "", DATE, "dd/mm/aaaa. Se llena sola con 01/01/2027.", "01/01/2027")
add("Ingreso - Provisional", g, S, "", "Provisional", "", "SINO", "", "No")
add("Ingreso - Observaciones", g, S, "", "Observaciones", "", TXT, "", "")
g = "Interno · Observaciones"
add("Matrícula - Observaciones", g, "Interno", "", "", "", TXT, "Solo para el equipo (documentos pendientes, avisos). No se envía a SIGES ni a Pacamara.", "")
add("Matrícula - Tipo de ingreso", g, "Interno", "", "", "", "TIPO_INGRESO", "Continuidad = ya estudiaba aquí; Nuevo ingreso = primera vez en el centro.", "Continuidad")
add("Matrícula - Origen", g, "Interno", "", "", "", "ORIGEN", "De dónde vino el registro (base de Pacamara, SIGES o digitado como nuevo).", "Pacamara")
add("Matrícula - Estado SIGES", g, "Interno", "", "", "", "ESTADO_SIGES", "Resultado del cruce con SIGES (matrícula abierta del centro).", "")
add("Matrícula - Documentos físicos", g, "Interno", "", "", "", "DOCS_FISICOS", "Se marca al comparar este registro con el expediente físico.", "Pendiente")
add("Matrícula - Fecha verificación", g, "Interno", "", "", "", DATE, "", "")
add("Matrícula - Verificado por", g, "Interno", "", "", "", TXT, "", "")
add("Matrícula - Última edición por", g, "Interno", "", "", "", TXT, "Se llena solo: quién hizo el último cambio desde la web.", "")
add("Matrícula - Doc Partida", g, "Interno", "", "", "", "DOC", "Documento: Partida de nacimiento.", "")
add("Matrícula - Doc DUI responsable", g, "Interno", "", "", "", "DOC", "Documento: DUI del responsable.", "")
add("Matrícula - Doc Foto", g, "Interno", "", "", "", "DOC", "Documento: Foto.", "")
add("Matrícula - Doc Certificado", g, "Interno", "", "", "", "DOC", "Documento: Certificado de promoción.", "")
add("Matrícula - Doc Conducta", g, "Interno", "", "", "", "DOC", "Documento: Constancia de conducta.", "")
add("Matrícula - Doc NIE", g, "Interno", "", "", "", "DOC", "Documento: NIE (copia).", "")
add("Matrícula - Otra escuela", g, "Interno", "", "", "", TXT, "Fecha y quién marcó que el alumno tiene matrícula abierta en otra escuela (se llena con el botón).", "")
add("Matrícula - Huella al cargar", g, "Interno", "", "", "", TXT, "Código interno: sirve para saber si el alumno cambió después de cargarlo en SIGES y Pacamara. No editar.", "")
add("Matrícula - Cargado SIGES", g, "Interno", "", "", "", TXT, "Fecha y quién lo cargó en SIGES (se llena con el botón).", "")
add("Matrícula - Cargado Pacamara", g, "Interno", "", "", "", TXT, "Fecha y quién lo cargó en Pacamara (se llena con el botón).", "")
add("Matrícula - Sin NIE", g, "Interno", "", "", "", TXT, "Alumno de nuevo ingreso que aún no tiene NIE (se marca con la casilla).", "")
add("Matrícula - Cambios", g, "Interno", "", "", "", TXT, "Registro interno de campos editados (antes, hora y quién). Lo llena la web.", "")

# =================== Libro
wb = Workbook()
ARIAL = "Arial"
fills = {S: "DDEBF7", P: "E2EFDA", A: "FFF2CC", "Interno": "EDEDED"}
thin = Side(style="thin", color="BFBFBF")
border = Border(left=thin, right=thin, top=thin, bottom=thin)
MAXROW = 500

# ---- Hoja Matrícula
ws = wb.active
ws.title = "Matrícula"
heads = ["Nº"] + [c[0] for c in C]
for i, h in enumerate(heads, 1):
    cell = ws.cell(1, i, h)
    spec = C[i - 2] if i > 1 else None
    sysn = spec[2] if spec else A
    cell.fill = PatternFill("solid", fgColor="D9D9D9" if not spec else fills[sysn])
    red = bool(spec and spec[3])
    cell.font = Font(name=ARIAL, bold=True, size=10, color="C00000" if red else "000000")
    cell.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
    cell.border = border
    ws.column_dimensions[L(i)].width = 6 if i == 1 else 20
ws.row_dimensions[1].height = 48
ws.freeze_panes = "B3"

# fila ejemplo
gray = PatternFill("solid", fgColor="F2F2F2")
ws.cell(2, 1, "EJEMPLO")
for i, c in enumerate(C, 2):
    ws.cell(2, i, c[8] if c[8] != "" else None)
for i in range(1, len(heads) + 1):
    cell = ws.cell(2, i)
    cell.font = Font(name=ARIAL, italic=True, size=10, color="7F7F7F")
    cell.fill = gray
    cell.border = border
ws.cell(2, 1).comment = Comment("Fila de ejemplo con datos ficticios. Bórrala o déjala: el script la ignora (Nº = EJEMPLO). Escribe tus datos desde la fila 3.", "Claude")

# estilos de datos + formatos
for r in range(3, MAXROW + 1):
    ws.cell(r, 1, r - 2).font = Font(name=ARIAL, size=10, color="7F7F7F")
    for i, c in enumerate(C, 2):
        cell = ws.cell(r, i)
        cell.font = Font(name=ARIAL, size=10)
        fmt = c[6]
        if fmt == ID or fmt == TXT or fmt in CAT:
            cell.number_format = "@"
        elif fmt == DATE:
            cell.number_format = "@"

# validaciones
cat_sheet = wb.create_sheet("Catálogos")
cat_ranges = {}
for j, (k, vals) in enumerate(CAT.items(), 1):
    cat_sheet.cell(1, j, k).font = Font(name=ARIAL, bold=True, size=10)
    cat_sheet.cell(1, j).fill = PatternFill("solid", fgColor="D9D9D9")
    for i, v in enumerate(vals, 2):
        cat_sheet.cell(i, j, v).font = Font(name=ARIAL, size=10)
    cat_sheet.column_dimensions[L(j)].width = max(16, min(48, max(len(v) for v in vals) + 2))
    cat_ranges[k] = f"Catálogos!${L(j)}$2:${L(j)}${len(vals)+1}"
cat_sheet.freeze_panes = "A2"

dv_by_cat = {}
for i, c in enumerate(C, 2):
    k = c[6]
    if k in CAT:
        dv = dv_by_cat.get(k)
        if dv is None:
            dv = DataValidation(type="list", formula1="=" + cat_ranges[k], allow_blank=True, showErrorMessage=True,
                                errorTitle="Valor no válido", error="Elige un valor de la lista (hoja Catálogos).")
            ws.add_data_validation(dv)
            dv_by_cat[k] = dv
        dv.add(f"{L(i)}3:{L(i)}{MAXROW}")

# ---- Hoja Leyenda
lg = wb.create_sheet("Leyenda", 0)
lg["A1"] = "Plantilla de matrícula · SIGES + Pacamara"
lg["A1"].font = Font(name=ARIAL, bold=True, size=14)
notes = [
    "Una fila por estudiante en la hoja «Matrícula», desde la fila 3 (la fila 2 es un ejemplo ficticio).",
    "Cada columna dice a qué sistema pertenece: Ambos (SIGES y Pacamara), SIGES o Pacamara. Encabezado en rojo = campo obligatorio.",
    "Los campos con lista desplegable usan el texto exacto de SIGES; donde Pacamara usa otro texto, la hoja «Equivalencias» lo traduce.",
    "Nombres y apellidos van separados (1º, 2º, 3º) porque SIGES los pide así; Pacamara los recibe unidos.",
    "NIE, DUI y teléfonos están en formato texto para no perder ceros. Fechas: dd/mm/aaaa.",
    "Los campos Ciclo, Modalidad, Ocupación, Profesión y los municipios llevan texto libre: escribe el nombre exacto del catálogo del sistema.",
    "No incluí en SIGES: carga de foto y de partida (archivos), ni Embarazo/Convivencia familiar del responsable (opcionales).",
]
for i, t in enumerate(notes, 3):
    lg.cell(i, 1, "• " + t).font = Font(name=ARIAL, size=10)
r0 = 3 + len(notes) + 1
lg.cell(r0, 1, "Colores de encabezado").font = Font(name=ARIAL, bold=True, size=10)
for j, (n, key) in enumerate([("SIGES", S), ("Pacamara", P), ("Ambos sistemas", A), ("Interno (solo equipo)", "Interno")], 1):
    cell = lg.cell(r0 + j, 1, n)
    cell.fill = PatternFill("solid", fgColor=fills[key])
    cell.font = Font(name=ARIAL, size=10)
tr = r0 + 6
hd = ["Nº", "Columna (Matrícula)", "Paso / sección", "Sistema", "Obligatorio en", "Campo en SIGES", "Campo en Pacamara", "Valores / formato", "Nota"]
for i, h in enumerate(hd, 1):
    cell = lg.cell(tr, i, h)
    cell.font = Font(name=ARIAL, bold=True, size=10)
    cell.fill = PatternFill("solid", fgColor="D9D9D9")
    cell.border = border
    cell.alignment = Alignment(wrap_text=True, vertical="center")
fmtname = {ID: "Texto (sin formato)", TXT: "Texto libre", DATE: "dd/mm/aaaa"}
for n, c in enumerate(C, 1):
    vals = [n, c[0], c[1], c[2], c[3] or "—", c[4] or "—", c[5] or "—",
            fmtname.get(c[6], "Lista: " + c[6]), c[7]]
    for i, v in enumerate(vals, 1):
        cell = lg.cell(tr + n, i, v)
        cell.font = Font(name=ARIAL, size=10)
        cell.alignment = Alignment(wrap_text=True, vertical="top")
        cell.border = border
        if i == 4:
            cell.fill = PatternFill("solid", fgColor=fills[c[2]])
for i, w in enumerate([6, 34, 30, 11, 20, 42, 42, 22, 60], 1):
    lg.column_dimensions[L(i)].width = w
lg.column_dimensions["A"].width = 12
lg.freeze_panes = f"A{tr+1}"
lg.auto_filter.ref = f"A{tr}:I{tr+len(C)}"

# ---- Hoja Equivalencias
eq = wb.create_sheet("Equivalencias")
for i, h in enumerate(["Catálogo", "Valor en la plantilla (SIGES)", "Valor en Pacamara"], 1):
    c = eq.cell(1, i, h)
    c.font = Font(name=ARIAL, bold=True, size=10)
    c.fill = PatternFill("solid", fgColor="D9D9D9")
    c.border = border
for r, row in enumerate(EQUIV, 2):
    for i, v in enumerate(row, 1):
        c = eq.cell(r, i, v)
        c.font = Font(name=ARIAL, size=10)
        c.border = border
        c.alignment = Alignment(wrap_text=True, vertical="top")
for i, w in enumerate([20, 60, 44], 1):
    eq.column_dimensions[L(i)].width = w
eq.freeze_panes = "A2"
eq.auto_filter.ref = f"A1:C{len(EQUIV)+1}"

wb.move_sheet("Matrícula", offset=-(wb.sheetnames.index("Matrícula") - 0))  # primera hoja
wb.active = 0
out = "/home/claude/matricula-web/plantilla/Plantilla_Matricula_SIGES_Pacamara.xlsx"
wb.save(out)
print("columnas:", len(C), "->", out, wb.sheetnames)
