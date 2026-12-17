import 'dotenv/config';
import { randomUUID } from 'node:crypto';

const port = Number(process.env.PORT ?? 3000);
const apiRoot = process.env.API_ROOT ?? `http://127.0.0.1:${port}`;
const lokiRoot = process.env.LOKI_HOST ?? 'http://127.0.0.1:3100';
const requestId = `bad-json-${randomUUID()}`;

const response = await fetch(`${apiRoot}/api/movies`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-request-id': requestId },
  body: '{"title":',
});
const payload = await response.json();
if (response.status !== 400 || payload.error?.code !== 'INVALID_JSON' || payload.error.requestId !== requestId) {
  throw new Error(`Expected a controlled 400 response; received ${response.status} ${payload.error?.code ?? 'no error code'}`);
}
console.log(`HTTP ${response.status}: malformed JSON is returned as INVALID_JSON (${requestId}).`);

const query = encodeURIComponent(`{service="netflixdb-api"} |= "${requestId}"`);
let messages = [];
for (let attempt = 0; attempt < 12; attempt += 1) {
  const result = await fetch(`${lokiRoot}/loki/api/v1/query_range?query=${query}&limit=10`);
  if (!result.ok) throw new Error(`Loki returned HTTP ${result.status}.`);
  const data = await result.json();
  messages = (data.data?.result ?? []).flatMap((stream) => stream.values.map((entry) => entry[1]));
  if (messages.some((message) => message.includes('"errorCode":"INVALID_JSON"'))) break;
  await new Promise((resolve) => setTimeout(resolve, 500));
}
if (!messages.some((message) => message.includes('"errorCode":"INVALID_JSON"'))
  || !messages.some((message) => message.includes('"statusCode":400'))) {
  throw new Error(`Loki did not return the error and request completion logs for ${requestId}.`);
}
console.log(`Loki: found the INVALID_JSON error and HTTP completion records for ${requestId}.`);
