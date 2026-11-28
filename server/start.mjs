import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApi } from './api.mjs';

const directory = fileURLToPath(new URL('../dist/', import.meta.url));
const index = fileURLToPath(new URL('../dist/index.html', import.meta.url));
const host = '127.0.0.1';
const port = Number(process.env.PORT || 4173);

if (!existsSync(index)) {
  console.error('Build Pathify first with npm run build.');
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');
app.use(createApi());
app.use(express.static(directory, { index: false }));
app.get('/{*path}', (req, res) => {
  if (!req.accepts('html') || req.path.startsWith('/assets/')) return res.sendStatus(404);
  return res.sendFile(index);
});
app.listen(port, host, () => console.log(`Pathify at http://${host}:${port}`));
