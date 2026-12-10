import { UniqueConstraintError, ValidationError } from 'sequelize';
import { ZodError } from 'zod';
import multer from 'multer';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route ${req.method} ${req.originalUrl} not found`,
  });
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation error',
      details: err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }

  if (err instanceof UniqueConstraintError) {
    return res.status(409).json({
      error: 'Resource already exists',
      details: err.errors.map((e) => e.message),
    });
  }

  if (err instanceof ValidationError) {
    return res.status(400).json({
      error: 'Validation error',
      details: err.errors.map((e) => e.message),
    });
  }

  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      error: err.code === 'LIMIT_FILE_SIZE' ? 'File exceeds maximum size of 10 MB' : err.message,
    });
  }

  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Invalid JSON payload',
    });
  }

  const statusCode = err?.statusCode || 500;
  return res.status(statusCode).json({
    error: err?.message || 'Internal Server Error',
  });
}
