const multer = require('multer');
const HttpError = require('../utils/HttpError');
const env = require('../config/env');

const notFound = (req, res, next) => next(new HttpError(404, 'El recurso solicitado no existe.'));

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message;

  if (err instanceof multer.MulterError) {
    status = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'La imagen no debe pesar más de 2 MB.' : 'No se pudo procesar el archivo.';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'El formato de la solicitud no es válido.';
  } else if (err.code === 'ER_DUP_ENTRY') {
    status = 409;
    message = 'Ya existe un registro con esos datos.';
  } else if (!(err instanceof HttpError) && !err.expose && status >= 500) {
    // Errores internos: nunca se exponen detalles al cliente.
    console.error('[EcoPuntos] Error interno:', err);
    message = 'Ocurrió un error en el servidor. Inténtalo de nuevo en unos momentos.';
  }

  if (req.originalUrl.startsWith('/api')) {
    return res.status(status).json({ message, details: err.details });
  }
  res.status(status).send(env.isProd ? 'Error del servidor' : message);
};

module.exports = { notFound, errorHandler };
