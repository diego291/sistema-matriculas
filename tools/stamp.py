"""Sella una publicación: pone la versión en js/changelog.js, version.json e index.html (?v=). Ejecutar antes de cada commit."""
import re, json, datetime, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
v = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d%H%M')
cl = root / 'js/changelog.js'; s = cl.read_text(encoding='utf-8')
s = re.sub(r"window\.APP_VERSION = '[^']*';", f"window.APP_VERSION = '{v}';", s); cl.write_text(s, encoding='utf-8')
titulo = re.search(r"titulo: '([^']*)'", s).group(1)
(root / 'version.json').write_text(json.dumps({'v': v, 'nota': titulo}, ensure_ascii=False), encoding='utf-8')
ix = root / 'index.html'; h = ix.read_text(encoding='utf-8')
h = re.sub(r'(src="js/[a-z]+\.js)(\?v=\d+)?"', lambda m: f'{m.group(1)}?v={v}"', h); h = re.sub(r'(href="css/styles\.css)(\?v=\d+)?"', lambda m: f'{m.group(1)}?v={v}"', h)
ix.write_text(h, encoding='utf-8'); print('versión', v, '-', titulo)
