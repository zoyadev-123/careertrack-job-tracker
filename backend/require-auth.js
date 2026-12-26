
const { db } = require('./cloud-database.js');

const {
    COOKIE_NAME,
    hashToken
} = require('./sessions.js');

async function requireAuth(req, res, next) {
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

    try {
        const result = await db.execute({
            sql: `
                SELECT users.id, users.name, users.email
                FROM sessions
                JOIN users ON users.id = sessions.user_id
                WHERE sessions.token_hash = ?
                AND sessions.expires_at > ?
            `,
            args: [
                hashToken(token),
                Date.now()
            ]
        });

        const user = result.rows[0];

        if (!user) {
            return res.status(401).json({
                message: 'Invalid or expired session'
            });
        }

        req.user = {
            id: user.id,
            name: user.name,
            email: user.email
        };

        next();

    } catch (error) {
        next(error);
    }
}

module.exports = requireAuth;
