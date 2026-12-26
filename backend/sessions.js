const { randomBytes, createHash } = require('node:crypto');
const db = require('./auth-database.js');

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

function createSession(res, userId) {
    const token = randomBytes(32).toString('hex');

    db.prepare(
        'DELETE FROM sessions WHERE expires_at <= ?'
    ).run(Date.now());

    db.prepare(`
        INSERT INTO sessions
        (token_hash, user_id, expires_at)
        VALUES (?, ?, ?)
    `).run(
        hashToken(token),
        userId,
        Date.now() + SESSION_DURATION
    );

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