import 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    principal?: { userId?: string; partnerId?: string };
    ratePolicy?: string;
  }
}
