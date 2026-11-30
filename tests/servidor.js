// Servidor mínimo para las pruebas: solo entrega index.html (nada más de la carpeta, que tiene reportes con datos de clientes).
const http = require('http'), fs = require('fs'), path = require('path');
http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  if (u !== '/' && u !== '/index.html') { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  fs.createReadStream(path.join(__dirname, '..', 'index.html')).pipe(res);
}).listen(5179, '127.0.0.1');
