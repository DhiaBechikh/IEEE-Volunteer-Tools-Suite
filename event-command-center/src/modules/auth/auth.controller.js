const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const authService = require('./auth.service');
const { resolveAllCapabilities } = require('../../utils/capabilities');

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new ApiError(400, 'email and password are required');
  const result = await authService.login(email, password);
  res.json(result);
});

const me = asyncHandler(async (req, res) => {
  const capabilities = await resolveAllCapabilities(req.user);
  res.json({ user: req.user, capabilities });
});

module.exports = { login, me };
