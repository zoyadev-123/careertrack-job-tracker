
# CareerTrack — Full Stack Job Application Tracker
## Live Demo

- [CareerTrack — Live Website](https://careertrack-job-tracker.vercel.app/)

Hosted on Vercel with a Turso cloud database.

This project is intended for portfolio demonstration.
Please use sample data rather than sensitive personal information.

CareerTrack is a full-stack web application that helps users
organize, manage, and track their job and internship applications.

The application features a responsive dashboard, user
authentication, private application management, and persistent
SQLite database storage.

## Features

- User registration, login, and logout
- Personal job application tracking
- Create, read, update, and delete applications
- Search, filter, and sort applications
- Weekly application activity charts
- Application status statistics
- Follow-up tracking
- Light and dark modes
- Responsive desktop and mobile design
- Persistent database storage

## Technologies Used

### Frontend

- React.js
- Vite
- JavaScript
- CSS

### Backend

- Node.js
- Express.js
- SQLite
- SQL
- Node.js Crypto

### Development Tools

- VS Code
- Postman
- Git and GitHub
- ESLint

## Security Features

- Salted scrypt password hashing
- Server-side session management
- HttpOnly and SameSite cookies
- Session expiration
- Protected API endpoints
- User-specific data authorization
- Parameterized SQL queries
- Authentication rate limiting
- Custom-header CSRF protection
- Server-side input validation

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/health | API health check |
| POST | /api/auth/register | Register user |
| POST | /api/auth/login | Login user |
| GET | /api/auth/me | Current user |
| POST | /api/auth/logout | Logout user |
| GET | /api/applications | Get own applications |
| POST | /api/applications | Create application |
| PUT | /api/applications/:id | Update status |
| PATCH | /api/applications/:id | Edit application |
| DELETE | /api/applications/:id | Delete application |

State-changing API requests require the header
`X-CareerTrack-Request: 1`.

## Local Installation

Developed using Node.js 26.

The deployment branch uses Turso Cloud, a SQLite-compatible
cloud database, instead of a local SQLite file.

### Configure environment variables

Create a `backend/.env` file:

```env
TURSO_DATABASE_URL=your_database_url
TURSO_AUTH_TOKEN=your_database_token
```

Never commit actual environment credentials to GitHub.

### Start the backend

```bash
cd backend
npm ci
node --env-file=.env server.js
```

Backend: http://localhost:5000

### Start the frontend

Open another terminal from the project root.

```bash
cd frontend
npm ci
npm run dev
```

Frontend: http://localhost:5173

Register a new account to start tracking applications.
The database is automatically created locally.

## Testing

The project was manually tested using Postman and Chrome.

- CRUD operations
- Registration and login
- Logout and session persistence
- Invalid password handling
- User data isolation
- Unauthorized updates and deletes
- CSRF header enforcement
- Responsive interface
- Frontend ESLint and production build
- Backend syntax checks

## Current Limitations

This is a learning and portfolio project.

Email verification, password recovery, and automated tests
are not implemented yet. Public deployment requires HTTPS,
persistent storage, and production security configuration.

## AI-Assisted Development

ChatGPT and Claude were used for development guidance,
frontend generation, integration, debugging, and code review.
## Cloud Deployment

- Hosting: Vercel Services (Hobby plan, Beta)
- Database: Turso Cloud (libSQL)
- Frontend: React and Vite static deployment
- Backend: Express on Vercel Functions
- Database credentials: Server-side environment variables
- HTTPS and secure session cookies in production

The application is designed as a portfolio demonstration.
It does not yet include email verification, password recovery,
or a production-grade distributed rate limiter.
## Developer

**Zoya Zahoor**

BS Information Technology  
Bahauddin Zakariya University, Multan

GitHub: https://github.com/zoyadev-123