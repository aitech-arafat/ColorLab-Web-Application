import nodemailer from 'nodemailer';
import { env, isSmtpConfigured } from '../config/env.js';

export interface EmailSendResult {
  sent: boolean;
  smtpConfigured: boolean;
  reason?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function createTransporter() {
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASSWORD,
    },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
}

async function sendEmail(options: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailSendResult> {
  if (!isSmtpConfigured()) {
    return {
      sent: false,
      smtpConfigured: false,
      reason: 'SMTP_NOT_CONFIGURED',
    };
  }

  try {
    const transporter = createTransporter();
    const fromEmail = env.SMTP_FROM_EMAIL || env.SMTP_USER;
    await transporter.sendMail({
      from: `"${env.SMTP_FROM_NAME}" <${fromEmail}>`,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
    return {
      sent: true,
      smtpConfigured: true,
    };
  } catch {
    return {
      sent: false,
      smtpConfigured: true,
      reason: 'SMTP_DELIVERY_FAILED',
    };
  }
}

export async function sendVerificationEmail(params: {
  to: string;
  fullName: string;
  token: string;
  language: 'en' | 'bn';
}): Promise<EmailSendResult> {
  const verifyUrl = `${env.APP_URL.replace(/\/$/, '')}/verify-email?token=${encodeURIComponent(params.token)}`;
  const safeName = escapeHtml(params.fullName);
  const safeUrl = escapeHtml(verifyUrl);
  const isBn = params.language === 'bn';

  const subject = isBn
    ? 'ColorLab Printers — আপনার ইমেইল যাচাই করুন'
    : 'ColorLab Printers — Verify your email address';

  const text = isBn
    ? `প্রিয় ${params.fullName},\n\nআপনার ColorLab Printers অ্যাকাউন্ট সক্রিয় করতে নিচের লিংকে ক্লিক করুন (২৪ ঘণ্টার মধ্যে মেয়াদ শেষ হবে):\n${verifyUrl}\n\nআপনি এই অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করুন।`
    : `Hello ${params.fullName},\n\nPlease verify your ColorLab Printers email address by opening the link below (expires in 24 hours):\n${verifyUrl}\n\nIf you did not create this account, you can safely ignore this message.`;

  const html = `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #142B4A; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 10px;">
      <h2 style="margin: 0 0 12px; color: #142B4A;">ColorLab Printers</h2>
      <p style="font-size: 14px; line-height: 1.6;">${isBn ? `প্রিয় ${safeName},` : `Hello ${safeName},`}</p>
      <p style="font-size: 14px; line-height: 1.6;">
        ${
          isBn
            ? 'আপনার অ্যাকাউন্ট সক্রিয় করতে নিচের বাটনে ক্লিক করে ইমেইল যাচাই সম্পন্ন করুন। এই লিংকটি ২৪ ঘণ্টা কার্যকর থাকবে।'
            : 'Please verify your email address to activate your ColorLab Printers account. This link expires in 24 hours.'
        }
      </p>
      <p style="margin: 24px 0;">
        <a href="${safeUrl}" style="background-color: #F28C28; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600; display: inline-block;">
          ${isBn ? 'ইমেইল যাচাই করুন' : 'Verify Email Address'}
        </a>
      </p>
      <p style="font-size: 12px; color: #64748b;">Laksam Bypass, Cumilla, Bangladesh · 01575820538</p>
    </div>
  `;

  return sendEmail({ to: params.to, subject, text, html });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  fullName: string;
  token: string;
  language: 'en' | 'bn';
}): Promise<EmailSendResult> {
  const resetUrl = `${env.APP_URL.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(params.token)}`;
  const safeName = escapeHtml(params.fullName);
  const safeUrl = escapeHtml(resetUrl);
  const isBn = params.language === 'bn';

  const subject = isBn
    ? 'ColorLab Printers — পাসওয়ার্ড রিসেট অনুরোধ'
    : 'ColorLab Printers — Password Reset Request';

  const text = isBn
    ? `প্রিয় ${params.fullName},\n\nপাসওয়ার্ড রিসেট করতে নিচের লিংক ব্যবহার করুন (৩০ মিনিটের মধ্যে মেয়াদ শেষ হবে):\n${resetUrl}\n\nআপনি এই অনুরোধ না করলে অবিলম্বে আপনার অ্যাকাউন্ট পরীক্ষা করুন।`
    : `Hello ${params.fullName},\n\nUse the link below to reset your password (expires in 30 minutes):\n${resetUrl}\n\nIf you did not request a password reset, no action is needed and your current password remains unchanged.`;

  const html = `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #142B4A; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 10px;">
      <h2 style="margin: 0 0 12px; color: #142B4A;">ColorLab Printers</h2>
      <p style="font-size: 14px; line-height: 1.6;">${isBn ? `প্রিয় ${safeName},` : `Hello ${safeName},`}</p>
      <p style="font-size: 14px; line-height: 1.6;">
        ${
          isBn
            ? 'পাসওয়ার্ড পরিবর্তনের জন্য একটি রিসেট লিংক পাঠানো হয়েছে। লিংকটি এককালীন এবং ৩০ মিনিটের মধ্যে মেয়াদ উত্তীর্ণ হবে।'
            : 'We received a request to reset your password. This single-use link expires in 30 minutes.'
        }
      </p>
      <p style="margin: 24px 0;">
        <a href="${safeUrl}" style="background-color: #142B4A; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600; display: inline-block;">
          ${isBn ? 'পাসওয়ার্ড রিসেট করুন' : 'Reset Password'}
        </a>
      </p>
      <p style="font-size: 12px; color: #64748b;">Laksam Bypass, Cumilla, Bangladesh · 01575820538</p>
    </div>
  `;

  return sendEmail({ to: params.to, subject, text, html });
}

export async function sendStaffInvitationEmail(params: {
  to: string;
  fullName: string;
  token: string;
  language: 'en' | 'bn';
}): Promise<EmailSendResult> {
  const setupUrl = `${env.APP_URL.replace(/\/$/, '')}/reset-password?mode=invite&token=${encodeURIComponent(params.token)}`;
  const safeName = escapeHtml(params.fullName);
  const safeUrl = escapeHtml(setupUrl);
  const isBn = params.language === 'bn';

  const subject = isBn
    ? 'ColorLab Printers — স্টাফ অ্যাকাউন্ট সেটআপ আমন্ত্রণ'
    : 'ColorLab Printers — Staff Account Setup Invitation';

  const text = isBn
    ? `প্রিয় ${params.fullName},\n\nআপনার জন্য ColorLab Printers-এ একটি স্টাফ অ্যাকাউন্ট তৈরি করা হয়েছে। পাসওয়ার্ড সেট করতে নিচের লিংকে যান (৪৮ ঘণ্টার মধ্যে মেয়াদ শেষ হবে):\n${setupUrl}`
    : `Hello ${params.fullName},\n\nA ColorLab Printers staff account has been created for you. Set your password using the link below (expires in 48 hours):\n${setupUrl}`;

  const html = `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #142B4A; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 10px;">
      <h2 style="margin: 0 0 12px; color: #142B4A;">ColorLab Printers ERP</h2>
      <p style="font-size: 14px; line-height: 1.6;">${isBn ? `প্রিয় ${safeName},` : `Hello ${safeName},`}</p>
      <p style="font-size: 14px; line-height: 1.6;">
        ${
          isBn
            ? 'আপনার স্টাফ অ্যাকাউন্টের পাসওয়ার্ড নির্ধারণ ও সক্রিয় করতে নিচের বাটনে ক্লিক করুন (৪৮ ঘণ্টা কার্যকর)।'
            : 'Click below to choose your password and activate your ColorLab Printers staff account (valid for 48 hours).'
        }
      </p>
      <p style="margin: 24px 0;">
        <a href="${safeUrl}" style="background-color: #F28C28; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600; display: inline-block;">
          ${isBn ? 'অ্যাকাউন্ট সক্রিয় করুন' : 'Set Password & Activate'}
        </a>
      </p>
      <p style="font-size: 12px; color: #64748b;">Laksam Bypass, Cumilla, Bangladesh · 01575820538</p>
    </div>
  `;

  return sendEmail({ to: params.to, subject, text, html });
}

export async function sendEmailChangeConfirmation(params: {
  to: string;
  fullName: string;
  token: string;
  language: 'en' | 'bn';
}): Promise<EmailSendResult> {
  const verifyUrl = `${env.APP_URL.replace(/\/$/, '')}/verify-email?mode=email-change&token=${encodeURIComponent(params.token)}`;
  const safeName = escapeHtml(params.fullName);
  const safeUrl = escapeHtml(verifyUrl);
  const isBn = params.language === 'bn';

  const subject = isBn
    ? 'ColorLab Printers — নতুন ইমেইল ঠিকানা নিশ্চিত করুন'
    : 'ColorLab Printers — Confirm your new email address';

  const text = isBn
    ? `প্রিয় ${params.fullName},\n\nআপনার নতুন ইমেইল ঠিকানা নিশ্চিত করতে নিচের লিংকে ক্লিক করুন (২ ঘণ্টার মধ্যে মেয়াদ শেষ হবে):\n${verifyUrl}`
    : `Hello ${params.fullName},\n\nConfirm your new email address by opening the link below (expires in 2 hours):\n${verifyUrl}`;

  const html = `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #142B4A; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 10px;">
      <h2 style="margin: 0 0 12px; color: #142B4A;">ColorLab Printers</h2>
      <p style="font-size: 14px; line-height: 1.6;">${isBn ? `প্রিয় ${safeName},` : `Hello ${safeName},`}</p>
      <p style="font-size: 14px; line-height: 1.6;">
        ${
          isBn
            ? 'নতুন ইমেইল ঠিকানা অনুমোদন করতে নিচের বাটনে ক্লিক করুন (২ ঘণ্টা কার্যকর)।'
            : 'Click below to confirm your new email address (valid for 2 hours).'
        }
      </p>
      <p style="margin: 24px 0;">
        <a href="${safeUrl}" style="background-color: #142B4A; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600; display: inline-block;">
          ${isBn ? 'ইমেইল নিশ্চিত করুন' : 'Confirm Email Change'}
        </a>
      </p>
    </div>
  `;

  return sendEmail({ to: params.to, subject, text, html });
}
