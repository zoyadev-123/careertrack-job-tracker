const db = require('./auth-database.js');
const {
    COOKIE_NAME,
    hashToken
} = require('./sessions.js');

function requireAuth(req, res, next) {
    res.set('Cache-Control', 'no-store');

    const token = req.cookies?.[COOKIE_NAME];

    if (
        typeof token !== 'string' ||
        !/^[a-f0-9]{64}$/.test(token)
    ) {
        return res.status(401).json({
            message: 'Authentication required'
        });
    }

    const user = db.prepare(`
        SELECT users.id, users.name, users.email
        FROM sessions
        JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = ?
        AND sessions.expires_at > ?
    `).get(
        hashToken(token),
        Date.now()
    );

    if (!user) {
        return res.status(401).json({
            message: 'Invalid or expired session'
        });
    }

    req.user = user;

    next();
}

module.exports = requireAuth;