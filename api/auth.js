import { auth } from 'express-oauth2-jwt-bearer';
import { AppError } from './errors.js';

let jwtMiddleware;

function getJwtMiddleware() {
  const domain = process.env.AUTH0_DOMAIN;
  const audience = process.env.AUTH0_AUDIENCE;
  if (!domain || !audience) return null;
  jwtMiddleware ??= auth({
    issuerBaseURL: `https://${domain.replace(/^https?:\/\//, '').replace(/\/$/, '')}/`,
    audience,
    tokenSigningAlg: 'RS256',
  });
  return jwtMiddleware;
}

export function requireAuth(request, response, next) {
  const middleware = getJwtMiddleware();
  if (!middleware) return next(new AppError(503, 'AUTH_NOT_CONFIGURED', 'La autenticación todavía no está configurada.'));
  return middleware(request, response, (error) => {
    if (error) {
      request.log?.warn({ event: 'authentication.rejected', errorCode: error.code, statusCode: error.status, requestId: request.id }, 'JWT rejected');
      return next(error);
    }
    request.log?.info({ event: 'authentication.accepted', subject: request.auth?.payload?.sub, requestId: request.id }, 'JWT accepted');
    next();
  });
}

export function requirePermission(permission) {
  return (request, response, next) => {
    const claims = request.auth?.payload ?? {};
    const permissions = Array.isArray(claims.permissions) ? claims.permissions : [];
    const scopes = typeof claims.scope === 'string' ? claims.scope.split(' ') : [];
    if (!permissions.includes(permission) && !scopes.includes(permission)) {
      request.log?.warn({ event: 'authorization.denied', permission, subject: claims.sub, requestId: request.id }, 'permission denied');
      return next(new AppError(403, 'FORBIDDEN', 'Tu cuenta no tiene permiso para esta operación.'));
    }
    next();
  };
}
