
const { createClient } = require('@libsql/client/web');

const db = createClient({
    url: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN
});

async function initializeDatabase() {
    await db.batch([
        `CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL COLLATE NOCASE UNIQUE,
            password_hash TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,

        `CREATE TABLE IF NOT EXISTS sessions (
            token_hash TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            expires_at INTEGER NOT NULL,
            FOREIGN KEY (user_id)
                REFERENCES users(id) ON DELETE CASCADE
        )`,

        `CREATE TABLE IF NOT EXISTS applications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            company TEXT NOT NULL,
            position TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Applied'
                CHECK (status IN (
                    'Applied', 'Interview', 'Offered', 'Rejected'
                )),
            applied_date TEXT NOT NULL,
            job_url TEXT,
            notes TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id)
                REFERENCES users(id) ON DELETE CASCADE
        )`,

        `CREATE INDEX IF NOT EXISTS idx_applications_user
         ON applications(user_id)`

    ], 'write');
}

module.exports = { db, initializeDatabase };

if (require.main === module) {
    initializeDatabase()
        .then(async () => {
            console.log('Cloud database initialized successfully');

            const result = await db.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            );

            console.table(result.rows);
        })
        .catch(error => {
            console.error('Database error:', error.code || error.name);
            process.exitCode = 1;
        })
        .finally(() => db.close());
}
