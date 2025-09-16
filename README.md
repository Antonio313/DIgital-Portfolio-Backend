# Reufolio API

> A simple Express + MongoDB API for managing projects (with image uploads to S3) and user authentication (JWT). This repository powers the backend for the Reufolio portfolio site.

---

## Table of contents

- [Features](#features)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Environment variables](#environment-variables)
- [Available scripts](#available-scripts)
- [API Endpoints](#api-endpoints)
- [File upload behavior](#file-upload-behavior)
- [Certificates (development HTTPS)](#certificates-development-https)
- [Project structure](#project-structure)
- [Notes & recommendations](#notes--recommendations)

---

## Features

- REST API built with Express
- MongoDB models using Mongoose for Projects and Login
- JWT-based authentication for protected routes
- Image uploads handled with multer and stored directly in AWS S3 (via @aws-sdk/client-s3 + multer-s3)
- Development friendly HTTPS using self-signed certificates

## Requirements

- Node.js (v18+ recommended)
- npm
- MongoDB (cloud or local)
- An AWS S3 bucket and credentials if you want file uploads to work

## Quick start

1. Clone the repo and install dependencies:

```powershell
git clone <repo-url>
cd "c:\Users\Reuel\Documents\Work Stuff\reufolio-api"
npm install
```

2. Create a `.env` file at the project root with the variables listed below.

3. Run the server in development (nodemon is used):

```powershell
npm run devStart
```

By default the app will run in HTTPS when `NODE_ENV` is not `production` and will generate self-signed certs in the `certificates/` folder if they don't already exist.

## Environment variables

Create a `.env` file with at least the following keys:

- `DATABASE_URL` - MongoDB connection string (required)
- `JWT_SECRET` - secret for signing JWT tokens (required)
- `AWS_REGION` - AWS region for S3 (required for uploads)
- `AWS_ACCESS_KEY_ID` - AWS access key id (required for uploads)
- `AWS_SECRET_ACCESS_KEY` - AWS secret access key (required for uploads)
- `S3_BUCKET_NAME` - S3 bucket name for storing project images
- `NODE_ENV` - set to `production` in production
- `HTTPS_PORT` - port for HTTPS development server (defaults to 443 in code; you can set to 3443)
- `PORT` - port for production HTTP server

Example `.env` (DO NOT commit secrets):

```text
DATABASE_URL=mongodb+srv://username:password@cluster0.mongodb.net/reufolio?retryWrites=true&w=majority
JWT_SECRET=your_jwt_secret_here
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
S3_BUCKET_NAME=reufolio-uploads
NODE_ENV=development
HTTPS_PORT=3443
```

## Available scripts

- `npm run devStart` — start the server with `nodemon` (development)

If you prefer a different start script, update `package.json` accordingly.

## API Endpoints

Base URL (development): `https://localhost:<HTTPS_PORT>` (default 3443)

Auth (routes defined in `routes/login.js`)

- POST `/login/register` — register a new user
  - Body: { username, password }
  - Response: 201 Created on success

- POST `/login/login` — login user
  - Body: { username, password }
  - Response: 200 OK with JSON { message, token }

- GET `/login/protected-route` — example protected route
  - Header: Authorization: Bearer <token>

Projects (routes defined in `routes/projects.js`)

- GET `/projects` — list all projects

- GET `/projects/:id` — get a single project by id

- POST `/projects` — create a new project (multipart/form-data)
  - Fields: `title` (string), `skills` (array or CSV string), `description` (string), `details` (string)
  - Files: `images` — multiple image files (multipart). The route uses `upload.array('images', 20)` and returns project with S3 URLs.

- PATCH `/projects/:id` — update a project (supports adding images and deleting specified images)
  - To delete images: send `imagesToDelete` field with one or more image URLs to remove from S3 and the project record.

- DELETE `/projects/:id` — delete project and associated images from S3

Responses are JSON. Errors return appropriate HTTP status codes and { message } bodies.

## File upload behavior

- The code uses `multer-s3` to store uploaded images directly in S3. Uploaded file URLs are derived using the S3 bucket name and region.
- The max file size is currently set to 10 MB per file and allowed types are JPEG/PNG/JPG.

If you don't provide AWS credentials or S3 settings, the upload routes will fail — for local testing you can replace the `multerS3` storage with disk storage (the project contains a commented example in `routes/projects.js`).

## Certificates (development HTTPS)

When running in development mode, the server tries to read `certificates/key.pem` and `certificates/cert.pem`. If not found it will generate self-signed certificates using the `selfsigned` package and write them to the `certificates/` folder.

If you prefer to use your own certs, replace the files in `certificates/`.

## Project structure

Key files and folders:

- `server.js` — app entry, HTTPS dev behavior, DB connection, route registration
- `routes/` — Express route handlers (`login.js`, `projects.js`)
- `models/` — Mongoose models (`login.js`, `projects.js`)
- `uploads/` — local file storage (used in example disk-storage configuration; not used by default with S3)
- `certificates/` — development self-signed certs (generated automatically)
- `package.json` — dependencies and scripts

## Notes & recommendations

- Security: keep `JWT_SECRET` and AWS credentials out of version control. Use environment-specific secret managers for production.
- CORS: server allows requests from `https://reufolio.com` in production and `https://localhost:5173` for development (adjust as needed).
- Production deployment: run the app behind a reverse proxy (NGINX, Cloudflare, etc.) and serve HTTPS at the proxy level for better certificate management.

---
