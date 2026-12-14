# Job Tracker

A full-stack web app to track job applications. Users can register, log in, and manage their applications with status updates, search, filters and a dashboard.

**Live Demo:** https://job-tracker-das8.onrender.com
(Free hosting, so the first load may take 30-50 seconds.)

## Features
- User registration and login (JWT authentication, bcrypt password hashing)
- Add, update and delete job applications
- Status tracking: Applied, Interview, Offer, Rejected
- Search and filter by status
- Dashboard with live counts
- Each user sees only their own data

## Tech Stack
- **Frontend:** HTML, CSS, JavaScript
- **Backend:** Node.js, Express
- **Database:** PostgreSQL
- **Auth:** JWT, bcryptjs
- **Deployment:** Render

## API Endpoints
| Method | Endpoint | Description |
|---|---|---|
| POST | /api/register | Create account |
| POST | /api/login | Login |
| GET | /api/jobs | List jobs (search/filter) |
| POST | /api/jobs | Add job |
| PUT | /api/jobs/:id | Update job |
| DELETE | /api/jobs/:id | Delete job |
| GET | /api/stats | Dashboard counts |

## Run Locally
1. Clone the repo
2. Run `npm install`
3. Set environment variables `DATABASE_URL` and `JWT_SECRET`
4. Run `npm start`
