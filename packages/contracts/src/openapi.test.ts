import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { API } from './api.ts';
import { showFile } from './archive.ts';
import { defineContract, nextPage } from './contract.ts';
import { describeApi } from './openapi.ts';

it('is written down as the contracts are now: run "pnpm openapi" when this fails', () => {
  const written = readFileSync(new URL('../openapi.json', import.meta.url), 'utf8');
  expect(JSON.parse(written)).toEqual(JSON.parse(JSON.stringify(describeApi(API))));
});

const addVillage = defineContract({
  method: 'POST',
  path: '/api/v1/regions/{slug}/villages',
  summary: 'Add a village',
  params: z.object({ slug: z.string() }),
  query: z.object({ draft: z.boolean().default(false), by: z.string() }),
  body: z.object({ name: z.string().max(80) }),
  response: z.object({ id: z.number() }),
  status: 201,
});

describe('describeApi', () => {
  it('names the kind of JSON that other programs know', () => {
    const { paths } = describeApi([
      defineContract({
        method: 'GET',
        path: '/api/v1/calendar',
        summary: 'Gives the calendar',
        type: 'application/calendar+json',
        response: z.object({ days: z.number() }),
      }),
    ]);
    const known = { 'application/calendar+json': expect.anything() as unknown };
    expect(paths).toMatchObject({
      '/api/v1/calendar': { get: { responses: { 200: { content: known } } } },
    });
  });

  it('says what to send and what comes back', () => {
    const { paths } = describeApi([addVillage]) as { paths: object };
    const json = (schema: object) => ({ 'application/json': { schema } });
    expect(paths).toEqual({
      '/api/v1/regions/{slug}/villages': {
        post: {
          summary: 'Add a village',
          parameters: [
            { name: 'slug', in: 'path', required: true, schema: { type: 'string' } },
            {
              name: 'draft',
              in: 'query',
              required: false,
              schema: { type: 'boolean', default: false },
            },
            { name: 'by', in: 'query', required: true, schema: { type: 'string' } },
          ],
          requestBody: {
            required: true,
            content: json({
              type: 'object',
              properties: { name: { type: 'string', maxLength: 80 } },
              required: ['name'],
            }),
          },
          responses: {
            201: {
              description: 'Done',
              content: json({
                type: 'object',
                properties: { id: { type: 'number' } },
                required: ['id'],
              }),
            },
            default: {
              description: 'Refused',
              content: json({ $ref: '#/components/schemas/Error' }),
            },
          },
        },
      },
    });
  });

  it('says that a form of another site leads on', () => {
    const comeBack = defineContract({
      method: 'POST',
      path: '/api/v1/returns',
      summary: 'Come back',
      body: z.object({ code: z.string() }),
      response: nextPage,
      isFromElsewhere: true,
      status: 303,
    });
    const { paths } = describeApi([comeBack]);
    expect(paths).toMatchObject({
      '/api/v1/returns': {
        post: {
          requestBody: { content: { 'application/x-www-form-urlencoded': {} } },
          responses: { 303: { headers: { location: { required: true } } } },
        },
      },
    });
  });

  it('says that whoever asks for a file is led to it', () => {
    const { paths } = describeApi([showFile]);
    expect(Object.values(paths as object)).toMatchObject([
      { get: { responses: { 307: { headers: { location: { required: true } } } } } },
    ]);
  });

  it('refuses two contracts for one address', () => {
    expect(() => describeApi([addVillage, addVillage])).toThrow('Two contracts describe POST');
  });

  it('puts addresses in order, whatever the order of the contracts', () => {
    const { paths } = describeApi([...API, addVillage].toReversed()) as { paths: object };
    expect(Object.keys(paths)).toEqual(Object.keys(paths).toSorted());
  });
});
