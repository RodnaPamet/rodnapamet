import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

const REGISTRY = 'europe-west1-docker.pkg.dev/a-project/images';
/** What Google shows before there is a version of ours. */
export const GREETING = 'us-docker.pkg.dev/cloudrun/container/hello@sha256:0';
export const PASSWORD = 'made-up';
/** The one that lets somebody into a site that is closed for a while. */
export const PASSWORD_WHILE_CLOSED = 'made-up-as-well';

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
  closed: boolean;
}

/**
 * One project at Google with one site in it. Our scripts speak with it through a pretended `gcloud`, and
 * visitors reach the site at a real address on this computer.
 */
export class PretendedGoogle {
  /** In the order in which they were made. */
  readonly revisions: Revision[] = [{ name: 'site-1', image: GREETING, closed: false }];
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
  show(version: string, closed = false) {
    this.traffic = { [this.#make(version, closed)]: 100 };
    return this;
  }

  /** What visitors see. */
  get seen() {
    return Object.fromEntries(
      Object.entries(this.traffic).map(([name, percent]) => [this.#versionOf(name), percent]),
    );
  }

  /** Whether visitors see that it is closed. */
  get isClosed() {
    return Object.keys(this.traffic).every((name) => this.#find(name)?.closed);
  }

  #make(version: string, closed: boolean) {
    const name = `site-${String(this.revisions.length + 1)}`;
    this.revisions.push({ name, image: `${REGISTRY}/site:${version}`, closed });
    return name;
  }

  #find(name: string | undefined) {
    return this.revisions.find((revision) => revision.name === name);
  }

  #versionOf(name: string) {
    const image = this.#find(name)?.image ?? '';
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

    if (is('run services describe site')) {
      if (command.includes(' --format=json')) return JSON.stringify(this.#description());
      const { name, image } = this.revisions.at(-1) ?? {};
      return command.includes('latestCreatedRevisionName') ? name : image;
    }
    if (is('run revisions describe')) {
      const revision = this.#find(command.split(' ')[3]);
      return revision && JSON.stringify({ spec: { containers: [this.#container(revision)] } });
    }
    if (is('run services update site')) {
      const version = option('image').split(':')[1] ?? '';
      // Like there, a setting stays as it was until somebody changes it.
      const closes = option('update-secrets') === 'CLOSED_PASSWORD=CLOSED_PASSWORD:latest';
      const opens = option('remove-secrets') === 'CLOSED_PASSWORD';
      this.#make(version, closes || (!opens && this.revisions.at(-1)?.closed === true));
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
    if (is('secrets versions access latest')) {
      return option('secret') === 'CLOSED_PASSWORD' ? PASSWORD_WHILE_CLOSED : PASSWORD;
    }
    if (is('storage buckets describe')) return this.front === undefined ? undefined : '';
    return '';
  }

  #container({ image, closed }: Pick<Revision, 'image' | 'closed'>) {
    const secrets = [
      ...(this.hasPassword ? ['STAGING_PASSWORD'] : []),
      ...(closed ? ['CLOSED_PASSWORD'] : []),
    ];
    return {
      image,
      env: [
        { name: 'SITE_URL', value: this.address },
        ...secrets.map((name) => ({ name, valueFrom: {} })),
      ],
    };
  }

  #description() {
    return {
      metadata: {
        annotations: this.front === undefined ? {} : { 'rodnapamet.bg/front': this.front },
      },
      spec: {
        template: {
          spec: {
            containers: this.revisions.slice(-1).map((revision) => this.#container(revision)),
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
    const met = this.#visits % 10 === 0 ? few : most;
    const version = this.#versionOf(met);
    const isClosed = this.#find(met)?.closed === true;
    const password = isClosed ? PASSWORD_WHILE_CLOSED : PASSWORD;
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
      (this.hasPassword || isClosed) &&
      fault !== 'open' &&
      request.headers.authorization !== `Basic ${btoa(`anyone:${password}`)}`
    ) {
      send(isClosed ? 503 : 401);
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
