export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

export function errorHandler(error, request, response, next) {
  if (response.headersSent) return next(error);
  if (error.type === 'entity.parse.failed') {
    error.status = 400;
    error.code = 'INVALID_JSON';
    error.message = 'El cuerpo de la solicitud no contiene JSON válido.';
  }
  const known = {
    ER_DUP_ENTRY: [409, 'CONFLICT', 'Ya existe un registro con esos datos.'],
    ER_ROW_IS_REFERENCED_2: [409, 'RELATED_RECORDS', 'No se puede eliminar: existen registros relacionados.'],
    ER_NO_REFERENCED_ROW_2: [409, 'INVALID_RELATION', 'La relación indicada no existe.'],
    ER_CHECK_CONSTRAINT_VIOLATED: [400, 'INVALID_DATA', 'Los datos no cumplen las restricciones de la base.'],
  }[error.code];
  const status = known?.[0] ?? error.status ?? 500;
  const code = known?.[1] ?? (status < 500 ? error.code ?? 'REQUEST_ERROR' : 'INTERNAL_ERROR');
  const message = known?.[2] ?? (status < 500 ? error.message : 'Ocurrió un error interno.');
  request.log?.error({ errorType: error.name, errorCode: error.code, statusCode: status, requestId: request.id }, 'request failed');
  response.status(status).json({ error: { code, message, requestId: request.id } });
}
