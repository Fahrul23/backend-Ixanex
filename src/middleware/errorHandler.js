/**
 * Global Error Handler Middleware
 * Format error secara konsisten; dipakai untuk error yang lolos dari controller.
 */
const errorHandler = (err, req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Terjadi kesalahan pada server.';

  // Prisma errors
  if (err.code === 'P2002') {
    statusCode = 409;
    message = 'Data sudah ada. Duplikasi pada field unik.';
  }
  if (err.code === 'P2025') {
    statusCode = 404;
    message = 'Data tidak ditemukan.';
  }

  console.error('❌ Error:', err);

  res.status(statusCode).json({
    ok: false,
    error: statusCode >= 500 ? 'Internal server error' : message,
  });
};

export default errorHandler;
