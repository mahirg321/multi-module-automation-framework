import { test, type APIRequestContext, type APIResponse } from '@playwright/test';
import type { TokenManager } from '../auth/token-manager';
import { redact } from './redact';

type Options = NonNullable<Parameters<APIRequestContext['fetch']>[1]>;
type Body = Omit<Options, 'method'>;

const MAX_LOGGED = 20_000;

/**
 * Sends requests with the module's token. A 401 gets one refresh and one retry.
 * Every call is attached to the test report, with secrets hidden.
 */
export class ApiClient {
  constructor(
    private readonly context: APIRequestContext,
    private readonly tokens?: TokenManager,
  ) {}

  get = (path: string, options?: Body) => this.send('GET', path, options);
  post = (path: string, options?: Body) => this.send('POST', path, options);
  put = (path: string, options?: Body) => this.send('PUT', path, options);
  patch = (path: string, options?: Body) => this.send('PATCH', path, options);
  delete = (path: string, options?: Body) => this.send('DELETE', path, options);

  private async send(method: string, path: string, options: Body = {}): Promise<APIResponse> {
    if (path.startsWith('/')) throw new Error(`Use "${path.slice(1)}", not "${path}": a leading slash drops the path in BASE_URL`);

    const token = await this.tokens?.get();
    let response = await this.fetch(method, path, options, token);
    if (response.status() === 401 && token && this.tokens?.canRefresh) {
      response = await this.fetch(method, path, options, await this.tokens.refresh(token));
    }
    return response;
  }

  private async fetch(method: string, path: string, options: Body, token?: string) {
    const started = performance.now();
    const response = await this.context.fetch(path, {
      ...options,
      method,
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...options.headers },
    });
    await this.log(method, options, response, Math.round(performance.now() - started));
    return response;
  }

  private async log(method: string, options: Body, response: APIResponse, ms: number) {
    const type = response.headers()['content-type'] ?? '';
    let body: unknown = `[${type || 'no content type'}]`;
    if (type.includes('json')) body = await response.json().catch(() => '[not valid JSON]');
    else if (type.startsWith('text/')) body = await response.text();

    const entry = {
      request: {
        method,
        url: response.url(),
        params: redact(options.params),
        body: options.multipart ? '[multipart]' : redact(options.data),
      },
      response: { status: response.status(), ms, body: redact(body) },
    };
    await test.info().attach(`${method} ${new URL(response.url()).pathname} ${response.status()}`, {
      body: JSON.stringify(entry, null, 2).slice(0, MAX_LOGGED),
      contentType: 'text/plain',
    });
  }
}
