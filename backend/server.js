const express = require('express');
const db = require('./database.js');

const app = express();
const PORT = 5000;

app.use(express.json());

app.get('/api/health', (req, res) => {
    res.json({
        message: 'CareerTrack API is running!'
    });
});
app.get('/api/applications', (req, res) => {
    const applications = db.prepare(
        'SELECT * FROM applications ORDER BY id DESC'
    ).all();

    res.json(applications);
});
app.post('/api/applications', (req, res) => {
    const {
        company,
        position,
        status = 'Applied',
        applied_date,
        job_url = '',
        notes = ''
    } = req.body || {};

    const validStatuses = [
        'Applied', 'Interview', 'Offered', 'Rejected'
    ];

    if (
        typeof company !== 'string' || !company.trim() ||
        typeof position !== 'string' || !position.trim() ||
        typeof applied_date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(applied_date) ||
        !validStatuses.includes(status) ||
        typeof job_url !== 'string' ||
        typeof notes !== 'string'
    ) {
        return res.status(400).json({
            message: 'Invalid application details'
        });
    }

    const result = db.prepare(`
        INSERT INTO applications
        (company, position, status, applied_date, job_url, notes)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(
        company.trim(),
        position.trim(),
        status,
        applied_date,
        job_url.trim(),
        notes.trim()
    );

    const application = db.prepare(
        'SELECT * FROM applications WHERE id = ?'
    ).get(result.lastInsertRowid);

    res.status(201).json(application);
});

app.put('/api/applications/:id', (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body || {};

    const validStatuses = [
        'Applied', 'Interview', 'Offered', 'Rejected'
    ];

    if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(400).json({
            message: 'Invalid application ID'
        });
    }

    if (!validStatuses.includes(status)) {
        return res.status(400).json({
            message: 'Invalid application status'
        });
    }

    const result = db.prepare(
        'UPDATE applications SET status = ? WHERE id = ?'
    ).run(status, id);

    if (result.changes === 0) {
        return res.status(404).json({
            message: 'Application not found'
        });
    }

    const application = db.prepare(
        'SELECT * FROM applications WHERE id = ?'
    ).get(id);

    res.json(application);
});
app.delete('/api/applications/:id', (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(400).json({
            message: 'Invalid application ID'
        });
    }

    const result = db.prepare(
        'DELETE FROM applications WHERE id = ?'
    ).run(id);

    if (result.changes === 0) {
        return res.status(404).json({
            message: 'Application not found'
        });
    }

    res.json({
        message: 'Application deleted successfully'
    });
});
app.patch('/api/applications/:id', (req, res) => {
    const id = Number(req.params.id);

    const {
        company,
        position,
        status,
        applied_date,
        job_url = '',
        notes = ''
    } = req.body || {};

    const validStatuses = [
        'Applied', 'Interview', 'Offered', 'Rejected'
    ];

    if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(400).json({
            message: 'Invalid application ID'
        });
    }

    if (
        typeof company !== 'string' || !company.trim() ||
        typeof position !== 'string' || !position.trim() ||
        typeof applied_date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(applied_date) ||
        !validStatuses.includes(status) ||
        typeof job_url !== 'string' ||
        typeof notes !== 'string'
    ) {
        return res.status(400).json({
            message: 'Invalid application details'
        });
    }

    const result = db.prepare(`
        UPDATE applications
        SET company = ?, position = ?, status = ?,
            applied_date = ?, job_url = ?, notes = ?
        WHERE id = ?
    `).run(
        company.trim(),
        position.trim(),
        status,
        applied_date,
        job_url.trim(),
        notes.trim(),
        id
    );

    if (result.changes === 0) {
        return res.status(404).json({
            message: 'Application not found'
        });
    }

    const application = db.prepare(
        'SELECT * FROM applications WHERE id = ?'
    ).get(id);

    res.json(application);
});
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});