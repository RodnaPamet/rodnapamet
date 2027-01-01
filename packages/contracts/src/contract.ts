import { z } from 'zod';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type Path = `/api/v${number}/${string}`;

/** What a request must look like and what it gets back. Shared by the server, the site and the app. */
export interface Contract {
  readonly method: Method;
  /** Changing parts stand in braces: "/api/v1/people/{id}". Each needs a schema in "params". */
  readonly path: Path;
  /** One line for the documentation. */
  readonly summary: string;
  readonly params?: z.ZodObject;
  readonly query?: z.ZodObject;
  readonly body?: z.ZodType;
  readonly response: z.ZodType;
  /** What kind of JSON the answer is, if other programs know a name for it. */
  readonly type?: `application/${string}`;
  /**
   * A page of another site sends it, as a form, by leading the browser of its visitor here. It is
   * answered like the question of a stranger, whoever has signed in, and leads on to the next page.
   */
  readonly isFromElsewhere?: true;
  /** Status of the answer when all went well. 200 if left out. */
  readonly status?: 200 | 201 | 202 | 303 | 307;
}

type NamesIn<P extends string> = P extends `${string}{${infer Name}}${infer Rest}`
  ? Name | NamesIn<Rest>
  : never;

type FitsPath<P extends Path> = [NamesIn<P>] extends [never]
  ? { readonly params?: never }
  : { readonly params: z.ZodObject<Record<NamesIn<P>, z.ZodType>> };

type FitsMethod<M extends Method> = M extends 'GET' ? { readonly body?: never } : unknown;

/** The answer to a form of another site: the page of ours that comes next, never one of somebody else. */
export const nextPage = z.object({ address: z.string().regex(/^\/(?![/\\])/u) });

/** The answer to who asks for a file: where the storage has it, and until when that address works. */
export const wayToFile = z.object({ address: z.url(), until: z.iso.datetime() });

type FitsSender<C extends Contract> = C extends { readonly isFromElsewhere: true }
  ? { readonly status: 303; readonly response: typeof nextPage }
  : C extends { readonly status: 307 }
    ? { readonly response: typeof wayToFile }
    : { readonly status?: 200 | 201 | 202 };

/**
 * Describes one address. It does not compile when "params" does not fit the path, a GET has a body, or an
 * answer that leads on leads nowhere.
 */
export const defineContract = <const C extends Contract>(
  contract: C & FitsPath<C['path']> & FitsMethod<C['method']> & FitsSender<C>,
): C => contract;

export const PARTS = ['params', 'query', 'body'] as const;
type Part = (typeof PARTS)[number];
type SchemaOf<C extends Contract, P extends Part> = NonNullable<C[P]>;
type PartsOf<C extends Contract> = {
  [P in Part]: C extends Record<P, z.ZodType> ? P : never;
}[Part];

/** What the handler works with, after everything has been checked. */
export type Input<C extends Contract> = {
  readonly [P in PartsOf<C>]: z.output<SchemaOf<C, P>>;
};

/** What a client passes on. */
export type Question<C extends Contract> = {
  readonly [P in PartsOf<C>]: z.input<SchemaOf<C, P>>;
};

/** What the handler returns, before it is checked and trimmed. */
export type Answer<C extends Contract> = z.input<C['response']>;

/** What the client gets. */
export type Result<C extends Contract> = z.output<C['response']>;
