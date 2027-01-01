import { z } from 'zod';
import type { Contract } from './contract.ts';
import { errorBody } from './error.ts';

type Schema = Readonly<Record<string, unknown>>;

const JSON_TYPE = 'application/json';
const FORM_TYPE = 'application/x-www-form-urlencoded';

/** The description of the API in the format OpenAPI 3.1, for tools and for other programmers. */
export function describeApi(contracts: readonly Contract[]): Schema {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const contract of contracts) {
    const { method, path } = contract;
    const operations = (paths[path] ??= {});
    const name = method.toLowerCase();
    if (operations[name]) throw new Error(`Two contracts describe ${method} ${path}.`);
    operations[name] = operation(contract);
  }
  return {
    openapi: '3.1.0',
    info: { title: 'RodnaPamet', version: '1' },
    paths: Object.fromEntries(Object.entries(paths).toSorted(([a], [b]) => (a < b ? -1 : 1))),
    components: { schemas: { Error: schemaOf(errorBody, 'output') } },
  };
}

const DESCRIPTIONS: Readonly<Record<NonNullable<Contract['status']>, string>> = {
  ...{ 200: 'Done', 201: 'Done', 202: 'Done' },
  303: 'Leads on to a page of the site',
  307: 'Leads to a file in the storage',
};

function operation(contract: Contract): Schema {
  const { summary, params, query, body, response, isFromElsewhere, status = 200 } = contract;
  const { type = JSON_TYPE } = contract;
  const parameters = [...parametersOf(params, 'path'), ...parametersOf(query, 'query')];
  return {
    summary,
    ...(parameters.length > 0 && { parameters }),
    ...(body && {
      requestBody: {
        required: true,
        content: {
          [isFromElsewhere ? FORM_TYPE : JSON_TYPE]: { schema: schemaOf(body, 'input') },
        },
      },
    }),
    responses: {
      [status]: {
        description: DESCRIPTIONS[status],
        ...(status >= 300 && {
          headers: { location: { required: true, schema: { type: 'string' } } },
        }),
        content: { [type]: { schema: schemaOf(response, 'output') } },
      },
      default: {
        description: 'Refused',
        content: { [JSON_TYPE]: { schema: { $ref: '#/components/schemas/Error' } } },
      },
    },
  };
}

function parametersOf(shape: z.ZodObject | undefined, place: 'path' | 'query'): Schema[] {
  if (!shape) return [];
  const { properties = {}, required = [] } = schemaOf(shape, 'input') as {
    properties?: Record<string, Schema>;
    required?: string[];
  };
  return Object.entries(properties).map(([name, schema]) => ({
    name,
    in: place,
    required: place === 'path' || required.includes(name),
    schema,
  }));
}

function schemaOf(schema: z.ZodType, io: 'input' | 'output'): Schema {
  const described = z.toJSONSchema(schema, {
    io,
    target: 'draft-2020-12',
    // Later versions may add fields, so nobody should rely on there being no others.
    override: ({ jsonSchema }) => {
      delete jsonSchema.additionalProperties;
    },
  });
  // The whole document says it once.
  delete described.$schema;
  return described;
}
