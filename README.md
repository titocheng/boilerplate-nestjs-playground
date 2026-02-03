# NestJS User Management Boilerplate

A complete, production-ready user management system built with NestJS, featuring authentication, authorization, email verification, password reset, and admin capabilities.

## 🚀 Features

### Authentication & Authorization
- ✅ User registration with email verification
- ✅ Login with JWT (access & refresh tokens)
- ✅ **Multi-Factor Authentication (MFA)**
  - TOTP (Time-based One-Time Password)
  - Compatible with Google Authenticator, Microsoft Authenticator, Authy
  - Backup recovery codes
- ✅ Token refresh mechanism
- ✅ Logout (single device & all devices)
- ✅ Role-based access control (USER, ADMIN)

### Password Management
- ✅ Forgot password flow
- ✅ Password reset with email token
- ✅ Change password (authenticated users)
- ✅ Password strength validation

### User Profile Management
- ✅ View profile
- ✅ Update profile
- ✅ Delete account

### Admin Features
- ✅ List all users with pagination & search
- ✅ View user details
- ✅ Update user information
- ✅ Deactivate/Delete users
- ✅ View user MFA status
- ✅ Reset user MFA

### Security
- ✅ Password hashing with bcrypt (12 rounds)
- ✅ JWT authentication with short-lived tokens
- ✅ **Multi-Factor Authentication (MFA/2FA)**
- ✅ TOTP secrets encrypted at rest (AES-256)
- ✅ Refresh token rotation
- ✅ Rate limiting on auth endpoints
- ✅ MFA rate limiting & account lockout
- ✅ CORS configuration
- ✅ Helmet for security headers
- ✅ Input validation & sanitization
- ✅ SQL injection protection (via Drizzle ORM)

### Documentation
- ✅ Swagger/OpenAPI documentation
- ✅ API endpoint documentation

## 📋 Prerequisites

