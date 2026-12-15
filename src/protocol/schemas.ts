import { z } from 'zod';
import { XHMP_PROTOCOL_VERSION } from './constants';
import type { JsonRpcId } from './types';

export const JsonRpcIdSchema = z.union([z.string(), z.number()]);

export const JsonRpcRequestSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: JsonRpcIdSchema.optional(),
  method: z.string().min(1),
  params: z.record(z.unknown()).optional(),
});

export const JsonRpcResponseSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: JsonRpcIdSchema.nullable(),
  result: z.unknown().optional(),
  error: z
    .object({
      code: z.number(),
      message: z.string(),
      data: z.unknown().optional(),
    })
    .optional(),
});

export const SessionHelloParamsSchema = z.object({
  protocolVersion: z.string().default(XHMP_PROTOCOL_VERSION),
  role: z.enum(['device', 'client']),
  deviceId: z.string().min(1).optional(),
  deviceName: z.string().min(1).optional(),
  clientName: z.string().min(1).optional(),
  appVersion: z.string().optional(),
  platform: z.string().optional(),
  capabilities: z.array(z.string()).default([]),
  auth: z
    .object({
      token: z.string(),
    })
    .optional(),
});

export type SessionHelloParams = z.infer<typeof SessionHelloParamsSchema>;

export function makeResult(id: JsonRpcId | null, result: unknown): string {
  return JSON.stringify({
    jsonrpc: '2.0',
    id,
    result,
  });
}

export function makeError(
  id: JsonRpcId | null,
  code: number,
  message: string,
  data?: unknown,
): string {
  return JSON.stringify({
    jsonrpc: '2.0',
    id,
    error: data !== undefined ? { code, message, data } : { code, message },
  });
}

export function makeNotification(method: string, params?: Record<string, unknown>): string {
  return JSON.stringify({
    jsonrpc: '2.0',
    method,
    params: params ?? {},
  });
}

export function makeRequest(
  id: JsonRpcId,
  method: string,
  params?: Record<string, unknown>,
): string {
  return JSON.stringify({
    jsonrpc: '2.0',
    id,
    method,
    params: params ?? {},
  });
}
