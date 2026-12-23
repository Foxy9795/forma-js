from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import os,subprocess,webbrowser,time,urllib.request
from pathlib import Path
def available():
 try:
  with urllib.request.urlopen('http://127.0.0.1:11434/api/version',timeout=2):return True
 except OSError:return False
if not available():
 subprocess.Popen([str(Path(os.environ['LOCALAPPDATA'])/'Programs/Ollama/ollama.exe'),'serve'],creationflags=subprocess.CREATE_NO_WINDOW)
 for i in range(30):
  if available():break
  time.sleep(1)
class Handler(BaseHTTPRequestHandler):
 def do_GET(self):
  from urllib.parse import unquote,urlsplit
  path=unquote(urlsplit(self.path).path)
  if path.startswith('/models/'):
   name=path[8:]
   try:body=assets.read(name)
   except KeyError:return self.send_error(404)
   mime='model/gltf-binary' if name.endswith('.glb') else 'image/png'
  else:
   pages={'/':'Studio.html','/classic':'Forma.html','/design':'World.html'}
   if path not in pages:return self.send_error(404)
   body=Path(__file__).with_name(pages[path]).read_bytes()
   mime='text/html; charset=utf-8'
  self.send_response(200)
  self.send_header('Content-Type',mime)
  self.send_header('Content-Length',str(len(body)))
  self.end_headers()
  self.wfile.write(body)
import zipfile
assets=zipfile.ZipFile(Path(__file__).with_name('Models.zip'))
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
url='http://127.0.0.1:%s/'%server.server_port
print('Forma is running at',url,'Close this window to stop serving Forma.',flush=True)
if __name__=='__main__':
 webbrowser.open(url)
 server.serve_forever()
