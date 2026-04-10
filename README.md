# Terminal-Based Secure File System

A command-line file management system with PostgreSQL database.

## Features

- User authentication (registration/login)
- Password hashing using bcrypt
- Role-based access control (USER, ADMIN)
- File upload/download/delete
- File-level permissions (READ, WRITE, DELETE)
- Activity logging
- Admin dashboard

## Tech Stack

- Backend: Node.js
- Database: PostgreSQL
- CLI: readline-sync
- Security: bcrypt

## Prerequisites

- Node.js installed
- PostgreSQL installed and running
- PostgreSQL password: `your psql pass`

## Installation

1. Install dependencies:
```
npm install
```

2. Setup database:
```
npm run setup
```

3. Start the application:
```
npm start
```

## Database Configuration

The application connects to PostgreSQL with:
- Host: localhost
- Port: 5432
- Database: file_system_db
- User: postgres
- Password: your psql pass

Edit `config.js` to change these settings.

## How to Use

### First Time Setup
1. Run `npm run setup` to create database tables
2. Run `npm start` to launch the application
3. Register a new account (choose USER or ADMIN role)
4. Login with your credentials

### Main Features

**User Features:**
- Upload files (stored in `storage/` directory)
- List your files
- Download files
- Delete files (with permission)
- Grant/revoke permissions to other users
- View your activity logs

**Admin Features:**
- View all users
- View all files
- Delete any file
- View all activity logs

### Permissions System
- READ: Can download the file
- WRITE: Can manage permissions
- DELETE: Can delete the file
- File owners have all permissions by default

## Project Structure

```
├── index.js          # Main application
├── setup.js          # Database setup script
├── db.js             # Database connection
├── config.js         # Configuration
├── package.json      # Dependencies
├── storage/          # Uploaded files storage
└── README.md         # Documentation
```

## Database Schema

### users
- id (SERIAL PRIMARY KEY)
- username (VARCHAR UNIQUE)
- password (VARCHAR - bcrypt hashed)
- role (VARCHAR - USER/ADMIN)
- created_at (TIMESTAMP)

### files
- id (SERIAL PRIMARY KEY)
- filename (VARCHAR)
- file_path (VARCHAR)
- file_size (BIGINT)
- owner_id (INTEGER FK)
- created_at (TIMESTAMP)

### permissions
- id (SERIAL PRIMARY KEY)
- file_id (INTEGER FK)
- user_id (INTEGER FK)
- can_read (BOOLEAN)
- can_write (BOOLEAN)
- can_delete (BOOLEAN)

### logs
- id (SERIAL PRIMARY KEY)
- user_id (INTEGER FK)
- action (VARCHAR)
- file_id (INTEGER FK)
- details (TEXT)
- timestamp (TIMESTAMP)

## Security Features

- Passwords hashed with bcrypt (10 rounds)
- File-level access control
- Activity logging for audit trail
- Role-based authorization

## License

ISC
