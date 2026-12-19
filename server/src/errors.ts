import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';

export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: { path: string; message: string }[],
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function errorHandler(error: FastifyError, request: FastifyRequest, reply: FastifyReply) {
  if (hasZodFastifySchemaValidationErrors(error)) {
    const details = error.validation.map((issue) => ({
      path: issue.instancePath || issue.schemaPath,
      message: issue.message ?? 'Invalid value.',
    }));
    return reply
      .status(400)
      .send({ error: { code: 'VALIDATION_ERROR', message: 'Request validation failed.', details } });
  }

  if (error instanceof HttpError) {
    return reply.status(error.statusCode).send({
      error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) },
    });
  }

  if (error.code === 'P2002') {
    return reply
      .status(409)
      .send({ error: { code: 'RESOURCE_CONFLICT', message: 'A conflicting resource already exists.' } });
  }

  if (error.code === 'P2025') {
    return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' } });
  }

  if (error.statusCode === 404) {
    return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' } });
  }

  if (error.statusCode === 401) {
    return reply.status(401).send({ error: { code: 'UNAUTHENTICATED', message: 'Authentication is required.' } });
  }

  const statusCode = error.statusCode ?? 500;
  if (statusCode >= 400 && statusCode < 500) {
    return reply.status(statusCode).send({
      error: { code: error.code || 'REQUEST_REJECTED', message: error.message || 'The request was rejected.' },
    });
  }

  if (!request.url.startsWith('/api/v1/imports')) {
    request.log.error({ err: error }, 'Unhandled request error');
  }
  return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' } });
}
