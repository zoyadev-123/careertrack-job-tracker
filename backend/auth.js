const express = require('express');
const { rateLimit } = require('express-rate-limit');
const db = require('./auth-database.js');
const {
    hashPassword,
    verifyPassword
} = require('./passwords.js');

const {
    createSession,
    COOKIE_NAME,
    cookieOptions,
    hashToken
} = require('./sessions.js');

const requireAuth = require('./require-auth.js');

const router = express.Router();

const registerLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        message: 'Too many attempts. Try again later.'
    }
});

router.post('/register', registerLimiter, async (req, res) => {
    const { name, email, password } = req.body || {};

    if (
        typeof name !== 'string' ||
        !name.trim() ||
        name.trim().length > 100 ||
        typeof email !== 'string' ||
        email.trim().length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== 'string' ||
        password.length < 15 ||
        password.length > 128
    ) {
        return res.status(400).json({
            message: 'Enter valid details and a password of 15 to 128 characters'
        });
    }

    const passwordHash = await hashPassword(password);

    const result = db.prepare(`
        INSERT INTO users (name, email, password_hash)
        VALUES (?, ?, ?)
        ON CONFLICT(email) DO NOTHING
    `).run(
        name.trim(),
        email.trim().toLowerCase(),
        passwordHash
    );

    if (result.changes === 0) {
        return res.status(409).json({
            message: 'Unable to create account with these details'
        });
    }

    res.status(201).json({
        message: 'Registration successful'
    });
});
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        message: 'Too many login attempts. Try again later.'
    }
});

const dummyHash =
    'scrypt$' + '0'.repeat(32) + '$' + '0'.repeat(128);

router.post('/login', loginLimiter, async (req, res) => {
    res.set('Cache-Control', 'no-store');

    const { email, password } = req.body || {};

    if (
        typeof email !== 'string' ||
        !email.trim() ||
        email.length > 254 ||
        typeof password !== 'string' ||
        !password ||
        password.length > 128
    ) {
        return res.status(401).json({
            message: 'Invalid email or password'
        });
    }

    const user = db.prepare(
        'SELECT * FROM users WHERE email = ?'
    ).get(email.trim().toLowerCase());

    const validPassword = await verifyPassword(
        password,
        user ? user.password_hash : dummyHash
    );

    if (!user || !validPassword) {
        return res.status(401).json({
            message: 'Invalid email or password'
        });
    }

    createSession(res, user.id);

    res.json({
        message: 'Login successful',
        user: {
            id: user.id,
            name: user.name,
            email: user.email
        }
    });
});
router.get('/me', requireAuth, (req, res) => {
    res.json({
        user: req.user
    });
});

router.post('/logout', (req, res) => {
    res.set('Cache-Control', 'no-store');

    const token = req.cookies?.[COOKIE_NAME];

    if (
        typeof token === 'string' &&
        /^[a-f0-9]{64}$/.test(token)
    ) {
        db.prepare(
            'DELETE FROM sessions WHERE token_hash = ?'
        ).run(hashToken(token));
    }

    res.clearCookie(COOKIE_NAME, cookieOptions);

    res.json({
        message: 'Logout successful'
    });
});

module.exports = router;