Before you begin, ensure you have the following installed:
- **Node.js** (v18 or higher) - [Download](https://nodejs.org/)
- **npm** (comes with Node.js) or **yarn**
- **PostgreSQL** (v13 or higher) - [Download](https://www.postgresql.org/download/)
- **Git** (optional, for cloning)

**Quick Check:**
```bash
node --version  # Should be v18+
npm --version   # Should be v8+
psql --version  # Should be v13+
```

## 🛠️ Installation & Setup

### Step 1: Clone the Repository
```bash
git clone <your-repo-url>
cd boilerplate-nestjs
```

### Step 2: Install Dependencies
```bash
npm install
```

This will install all required packages including:
- NestJS framework
- Drizzle ORM
- JWT authentication
- Email service (Nodemailer)
- MFA libraries (otplib, qrcode)
- And more...

3. **Set up environment variables**

Create a `.env` file in the root directory:

```env
# Application
NODE_ENV=development
PORT=3000

# Database
DATABASE_URL=postgresql://postgres:password@localhost:5432/user_management

# JWT
JWT_ACCESS_SECRET=your-super-secret-access-token-change-this-in-production
JWT_ACCESS_EXPIRATION=15m
JWT_REFRESH_SECRET=your-super-secret-refresh-token-change-this-in-production
JWT_REFRESH_EXPIRATION=7d

# Email (Gmail example)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
EMAIL_FROM=noreply@example.com

# Frontend URL (for email links)
FRONTEND_URL=http://localhost:3001

# Rate Limiting
THROTTLE_TTL=60
THROTTLE_LIMIT=10

# MFA Configuration
MFA_ENCRYPTION_KEY=your-32-character-encryption-key-here
MFA_TOTP_ISSUER=YourAppName
MFA_TOKEN_EXPIRY=5
MFA_MAX_ATTEMPTS=5
MFA_LOCKOUT_DURATION=15
```

**Important Notes:**
- `MFA_ENCRYPTION_KEY` must be exactly 32 characters. Generate one using:
  ```bash
  node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
  ```
- Change all secrets to strong random strings in production!

**Important:** Change the JWT secrets to strong random strings in production!

4. **Set up the database**

Create a PostgreSQL database:
```sql
CREATE DATABASE user_management;
```

5. **Set up database schema**

You have two options:

**Option A: Push schema directly (Recommended for development)**
```bash
npm run db:push
```
This will sync your schema with the database without creating migration files.

**Option B: Generate and run migrations (Recommended for production)**
```bash
# Generate migration files
npm run db:generate

# Apply migrations to database
npm run db:migrate
```

6. **Start the development server**
```bash
npm run start:dev
```

The server will start on `http://localhost:3000`

**Verify the server is running:**
- API: http://localhost:3000
- Swagger Documentation: http://localhost:3000/api/docs

## 📚 API Documentation

Once the server is running, access the Swagger documentation at:
```
http://localhost:3000/api/docs
```

## 🔑 API Endpoints

### Authentication

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/api/auth/register` | Register new user | No |
| POST | `/api/auth/login` | Login user (returns MFA token if enabled) | No |
| POST | `/api/auth/verify-email` | Verify email with token | No |
| POST | `/api/auth/resend-verification` | Resend verification email | No |
| POST | `/api/auth/forgot-password` | Request password reset | No |
| POST | `/api/auth/reset-password` | Reset password with token | No |
| POST | `/api/auth/refresh` | Refresh access token | No |
| POST | `/api/auth/logout` | Logout current device | Yes |
| POST | `/api/auth/logout-all` | Logout all devices | Yes |

### Multi-Factor Authentication (MFA)

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/api/mfa/status` | Get MFA status | Yes |
| POST | `/api/mfa/totp/setup` | Initialize TOTP setup (QR code) | Yes |
| POST | `/api/mfa/totp/verify` | Verify and enable TOTP | Yes |
| POST | `/api/mfa/verify` | Verify MFA during login | No |
| POST | `/api/mfa/backup-codes/generate` | Generate backup codes | Yes |
| GET | `/api/mfa/backup-codes/count` | Get remaining codes | Yes |
| POST | `/api/mfa/disable` | Disable MFA | Yes |

**Note:** This implementation supports TOTP (Time-based One-Time Password) compatible with Google Authenticator, Microsoft Authenticator, and Authy.

### User Profile

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/api/users/me` | Get current user profile | Yes |
| PATCH | `/api/users/me` | Update profile | Yes |
| PATCH | `/api/users/change-password` | Change password | Yes |
| DELETE | `/api/users/me` | Delete account | Yes |

### Admin

| Method | Endpoint | Description | Auth Required | Role |
|--------|----------|-------------|---------------|------|
| GET | `/api/users` | List all users | Yes | ADMIN |
| GET | `/api/users/:id` | Get user by ID | Yes | ADMIN |
| PATCH | `/api/users/:id` | Update user | Yes | ADMIN |
| PATCH | `/api/users/:id/deactivate` | Deactivate user | Yes | ADMIN |
| DELETE | `/api/users/:id` | Delete user | Yes | ADMIN |
| GET | `/api/users/:id/mfa` | View user MFA status | Yes | ADMIN |
| POST | `/api/users/:id/mfa/reset` | Reset user MFA | Yes | ADMIN |

## 🔐 Email Configuration

### Using Gmail

1. Enable 2-Factor Authentication in your Google account
2. Generate an App Password:
   - Go to Google Account Settings
   - Security → 2-Step Verification → App passwords
   - Generate a new app password
   - Use this password in `SMTP_PASS`

### Using Other Email Providers

Update the SMTP settings in `.env`:
- **SendGrid**: `smtp.sendgrid.net`, port 587
- **Mailgun**: `smtp.mailgun.org`, port 587
- **AWS SES**: Configure with your region's SMTP endpoint

## 🧪 Testing

Run tests:
```bash
# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Test coverage
npm run test:cov
```

## 📦 Project Structure

```
src/
├── auth/                   # Authentication module
│   ├── dto/               # Data transfer objects
│   ├── guards/            # Auth guards
│   ├── strategies/        # Passport strategies
│   ├── auth.controller.ts
│   ├── auth.service.ts
│   └── auth.module.ts
├── users/                  # Users module
│   ├── dto/
│   ├── users.controller.ts
│   ├── users.service.ts
│   └── users.module.ts
├── mail/                   # Email module
│   ├── mail.service.ts
│   └── mail.module.ts
├── mfa/                    # Multi-Factor Authentication module
│   ├── dto/
│   ├── mfa.controller.ts
│   ├── mfa.service.ts
│   ├── totp.service.ts
│   ├── backup-codes.service.ts
│   └── mfa.module.ts
├── drizzle/                # Drizzle ORM
│   ├── schema.ts          # Database schema definitions
│   ├── drizzle.service.ts
│   └── drizzle.module.ts
├── common/                 # Common utilities
│   ├── decorators/        # Custom decorators
│   ├── filters/           # Exception filters
│   ├── guards/            # Custom guards
│   └── interceptors/      # Response interceptors
├── config/                 # Configuration
│   └── configuration.ts
├── app.module.ts
└── main.ts
```

## 🚀 Production Deployment

1. **Build the application**
```bash
npm run build
```

2. **Run migrations in production**
```bash
npm run db:migrate
```

3. **Start the production server**
```bash
npm run start:prod
```

**Production Checklist:**
- ✅ Set `NODE_ENV=production`
- ✅ Use strong, unique JWT secrets
- ✅ Set secure `MFA_ENCRYPTION_KEY` (32 characters)
- ✅ Configure proper CORS settings
- ✅ Use HTTPS
- ✅ Set up proper logging
- ✅ Configure rate limiting appropriately

## 🔒 Security Best Practices

1. **Always use HTTPS in production**
2. **Change JWT secrets** to strong random strings
3. **Use environment variables** for sensitive data
4. **Enable rate limiting** on public endpoints
5. **Keep dependencies updated** regularly
6. **Use strong password policies**
7. **Implement CSRF protection** if using cookies
8. **Set up proper CORS** for your frontend domain

## 🛠️ Database Management

### View database with Drizzle Studio
```bash
npm run db:studio
```
This opens a web interface to browse your database tables and data.

### Generate a new migration
```bash
npm run db:generate
```
This creates migration files based on schema changes in `src/drizzle/schema.ts`.

### Apply migrations
```bash
npm run db:migrate
```
This applies pending migrations to your database.

### Push schema changes directly (Development)
```bash
npm run db:push
```
This syncs your schema directly to the database without creating migration files. Useful for rapid development.

**Note:** Always use migrations (`db:generate` + `db:migrate`) in production!

## 📝 Environment Variables Reference

| Variable | Description | Required | Default | Example |
|----------|-------------|----------|---------|---------|
| `NODE_ENV` | Environment (development/production) | No | development | `production` |
| `PORT` | Server port | No | 3000 | `3000` |
| `DATABASE_URL` | PostgreSQL connection string | Yes | - | `postgresql://user:pass@localhost:5432/dbname` |
| `JWT_ACCESS_SECRET` | Secret for access tokens | Yes | - | Generate with: `openssl rand -base64 32` |
| `JWT_ACCESS_EXPIRATION` | Access token expiration | No | 15m | `15m`, `1h`, `24h` |
| `JWT_REFRESH_SECRET` | Secret for refresh tokens | Yes | - | Generate with: `openssl rand -base64 32` |
| `JWT_REFRESH_EXPIRATION` | Refresh token expiration | No | 7d | `7d`, `30d` |
| `SMTP_HOST` | SMTP server host | Yes | - | `smtp.gmail.com` |
| `SMTP_PORT` | SMTP server port | No | 587 | `587`, `465` |
| `SMTP_SECURE` | Use SSL/TLS | No | false | `true`, `false` |
| `SMTP_USER` | SMTP username | Yes | - | `your-email@gmail.com` |
| `SMTP_PASS` | SMTP password/app password | Yes | - | Your app password |
| `EMAIL_FROM` | From email address | Yes | - | `noreply@example.com` |
| `FRONTEND_URL` | Frontend application URL | No | http://localhost:3001 | `https://yourapp.com` |
| `MFA_ENCRYPTION_KEY` | 32-char key for TOTP encryption | Yes | - | Generate: `node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"` |
| `MFA_TOTP_ISSUER` | App name for authenticator apps | No | YourAppName | `My Awesome App` |
| `MFA_TOKEN_EXPIRY` | MFA token expiry (minutes) | No | 5 | `5` |
| `MFA_MAX_ATTEMPTS` | Max MFA attempts before lockout | No | 5 | `5` |
| `MFA_LOCKOUT_DURATION` | Lockout duration (minutes) | No | 15 | `15` |

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License.

## 💡 Tips

### Creating an Admin User

You can manually update a user to admin role directly in the database:

```sql
UPDATE users SET role = 'ADMIN' WHERE email = 'admin@example.com';
```

Or use Drizzle Studio:
```bash
npm run db:studio
```

Then navigate to the `users` table and update the `role` field to `ADMIN`.

### Setting Up MFA

1. **Login to your account** and get your access token
2. **Get MFA status**: `GET /api/mfa/status` (requires auth token)
3. **Setup TOTP**: `POST /api/mfa/totp/setup` (returns QR code and secret)
4. **Scan QR code** with Google Authenticator, Microsoft Authenticator, or Authy
5. **Verify setup**: `POST /api/mfa/totp/verify` with a code from your app
6. **Save your backup codes!** They're shown only once during setup

**Quick Test Flow:**
```bash
# 1. Register and login
POST /api/auth/register
POST /api/auth/login

# 2. Setup TOTP (use the access token from login)
POST /api/mfa/totp/setup
# Scan the QR code or enter the secret manually

# 3. Verify TOTP setup
POST /api/mfa/totp/verify
# Enter the 6-digit code from your authenticator app

# 4. Test MFA login
POST /api/auth/login
# Returns mfaRequired: true and mfaToken

POST /api/mfa/verify
# Complete login with TOTP code
```

For detailed MFA setup instructions, see [MFA_GUIDE.md](MFA_GUIDE.md)

### Testing Email Functionality

For development, you can use:
- [Mailtrap](https://mailtrap.io/) - Email testing service
- [Ethereal Email](https://ethereal.email/) - Fake SMTP service

## 🐛 Troubleshooting

### Database Connection Issues
- Ensure PostgreSQL is running: `pg_isready` or check service status
- Verify `DATABASE_URL` format: `postgresql://user:password@host:port/database`
- Check database exists: `psql -l` to list databases
- Test connection: `psql $DATABASE_URL`

### Database Schema Issues
- If schema is out of sync, run: `npm run db:push` (development) or `npm run db:migrate` (production)
- Check for migration errors in console output
- Verify schema file: `src/drizzle/schema.ts`

### Email Not Sending
- Check SMTP credentials are correct
- Verify firewall isn't blocking SMTP port (587 or 465)
- For Gmail: Use App Password, not regular password
- Test with Mailtrap or Ethereal first
- Check email service logs for detailed errors

### JWT Token Issues
- Ensure secrets are set in `.env` (must be different for access and refresh)
- Check token expiration times match your needs
- Verify Bearer token format: `Authorization: Bearer <token>`
- Tokens expire - use refresh token to get new access token

### MFA Issues
- Ensure `MFA_ENCRYPTION_KEY` is exactly 32 characters
- Verify TOTP codes are entered within the time window (usually 30 seconds)
- Check system time is synchronized (TOTP is time-based)
- If locked out, wait for `MFA_LOCKOUT_DURATION` minutes or reset via admin

### Server Won't Start
- Check all required environment variables are set
- Verify port 3000 is not already in use: `netstat -ano | findstr :3000` (Windows) or `lsof -i :3000` (Mac/Linux)
- Check for TypeScript compilation errors
- Review console logs for specific error messages

## 📞 Support

For issues and questions:
- Create an issue on GitHub
- Check existing documentation
- Review Swagger docs at `/api/docs`

---

Built with ❤️ using NestJS

