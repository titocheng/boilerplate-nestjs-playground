import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';

@Injectable()
export class MailService {
  private transporter: Transporter;

  constructor(private configService: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host: this.configService.get('email.host'),
      port: this.configService.get('email.port'),
      secure: this.configService.get('email.secure'),
      auth: {
        user: this.configService.get('email.user'),
        pass: this.configService.get('email.pass'),
      },
    });
  }

  async sendVerificationEmail(email: string, token: string) {
    const frontendUrl = this.configService.get('frontend.url');
    const verificationUrl = `${frontendUrl}/verify-email?token=${token}`;

    await this.transporter.sendMail({
      from: this.configService.get('email.from'),
      to: email,
      subject: 'Verify Your Email',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Welcome! Please verify your email</h2>
          <p>Thank you for registering. Please click the button below to verify your email address:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${verificationUrl}" 
               style="background-color: #4CAF50; color: white; padding: 12px 30px; 
                      text-decoration: none; border-radius: 5px; display: inline-block;">
              Verify Email
            </a>
          </div>
          <p>Or copy and paste this link in your browser:</p>
          <p style="word-break: break-all; color: #666;">${verificationUrl}</p>
          <p style="color: #999; font-size: 12px; margin-top: 30px;">
            This link will expire in 24 hours. If you didn't create an account, please ignore this email.
          </p>
        </div>
      `,
    });
  }

  async sendPasswordResetEmail(email: string, token: string) {
    const frontendUrl = this.configService.get('frontend.url');
    const resetUrl = `${frontendUrl}/reset-password?token=${token}`;

    await this.transporter.sendMail({
      from: this.configService.get('email.from'),
      to: email,
      subject: 'Reset Your Password',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Password Reset Request</h2>
          <p>You requested to reset your password. Click the button below to proceed:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${resetUrl}" 
               style="background-color: #2196F3; color: white; padding: 12px 30px; 
                      text-decoration: none; border-radius: 5px; display: inline-block;">
              Reset Password
            </a>
          </div>
          <p>Or copy and paste this link in your browser:</p>
          <p style="word-break: break-all; color: #666;">${resetUrl}</p>
          <p style="color: #999; font-size: 12px; margin-top: 30px;">
            This link will expire in 1 hour. If you didn't request a password reset, please ignore this email.
          </p>
        </div>
      `,
    });
  }

  async sendPasswordChangedNotification(email: string) {
    await this.transporter.sendMail({
      from: this.configService.get('email.from'),
      to: email,
      subject: 'Password Changed Successfully',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Password Changed</h2>
          <p>Your password has been changed successfully.</p>
          <p>If you didn't make this change, please contact support immediately.</p>
          <p style="color: #999; font-size: 12px; margin-top: 30px;">
            This is an automated message, please do not reply.
          </p>
        </div>
      `,
    });
  }

  async sendMfaOtp(email: string, otp: string) {
    await this.transporter.sendMail({
      from: this.configService.get('email.from'),
      to: email,
      subject: 'Your Verification Code',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Multi-Factor Authentication</h2>
          <p>Your verification code is:</p>
          <div style="text-align: center; margin: 30px 0;">
            <div style="background-color: #f5f5f5; padding: 20px; border-radius: 10px; display: inline-block;">
              <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #333;">
                ${otp}
              </span>
            </div>
          </div>
          <p>This code will expire in 10 minutes.</p>
          <p style="color: #999; font-size: 12px; margin-top: 30px;">
            If you didn't request this code, please ignore this email and ensure your account is secure.
          </p>
        </div>
      `,
    });
  }

  async sendMfaResetNotification(email: string) {
    await this.transporter.sendMail({
      from: this.configService.get('email.from'),
      to: email,
      subject: 'MFA Reset Notification',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>MFA Reset</h2>
          <p>Your MFA settings have been reset by an administrator.</p>
          <p>You can re-enable MFA in your account settings.</p>
        </div>
      `,
    });
  }

  async sendWelcomeEmail(email: string, tempPassword: string) {
    const frontendUrl = this.configService.get('frontend.url');
    const loginUrl = `${frontendUrl}/login`;

    await this.transporter.sendMail({
      from: this.configService.get('email.from'),
      to: email,
      subject: 'Welcome - Your Account Has Been Created',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Welcome to the Platform!</h2>
          <p>Your account has been created by an administrator.</p>
          <p><strong>Your login credentials:</strong></p>
          <ul>
            <li>Email: ${email}</li>
            <li>Temporary Password: ${tempPassword}</li>
          </ul>
          <p>You can login at: <a href="${loginUrl}">${loginUrl}</a></p>
          <p style="color: #d9534f;"><strong>Important:</strong> For security reasons, you must change your password after your first login.</p>
        </div>
      `,
    });
  }

  async sendOrganizationInvitationEmail(params: {
    to: string;
    organizationName: string;
    organizationSlug: string;
    invitationToken: string;
  }) {
    const frontendUrl = this.configService.get('frontend.url');
    const acceptUrl = `${frontendUrl}/organizations/${params.organizationSlug}/join?token=${params.invitationToken}`;

    await this.transporter.sendMail({
      from: this.configService.get('email.from'),
      to: params.to,
      subject: `You're invited to join "${params.organizationName}"`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>You've been invited to join an organization!</h2>
          <p>You have been invited to join <strong>${params.organizationName}</strong>.</p>
          <p>Click the button below to accept the invitation:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${acceptUrl}"
               style="background-color: #4CAF50; color: white; padding: 12px 30px;
                      text-decoration: none; border-radius: 5px; display: inline-block;">
              Accept Invitation
            </a>
          </div>
          <p>Or copy and paste this link in your browser:</p>
          <p style="word-break: break-all; color: #666;">${acceptUrl}</p>
          <p style="color: #999; font-size: 12px; margin-top: 30px;">
            This invitation link will expire in 7 days. If you don't have an account yet, you'll need to sign up first.
          </p>
        </div>
      `,
    });
  }
}
