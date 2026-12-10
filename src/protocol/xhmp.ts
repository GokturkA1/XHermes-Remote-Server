import { z } from 'zod';

export const XHMP_PROTOCOL_VERSION = '1.0';
export const XHMP_SERVER_VERSION = '1.2.0';

export const XhmpErrorCode = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
  UNAUTHORIZED: -32001,
  NOT_AUTHENTICATED: -32002,
  DEVICE_NOT_FOUND: -32010,
  DEVICE_OFFLINE: -32011,
  RPC_TIMEOUT: -32012,
  UNSUPPORTED_CAPABILITY: -32020,
} as const;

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

export type JsonRpcId = z.infer<typeof JsonRpcIdSchema>;
export type JsonRpcRequest = z.infer<typeof JsonRpcRequestSchema>;
export type JsonRpcResponse = z.infer<typeof JsonRpcResponseSchema>;
export type SessionHelloParams = z.infer<typeof SessionHelloParamsSchema>;

export interface DeviceSummary {
  deviceId: string;
  deviceName: string;
  appVersion: string;
  platform: string;
  protocolVersion: string;
  capabilities: string[];
  connectedAt: string;
  lastSeenAt: string;
}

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
