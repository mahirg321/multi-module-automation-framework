import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { createHmac, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { inboxPage, ssoPage } from './pages';

/**
 * A small fake product, kept in memory, so the whole framework can run without a real environment.
 * Its data is invented.
 */

const SECRET = 'demo-only';
export const DEMO_USER = { email: 'qa.user@example.test', password: 'demo-password' };

const b64 = (value: object | Buffer) => (Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value))).toString('base64url');
const sign = (text: string) => b64(createHmac('sha256', SECRET).update(text).digest());

class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}
const notFound = (what: string) => new HttpError(404, 'NOT_FOUND', `${what} not found`);
const invalid = (message: string) => new HttpError(400, 'VALIDATION_ERROR', message);

interface Contact { id: string; name: string; email: string; phone: string | null; createdAt: string; updatedAt: string }
interface ChatApp { id: string; name: string; email: string; description: string; restricted: boolean; status: string; createdAt: string }
interface StoredDocument { id: string; name: string; size: number; uploadedAt: string }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CATALOG: Record<string, Record<string, string | number>[]> = {
  funds: [
    { id: 1, code: 'F-100', name: 'Roads', type: 'capital' },
    { id: 2, code: 'F-200', name: 'Parks', type: 'capital' },
    { id: 3, code: 'F-300', name: 'Libraries', type: 'operating' },
  ],
  awards: [
    { id: 1, code: 'A-1', name: 'Bridge repair', status: 'open' },
    { id: 2, code: 'A-2', name: 'School meals', status: 'closed' },
  ],
  'cost-centers': [
    { id: 1, code: 'C-10', name: 'Planning', region: 'north' },
    { id: 2, code: 'C-20', name: 'Transport', region: 'south' },
    { id: 3, code: 'C-30', name: 'Finance', region: 'north' },
  ],
};
const MESSAGES = [
  { id: 1, subject: 'Street light is broken', from: 'asha@example.test', status: 'open', body: 'The light on Hill Road is off.' },
  { id: 2, subject: 'Park opening hours', from: 'ben@example.test', status: 'open', body: 'When does the park open on Sunday?' },
  { id: 3, subject: 'Thank you', from: 'chitra@example.test', status: 'closed', body: 'The road was fixed quickly.' },
];

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

async function readJson(req: IncomingMessage): Promise<any> {
  try {
    return JSON.parse((await readBody(req)).toString('utf8') || '{}');
  } catch {
    throw invalid('Body is not valid JSON');
  }
}

function send(res: ServerResponse, status: number, body?: unknown, type = 'application/json', headers = {}) {
  res.writeHead(status, { 'content-type': type, ...headers });
  res.end(body === undefined ? undefined : type === 'application/json' ? JSON.stringify(body) : (body as string));
}

function paged<T>(items: T[], query: URLSearchParams) {
  const page = Number(query.get('page') ?? 1);
  const pageSize = Number(query.get('pageSize') ?? 20);
  if (!Number.isInteger(page) || page < 1) throw invalid('page must be 1 or more');
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw invalid('pageSize must be from 1 to 100');
  return {
    data: items.slice((page - 1) * pageSize, page * pageSize),
    pagination: { page, pageSize, total: items.length, totalPages: Math.ceil(items.length / pageSize) },
  };
}

export interface DemoServer {
  url: string;
  logins: number;
  /** Makes every token issued so far invalid, like a session that ended on the server. */
  revokeTokens(): void;
  close(): Promise<void>;
}

