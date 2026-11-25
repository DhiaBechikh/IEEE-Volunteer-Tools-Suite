const ApiError = require('../utils/ApiError');

// Postgres error codes -> HTTP status. Keeps controllers free of
// constraint-specific try/catch by centralizing translation here.
const PG_ERROR_MAP = {
  '23505': 409, // unique_violation
  '23503': 400, // foreign_key_violation
  '23514': 400, // check_violation
  '23502': 400, // not_null_violation
  '22P02': 400, // invalid_text_representation (bad UUID/enum literal)
};

function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({ error: err.message, details: err.details });
  }

  if (err.code && PG_ERROR_MAP[err.code]) {
    return res.status(PG_ERROR_MAP[err.code]).json({
      error: 'Database constraint violation',
      detail: err.detail || err.message,
    });
  }

  console.error(err);
  return res.status(500).json({ error: 'Internal server error' });
}

module.exports = errorHandler;
