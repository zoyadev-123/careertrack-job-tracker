
const { randomBytes, createHash } = require('node:crypto');
const { db } = require('./cloud-database.js');

const COOKIE_NAME = 'careertrack_session';

const SESSION_DURATION = 8 * 60 * 60 * 1000;

const cookieOptions = {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/'
};

function hashToken(token) {
    return createHash('sha256')
        .update(token)
        .digest('hex');
}

async function createSession(res, userId) {
    const token = randomBytes(32).toString('hex');
    const now = Date.now();

    await db.batch([
        {
            sql: 'DELETE FROM sessions WHERE expires_at <= ?',
            args: [now]
        },
        {
            sql: `
                INSERT INTO sessions
                (token_hash, user_id, expires_at)
                VALUES (?, ?, ?)
            `,
            args: [
                hashToken(token),
                userId,
                now + SESSION_DURATION
            ]
        }
    ], 'write');

    res.cookie(COOKIE_NAME, token, {
        ...cookieOptions,
        maxAge: SESSION_DURATION
    });
}

module.exports = {
    COOKIE_NAME,
    cookieOptions,
    hashToken,
    createSession
};
