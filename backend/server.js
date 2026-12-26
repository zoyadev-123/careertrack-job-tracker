const express = require('express');
const cookieParser = require('cookie-parser');

const db = require('./auth-database.js');
const authRoutes = require('./auth.js');
const requireAuth = require('./require-auth.js');

const app = express();
const PORT = 5000;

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
    if (typeof value !== 'string' || value.length > 2000) {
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

function findApplication(id, userId) {
    return db.prepare(`
        SELECT * FROM applications
        WHERE id = ? AND user_id = ?
    `).get(id, userId);
}

// GET — Read own applications

app.get('/api/applications', (req, res) => {
    const applications = db.prepare(`
        SELECT * FROM applications
        WHERE user_id = ?
        ORDER BY id DESC
    `).all(req.user.id);

    res.json(applications);
});

// POST — Create application

app.post('/api/applications', (req, res) => {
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

    const result = db.prepare(`
        INSERT INTO applications
        (user_id, company, position, status,
         applied_date, job_url, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
        req.user.id,
        data.company.trim(),
        data.position.trim(),
        data.status,
        data.applied_date,
        data.job_url.trim(),
        data.notes.trim()
    );

    res.status(201).json(
        findApplication(result.lastInsertRowid, req.user.id)
    );
});

// PUT — Update status

app.put('/api/applications/:id', (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body || {};

    if (!validId(id) || !statuses.includes(status)) {
        return res.status(400).json({
            message: 'Invalid application ID or status'
        });
    }

    const result = db.prepare(`
        UPDATE applications SET status = ?
        WHERE id = ? AND user_id = ?
    `).run(status, id, req.user.id);

    if (result.changes === 0) {
        return res.status(404).json({
            message: 'Application not found'
        });
    }

    res.json(findApplication(id, req.user.id));
});

// PATCH — Edit complete application

app.patch('/api/applications/:id', (req, res) => {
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

    const result = db.prepare(`
        UPDATE applications
        SET company = ?, position = ?, status = ?,
            applied_date = ?, job_url = ?, notes = ?
        WHERE id = ? AND user_id = ?
    `).run(
        data.company.trim(),
        data.position.trim(),
        data.status,
        data.applied_date,
        data.job_url.trim(),
        data.notes.trim(),
        id,
        req.user.id
    );

    if (result.changes === 0) {
        return res.status(404).json({
            message: 'Application not found'
        });
    }

    res.json(findApplication(id, req.user.id));
});

// DELETE — Delete own application

app.delete('/api/applications/:id', (req, res) => {
    const id = Number(req.params.id);

    if (!validId(id)) {
        return res.status(400).json({
            message: 'Invalid application ID'
        });
    }

    const result = db.prepare(`
        DELETE FROM applications
        WHERE id = ? AND user_id = ?
    `).run(id, req.user.id);

    if (result.changes === 0) {
        return res.status(404).json({
            message: 'Application not found'
        });
    }

    res.json({
        message: 'Application deleted successfully'
    });
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});