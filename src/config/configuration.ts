export default () => ({
  port: parseInt(process.env.PORT, 10) || 3000,
  database: {
    url: process.env.DATABASE_URL,
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    accessExpiration: process.env.JWT_ACCESS_EXPIRATION || '15m',
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    refreshExpiration: process.env.JWT_REFRESH_EXPIRATION || '7d',
  },
  email: {
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT, 10) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.EMAIL_FROM,
  },
  frontend: {
    url: process.env.FRONTEND_URL || 'http://localhost:3001',
  },
  mfa: {
    totpIssuer: process.env.MFA_TOTP_ISSUER || 'MyApp',
    totpWindow: parseInt(process.env.MFA_TOTP_WINDOW, 10) || 1,
    tokenExpiry: process.env.MFA_TOKEN_EXPIRY || '5m',
    maxAttempts: parseInt(process.env.MFA_MAX_ATTEMPTS, 10) || 5,
    lockoutDuration: parseInt(process.env.MFA_LOCKOUT_DURATION, 10) || 15,
    emailOtpExpiry: process.env.MFA_EMAIL_OTP_EXPIRY || '10m',
    emailOtpLength: parseInt(process.env.MFA_EMAIL_OTP_LENGTH, 10) || 6,
  },
});