export async function startDemoServer({ port = 0, tokenSeconds = 3600 } = {}): Promise<DemoServer> {
  const contacts = new Map<string, Contact>();
  const apps = new Map<string, ChatApp>();
  const documents = new Map<string, StoredDocument>();
  const audit: { id: string; action: string; entityId: string; at: string }[] = [];
  let generation = 0;
  let logins = 0;

  const record = (action: string, entityId: string) =>
    audit.unshift({ id: randomUUID(), action, entityId, at: new Date().toISOString() });

  const issueToken = () => {
    logins++;
    const exp = Math.floor(Date.now() / 1000) + tokenSeconds;
    const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: DEMO_USER.email, exp, generation, jti: randomUUID() })}`;
    return `${head}.${sign(head)}`;
  };
  const isValid = (token?: string) => {
    if (!token) return false;
    const [head, payload, signature] = token.split('.');
    if (!payload || signature !== sign(`${head}.${payload}`)) return false;
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return claims.generation === generation && claims.exp * 1000 > Date.now();
  };
  const cookie = (req: IncomingMessage, name: string) =>
    req.headers.cookie?.split('; ').find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  const requireToken = (req: IncomingMessage) => {
    if (!isValid(req.headers.authorization?.replace(/^Bearer /, ''))) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Token is missing, invalid or expired');
    }
  };
  const checkLogin = (email: unknown, password: unknown) => {
    if (email !== DEMO_USER.email || password !== DEMO_USER.password) {
      throw new HttpError(401, 'BAD_CREDENTIALS', 'Email or password is wrong');
    }
  };

  async function portal(req: IncomingMessage, res: ServerResponse, parts: string[], query: URLSearchParams) {
    const [resource, id] = parts;
    const method = req.method;

    if (resource === 'messages' && method === 'GET') {
      const status = query.get('status');
      return send(res, 200, paged(MESSAGES.filter((m) => !status || m.status === status), query));
    }
    if (resource === 'audit-logs' && method === 'GET') {
      const entityId = query.get('entityId');
      return send(res, 200, paged(audit.filter((a) => !entityId || a.entityId === entityId), query));
    }
    if (resource !== 'contacts') throw notFound('Route');

    const check = (body: any, partial = false) => {
      if ((!partial || body.name !== undefined) && !String(body.name ?? '').trim()) throw invalid('name is required');
      if ((!partial || body.email !== undefined) && !EMAIL.test(body.email ?? '')) throw invalid('email is not valid');
    };
    if (!id && method === 'GET') {
      const search = query.get('search')?.toLowerCase();
      const all = [...contacts.values()].reverse();
      return send(res, 200, paged(all.filter((c) => !search || `${c.name} ${c.email}`.toLowerCase().includes(search)), query));
    }
    if (!id && method === 'POST') {
      const body = await readJson(req);
      check(body);
      if ([...contacts.values()].some((c) => c.email === body.email)) throw new HttpError(409, 'CONFLICT', 'email already exists');
      const now = new Date().toISOString();
      const contact = { id: randomUUID(), name: body.name, email: body.email, phone: body.phone ?? null, createdAt: now, updatedAt: now };
      contacts.set(contact.id, contact);
      record('contact.created', contact.id);
      return send(res, 201, contact);
    }
    if (id === 'merge' && method === 'POST') {
      const { primaryId, duplicateId } = await readJson(req);
      const primary = contacts.get(primaryId);
      const duplicate = contacts.get(duplicateId);
      if (!primary || !duplicate) throw notFound('Contact');
      if (primary === duplicate) throw invalid('A contact cannot be merged with itself');
      primary.phone ??= duplicate.phone;
      primary.updatedAt = new Date().toISOString();
      contacts.delete(duplicateId);
      record('contact.merged', primaryId);
      return send(res, 200, primary);
    }
    if (id === 'export' && method === 'GET') {
      const format = query.get('format') ?? 'csv';
      const rows = [...contacts.values()];
      if (format === 'json') return send(res, 200, rows);
      if (format !== 'csv') throw invalid('format must be csv or json');
      const quote = (v: string | null) => `"${(v ?? '').replace(/"/g, '""')}"`;
      const csv = ['id,name,email,phone', ...rows.map((c) => [c.id, c.name, c.email, c.phone].map(quote).join(','))].join('\n');
      return send(res, 200, csv, 'text/csv', { 'content-disposition': 'attachment; filename="contacts.csv"' });
    }

    const contact = contacts.get(id);
    if (!contact) throw notFound('Contact');
    if (method === 'GET') return send(res, 200, contact);
    if (method === 'PUT') {
      const body = await readJson(req);
      check(body, true);
      for (const key of ['name', 'email', 'phone'] as const) if (body[key] !== undefined) contact[key] = body[key];
      contact.updatedAt = new Date().toISOString();
      record('contact.updated', id);
      return send(res, 200, contact);
    }
    if (method === 'DELETE') {
      contacts.delete(id);
      record('contact.deleted', id);
      return send(res, 204);
    }
    throw notFound('Route');
  }

  async function chatbot(req: IncomingMessage, res: ServerResponse, parts: string[], query: URLSearchParams) {
    const [resource, id, action] = parts;
    if (resource !== 'apps') throw notFound('Route');
    if (!id && req.method === 'GET') return send(res, 200, paged([...apps.values()].reverse(), query));
    if (!id && req.method === 'POST') {
      const body = await readJson(req);
      if (!String(body.name ?? '').trim()) throw invalid('name is required');
      if (!EMAIL.test(body.email ?? '')) throw invalid('email is not valid');
      const app = {
        id: randomUUID(), name: body.name, email: body.email, description: body.description ?? '',
        restricted: false, status: 'ready', createdAt: new Date().toISOString(),
      };
      apps.set(app.id, app);
      return send(res, 201, app);
    }
    const app = apps.get(id);
    if (!app) throw notFound('App');
    if (action === 'status' && req.method === 'GET') return send(res, 200, { id, status: app.status });
    if (action === 'restricted-context' && req.method === 'GET') return send(res, 200, { id, restricted: app.restricted });
    if (action === 'restricted-context' && req.method === 'POST') {
      app.restricted = !app.restricted;
      return send(res, 200, { id, restricted: app.restricted });
    }
    if (action) throw notFound('Route');
    if (req.method === 'GET') return send(res, 200, app);
    if (req.method === 'PATCH') {
      const body = await readJson(req);
      if (body.name !== undefined && !String(body.name).trim()) throw invalid('name cannot be empty');
      for (const key of ['name', 'description'] as const) if (body[key] !== undefined) app[key] = body[key];
      return send(res, 200, app);
    }
    if (req.method === 'DELETE') {
      apps.delete(id);
      return send(res, 204);
    }
    throw notFound('Route');
  }

  async function docs(req: IncomingMessage, res: ServerResponse, [resource, id]: string[]) {
    if (resource !== 'documents') throw notFound('Route');
    if (id && req.method === 'GET') {
      const document = documents.get(id);
      if (!document) throw notFound('Document');
      return send(res, 200, document);
    }
    if (id || req.method !== 'POST') throw notFound('Route');

    const body = await readBody(req);
    const form = await new Response(new Uint8Array(body), { headers: { 'content-type': req.headers['content-type'] ?? '' } })
      .formData()
      .catch(() => { throw invalid('Body must be multipart/form-data'); });
    const file = form.get('file');
    if (!file || typeof file === 'string') throw invalid('file is required');
    const content = Buffer.from(await file.arrayBuffer());
    // look at the content, not the name: a renamed text file is still not a PDF
    if (content.subarray(0, 5).toString() !== '%PDF-') throw new HttpError(415, 'UNSUPPORTED_TYPE', 'Only PDF files are accepted');
    const document = { id: randomUUID(), name: file.name, size: content.length, uploadedAt: new Date().toISOString() };
    documents.set(document.id, document);
    return send(res, 201, document);
  }

  function catalog(req: IncomingMessage, res: ServerResponse, [resource, id, field]: string[], query: URLSearchParams) {
    const rows = CATALOG[resource];
    if (!rows || req.method !== 'GET') throw notFound('Route');
    if (!id) return send(res, 200, paged(rows, query));
    if (id === 'unique-values') {
      if (!(field in rows[0])) throw invalid(`Unknown field ${field}`);
      return send(res, 200, { field, values: [...new Set(rows.map((r) => r[field]))] });
    }
    const row = rows.find((r) => String(r.id) === id);
    if (!row) throw notFound('Record');
    return send(res, 200, row);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url!, 'http://localhost');
      const [area, kind, ...parts] = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);

      if (area === 'health') return send(res, 200, { status: 'ok' });

      // web pages
      if (area === 'sso') {
        if (req.method === 'GET') return send(res, 200, ssoPage(), 'text/html');
        const body = await readJson(req);
        checkLogin(body.email, body.password);
        return send(res, 200, { ok: true }, 'application/json', { 'set-cookie': `accessToken=${issueToken()}; Path=/; SameSite=Lax` });
      }
      if (area === 'portal' && kind === 'inbox') {
        if (!isValid(cookie(req, 'accessToken'))) return send(res, 302, '', 'text/html', { location: '/sso/login' });
        return send(res, 200, inboxPage(), 'text/html');
      }

      // APIs: /<area>/api/...
      if (kind !== 'api') throw notFound('Route');
      if (parts[0] === 'health') return send(res, 200, { status: 'ok' });
      if (parts.join('/') === 'auth/login' && req.method === 'POST') {
        const body = await readJson(req);
        checkLogin(body.email, body.password);
        return send(res, 200, { accessToken: issueToken() });
      }
      // the inbox page calls the API with its cookie
      if (!(area === 'portal' && isValid(cookie(req, 'accessToken')))) requireToken(req);
      if (area === 'portal') return await portal(req, res, parts, url.searchParams);
      if (area === 'chatbot') return await chatbot(req, res, parts, url.searchParams);
      if (area === 'documents') return await docs(req, res, parts);
      if (area === 'catalog') return catalog(req, res, parts, url.searchParams);
      throw notFound('Route');
    } catch (error) {
      const known = error instanceof HttpError ? error : new HttpError(500, 'INTERNAL', (error as Error).message);
      send(res, known.status, { error: { code: known.code, message: known.message } });
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    get logins() { return logins; },
    revokeTokens: () => { generation++; },
    close: () => new Promise((resolve) => { server.close(() => resolve()); server.closeAllConnections(); }),
  };
}
