/**
 * Enforces strict platform administrator privileges after authenticateToken.
 */
export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({
      error: 'Administrator privileges are required for this action.',
    });
  }
  return next();
}
