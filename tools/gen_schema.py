import json, re, sys
sys.path.insert(0, "/home/claude/matricula-web/tools")
src = open("/home/claude/matricula-web/tools/build.py", encoding="utf-8").read().split("# =================== Libro")[0]
ns = {}
exec(src, ns)
C, CAT, EQUIV = ns["C"], ns["CAT"], ns["EQUIV"]

NUM = {"Est - Personas emigradas", "Est - Dormitorios", "Est - Distancia al centro (km)", "Est - Personas que viven con el estudiante"}
LONG = {"Resp - Observaciones", "Ingreso - Observaciones", "Est - Medicamentos", "Matrícula - Observaciones"}
UPPER = re.compile(r"(nombre|apellido)", re.I)
cols = []
for name, group, system, req, siges, pac, fmt, note, ex in C:
    label = re.sub(r"^(Est|Resp|Ingreso|Matrícula) - ", "", name)
    if fmt in CAT: kind, cat = "list", fmt
    elif fmt == "date": kind, cat = "date", None
    elif fmt == "id":
        kind, cat = ("dui" if name.endswith("DUI") else "tel" if "Teléfono" in name else "id"), None
    else:
        kind, cat = "text", None
    if name in NUM: kind = "num"
    if name in LONG: kind = "long"
    if "Correo" in name: kind = "email"
    upper = bool(UPPER.search(name)) and kind == "text" and "Nombre en partida" in name or name.endswith(("nombre", "apellido")) or "Primer " in name or "Segundo " in name or "Tercer " in name
    cols.append(dict(key=name, label=label, group=group, system=system, req=req, siges=siges, pac=pac,
                     kind=kind, catalog=cat, note=note, example=ex, upper=bool(upper and kind=="text")))
groups = []
for c in cols:
    if c["group"] not in groups: groups.append(c["group"])
data = dict(columns=cols, groups=groups, catalogs=CAT, equiv=[list(e) for e in EQUIV])
open("/home/claude/matricula-web/js/schema.js", "w", encoding="utf-8").write(
    "// Generado de la plantilla: columnas, catálogos y equivalencias SIGES/Pacamara.\nwindow.SCHEMA = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n")
print(len(cols), groups)
