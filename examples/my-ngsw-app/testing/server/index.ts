import express, { Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';

const app = express();
const PORT = 8080;
const DIST = path.resolve(__dirname, '../../dist/browser');

// Minimal valid 1×1 red PNG (67 bytes)
const DUMMY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108020000009001' +
  '2e00000000c4944415478016360f8cfc000000000200019e221bc000000000' +
  '49454e44ae426082',
  'hex'
);

// Serve dummy PNG images for dynamic-content tests — generated in memory, no files needed
app.get('/dynamic-content/:filename', (req: Request, res: Response) => {
  if (!req.params['filename'].endsWith('.png')) {
    res.status(404).send('Not found');
    return;
  }
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'no-store');
  res.send(DUMMY_PNG);
});

// Intercept ngxPrefetch*.js requests and replace runtime placeholders from query params
app.get(/\/ngxPrefetch.*\.js$/, (req: Request, res: Response) => {
  const filename = path.basename(req.path);
  const filePath = path.join(DIST, filename);

  if (!fs.existsSync(filePath)) {
    res.status(404).send(`Not found: ${filename}`);
    return;
  }

  let content = fs.readFileSync(filePath, 'utf-8');

  const { lang, dynamicPath, dynamicFiles, staticsPath } = req.query as Record<string, string>;

  if (lang) {
    content = content.replace(/\{LANG\}/g, lang);
  }
  if (dynamicPath !== undefined) {
    content = content.replace(/\{DYNAMIC_CONTENT_PATH\}/g, dynamicPath);
  }
  if (dynamicFiles) {
    content = content.replace(/\{DYNAMIC_CONTENT_FILES\}/g, dynamicFiles);
  }
  if (staticsPath) {
    content = content.replace(/\{STATICS_FULL_PATH\}/g, staticsPath);
  }

  res.setHeader('Content-Type', 'application/javascript');
  res.setHeader('Cache-Control', 'no-store');
  res.send(content);
});

app.use(express.static(DIST, {
  etag: false,
  lastModified: false,
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'no-store');
  }
}));

app.listen(PORT, () => {
  console.log(`Test server running at http://localhost:${PORT}`);
});
