import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

const REGISTRY = 'europe-west1-docker.pkg.dev/a-project/images';
/** What Google shows before there is a version of ours. */
export const GREETING = 'us-docker.pkg.dev/cloudrun/container/hello@sha256:0';
export const PASSWORD = 'made-up';

/** What can be wrong with a version, and what the site then answers. */
export type Fault =
  | 'not ready'
  | 'deaf'
  | 'another version'
  | 'open'
  | 'no Bulgarian'
  | 'no English'
  | 'scripts unnamed'
  | 'scripts lost'
  | 'pictures whole';

interface Revision {
  name: string;
  image: string;
}

/**
 * One project at Google with one site in it. Our scripts speak with it through a pretended `gcloud`, and
 * visitors reach the site at a real address on this computer.
 */
export class PretendedGoogle {
  /** In the order in which they were made. */
  readonly revisions: Revision[] = [{ name: 'site-1', image: GREETING }];
  /** How many of a hundred visitors see which one. */
  traffic: Record<string, number> = { 'site-1': 100 };
  before: string | undefined;
  /** Everything that visitors or the worker could notice, in order. */
  readonly changes: string[] = [];
  worker: string | undefined;
  /** The programs that it can start when somebody asks. */
  readonly jobs = new Set(['set-up']);
  hasPassword = true;
  /** The address in numbers of the front door of the real site. */
  front: string | undefined;
  address = '';
  readonly faults = new Map<string, Fault>();
  /** Commands that Google refuses. */
  refused: string | undefined;
  #visits = 0;
  readonly #server: Server = createServer((request, response) => {
    void this.#answer(request, response);
  });

  async open() {
    await new Promise<void>((done) => this.#server.listen(0, '127.0.0.1', done));
    this.address = this.local;
  }

  close() {
    this.#server.closeAllConnections();
    this.#server.close();
  }

  get local() {
    return `http://127.0.0.1:${String((this.#server.address() as AddressInfo).port)}`;
  }

  /** The program that our scripts find in place of Google's own. */
  get program() {
    return `exec curl --silent --fail --noproxy 127.0.0.1 --data-binary "$*" ${this.local}/google`;
  }

  /** Shows a version as if it had been brought here long ago. */
  show(version: string) {
    this.traffic = { [this.#make(version)]: 100 };
    return this;
  }

  /** What visitors see. */
  get seen() {
    return Object.fromEntries(
      Object.entries(this.traffic).map(([name, percent]) => [this.#versionOf(name), percent]),
    );
  }

  #make(version: string) {
    const name = `site-${String(this.revisions.length + 1)}`;
    this.revisions.push({ name, image: `${REGISTRY}/site:${version}` });
    return name;
  }

  #versionOf(name: string) {
    const image = this.revisions.find((revision) => revision.name === name)?.image ?? '';
    return image === GREETING ? 'greeting' : image.slice(image.lastIndexOf(':') + 1);
  }

  async #answer(request: IncomingMessage, response: ServerResponse) {
    const parts: Buffer[] = [];
    for await (const part of request) parts.push(part as Buffer);
    if (request.url === '/google') {
      const told = this.#told(Buffer.concat(parts).toString());
      response.writeHead(told === undefined ? 400 : 200).end(told);
    } else {
      this.#show(request, response);
    }
  }

  /** What a command to Google prints. `undefined` stands for a refusal. */
  #told(command: string): string | undefined {
    const option = (name: string) => new RegExp(`--${name}=(\\S+)`, 'u').exec(command)?.[1] ?? '';
    const is = (start: string) => command.startsWith(start);
    if (this.refused !== undefined && is(this.refused)) return undefined;

    if (is('run services describe site --format=json')) return JSON.stringify(this.#description());
    if (is('run services describe site')) {
      const { name, image } = this.revisions.at(-1) ?? {};
      return command.includes('latestCreatedRevisionName') ? name : image;
    }
    if (is('run revisions describe')) {
      return this.revisions.find(({ name }) => name === command.split(' ')[3])?.image;
    }
    if (is('run services update site')) {
      const version = option('image').split(':')[1] ?? '';
      this.#make(version);
      this.changes.push(`start ${version}${command.includes(' --no-traffic') ? '' : ' at once'}`);
    }
    if (is('run services update-traffic site')) {
      this.traffic = Object.fromEntries(
        option('to-revisions')
          .split(',')
          .map((part) => part.split('='))
          .map(([name = '', percent]) => [name, Number(percent)]),
      );
      this.before = option('update-tags').split('=')[1] ?? this.before;
      this.changes.push(
        `show ${Object.entries(this.seen)
          .map(([version, percent]) => `${version} to ${String(percent)}`)
          .join(', ')}`,
      );
    }
    if (is('run worker-pools list')) return this.worker === undefined ? '' : 'worker';
    if (is('run worker-pools update worker')) {
      this.worker = option('image').split(':')[1] ?? '';
      this.changes.push(`worker ${this.worker}`);
    }
    if (is('run jobs list')) {
      return [...this.jobs]
        .filter((job) => command.includes(`--filter=metadata.name=${job} `))
        .join();
    }
    if (is('run jobs execute')) this.changes.push(`run ${command.split(' ')[3] ?? ''}`);
    if (is('secrets versions access latest')) return PASSWORD;
    if (is('storage buckets describe')) return this.front === undefined ? undefined : '';
    return '';
  }

  #description() {
    return {
      metadata: {
        annotations: this.front === undefined ? {} : { 'rodnapamet.bg/front': this.front },
      },
      spec: {
        template: {
          spec: {
            containers: [
              {
                env: [
                  { name: 'SITE_URL', value: this.address },
                  ...(this.hasPassword ? [{ name: 'STAGING_PASSWORD', valueFrom: {} }] : []),
                ],
              },
            ],
          },
        },
      },
      status: {
        latestCreatedRevisionName: this.revisions.at(-1)?.name,
        traffic: [
          ...(this.before === undefined ? [] : [{ revisionName: this.before, tag: 'before' }]),
          ...Object.entries(this.traffic).map(([revisionName, percent]) => ({
            revisionName,
            percent,
          })),
        ],
      },
    };
  }

  /** A visit. Every tenth visitor belongs to the tenth who see a new version first. */
  #show(request: IncomingMessage, response: ServerResponse) {
    this.#visits += 1;
    const [few = '', most = few] = Object.entries(this.traffic)
      .sort(([, one], [, other]) => one - other)
      .map(([name]) => name);
    const version = this.#versionOf(this.#visits % 10 === 0 ? few : most);
    const fault = this.faults.get(version);
    const url = request.url ?? '';
    const page = (language: string) =>
      `<!DOCTYPE html><html class="a" lang="${language}"><script src="/_next/static/chunks/a.js"></script>` +
      `<img src="/_next/static/media/logo.webp"></html>`;
    const send = (status: number, body = '', headers: Record<string, string> = {}) => {
      response.writeHead(status, headers).end(body);
    };

    if (version === 'greeting') send(200, 'Hello');
    else if (fault === 'deaf') send(500);
    else if (url === '/api/v1/ready') send(fault === 'not ready' ? 503 : 200);
    else if (url === '/api/v1/health') {
      send(200, JSON.stringify({ version: fault === 'another version' ? 'unknown' : version }));
    } else if (
      this.hasPassword &&
      fault !== 'open' &&
      request.headers.authorization !== `Basic ${btoa(`anyone:${PASSWORD}`)}`
    ) {
      send(401);
    } else if (url === '/') {
      const names = fault === 'scripts unnamed' ? "script-src 'self'" : "script-src 'sha256-a'";
      send(200, page(fault === 'no Bulgarian' ? 'en' : 'bg'), { 'Content-Security-Policy': names });
    } else if (url === '/en') send(200, page(fault === 'no English' ? 'bg' : 'en'));
    else if (url === '/_next/static/chunks/a.js') {
      send(200, '', {
        'content-type': fault === 'scripts lost' ? 'text/html' : 'text/javascript',
      });
    } else if (url.startsWith('/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Flogo.webp&')) {
      send(200, 'a'.repeat(fault === 'pictures whole' ? 1000 : 10));
    } else if (url === '/_next/static/media/logo.webp') send(200, 'a'.repeat(1000));
    else send(404);
  }
}
