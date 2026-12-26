
const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('node:path');

const {
    db,
    initializeDatabase
} = require('./cloud-database.js');

const authRoutes = require('./auth.js');
const requireAuth = require('./require-auth.js');

const app = express();
const PORT = process.env.PORT || 5000;
if (
    process.env.RENDER === 'true' ||
    process.env.VERCEL === '1'
) {
    app.set('trust proxy', 1);
}

app.disable('x-powered-by');

app.use(express.json({ limit: '32kb' }));
app.use(cookieParser());

app.use('/api', (req, res, next) => {
    const safeMethods = ['GET', 'HEAD', 'OPTIONS'];

    if (safeMethods.includes(req.method)) {
        return next();
    }

    if (req.get('X-CareerTrack-Request') !== '1') {
        return res.status(403).json({
            message: 'Request blocked by security policy'
        });
    }

    next();
});

app.use('/api/auth', authRoutes);

app.get('/api/health', (req, res) => {
    res.json({
        message: 'CareerTrack API is running!'
    });
});

app.use('/api/applications', requireAuth);

const statuses = [
    'Applied', 'Interview', 'Offered', 'Rejected'
];

function validId(id) {
    return Number.isSafeInteger(id) && id > 0;
}

function validDate(value) {
    if (
        typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) return false;

    const date = new Date(value + 'T00:00:00Z');

    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
}

function validUrl(value) {
    if (
        typeof value !== 'string' ||
        value.length > 2000
    ) {
        return false;
    }

    if (!value.trim()) return true;

    try {
        const url = new URL(value.trim());

        return ['http:', 'https:'].includes(url.protocol);
    } catch {
        return false;
    }
}

function validApplication(data) {
    return (
        typeof data.company === 'string' &&
        data.company.trim().length > 0 &&
        data.company.length <= 120 &&
        typeof data.position === 'string' &&
        data.position.trim().length > 0 &&
        data.position.length <= 120 &&
        statuses.includes(data.status) &&
        validDate(data.applied_date) &&
        validUrl(data.job_url) &&
        typeof data.notes === 'string' &&
        data.notes.length <= 5000
    );
}

// GET — Read own applications

app.get('/api/applications', async (req, res) => {
    const result = await db.execute({
        sql: `
            SELECT * FROM applications
            WHERE user_id = ?
            ORDER BY id DESC
        `,
        args: [req.user.id]
    });

    res.json(result.rows);
});

// POST — Create application

app.post('/api/applications', async (req, res) => {
    const data = {
        status: 'Applied',
        job_url: '',
        notes: '',
        ...req.body
    };

    if (!validApplication(data)) {
        return res.status(400).json({
            message: 'Invalid application details'
        });
    }

    const result = await db.execute({
        sql: `
            INSERT INTO applications
            (user_id, company, position, status,
             applied_date, job_url, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            RETURNING *
        `,
        args: [
            req.user.id,
            data.company.trim(),
            data.position.trim(),
            data.status,
            data.applied_date,
            data.job_url.trim(),
            data.notes.trim()
        ]
    });

    res.status(201).json(result.rows[0]);
});

// PUT — Update status

app.put('/api/applications/:id', async (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body || {};

    if (!validId(id) || !statuses.includes(status)) {
        return res.status(400).json({
            message: 'Invalid application ID or status'
        });
    }

    const result = await db.execute({
        sql: `
            UPDATE applications SET status = ?
            WHERE id = ? AND user_id = ?
            RETURNING *
        `,
        args: [status, id, req.user.id]
    });

    if (!result.rows[0]) {
        return res.status(404).json({
            message: 'Application not found'
        });
    }

    res.json(result.rows[0]);
});

// PATCH — Edit complete application

app.patch('/api/applications/:id', async (req, res) => {
    const id = Number(req.params.id);

    const data = {
        job_url: '',
        notes: '',
        ...req.body
    };

    if (!validId(id) || !validApplication(data)) {
        return res.status(400).json({
            message: 'Invalid application details'
        });
    }

    const result = await db.execute({
        sql: `
            UPDATE applications
            SET company = ?, position = ?, status = ?,
                applied_date = ?, job_url = ?, notes = ?
            WHERE id = ? AND user_id = ?
            RETURNING *
        `,
        args: [
            data.company.trim(),
            data.position.trim(),
            data.status,
            data.applied_date,
            data.job_url.trim(),
            data.notes.trim(),
            id,
            req.user.id
        ]
    });

    if (!result.rows[0]) {
        return res.status(404).json({
            message: 'Application not found'
        });
    }

    res.json(result.rows[0]);
});

// DELETE — Delete own application

app.delete('/api/applications/:id', async (req, res) => {
    const id = Number(req.params.id);

    if (!validId(id)) {
        return res.status(400).json({
            message: 'Invalid application ID'
        });
    }

    const result = await db.execute({
        sql: `
            DELETE FROM applications
            WHERE id = ? AND user_id = ?
        `,
        args: [id, req.user.id]
    });

    if (result.rowsAffected === 0) {
        return res.status(404).json({
            message: 'Application not found'
        });
    }

    res.json({
        message: 'Application deleted successfully'
    });
});
// Handle unknown API routes
app.use('/api', (req, res) => {
    res.status(404).json({
        message: 'API route not found'
    });
});

// Serve React production build
app.use(express.static(
    path.join(__dirname, '../frontend/dist')
));

// Central error handler

app.use((error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    console.error('Server error:', error.code || error.name);

    if (error.type === 'entity.too.large') {
        return res.status(413).json({
            message: 'Request body is too large'
        });
    }

    if (error.type === 'entity.parse.failed') {
        return res.status(400).json({
            message: 'Invalid JSON request'
        });
    }

    res.status(500).json({
        message: 'Something went wrong. Please try again.'
    });
});

// Initialize cloud database and start server

async function startServer() {
    try {
        await initializeDatabase();

        console.log('Cloud database connected successfully');

        app.listen(PORT, '0.0.0.0', () => {
            console.log(`Server running on port ${PORT}`);
        });

    } catch (error) {
        console.error(
            'Server startup failed:',
            error.code || error.name
        );

        process.exit(1);
    }
}

if (
    require.main === module &&
    process.env.VERCEL !== '1'
) {
    startServer();
}

module.exports = app;
