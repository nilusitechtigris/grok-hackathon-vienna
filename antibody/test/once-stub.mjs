import { createServer } from 'node:http';
import { appendFileSync } from 'node:fs';

const delay = Number(process.env.STUB_DELAY_MS || 0);
const body = process.env.STUB_BODY ?? '{"decision":"allow","reason":"ok","source":"team"}';
const hits = process.env.STUB_HITS;

const server = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  if (hits) appendFileSync(hits, `${JSON.stringify({ method: req.method, url: req.url, body: text })}\n`);
  if (delay > 0) {
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, delay);
      res.on('close', () => {
        clearTimeout(timer);
        resolve(undefined);
      });
    });
  }
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(200, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) });
  res.end(body);
});

server.listen(0, '127.0.0.1', () => {
  const address = server.address();
  process.stdout.write(`${address.port}\n`);
});
