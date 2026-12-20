import { db } from '../src/db/index.ts';
import { emailOutbox } from '../src/db/schema.ts';

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  category: 'verify' | 'reset' | 'order' | 'account_deleted' | 'delivery';
}

export async function sendEmail(email: OutgoingEmail): Promise<{ sent: boolean; mode: string }> {
  const from = process.env['EMAIL_FROM'] || 'mitro <no-reply@mitro.in>';
  const resendKey = process.env['RESEND_API_KEY'];

  // Always record a sanitized copy in the server-side outbox table for local testing / audit
  try {
    await db.insert(emailOutbox).values({
      recipient: email.to,
      subject: email.subject,
      bodyText: email.text,
      category: email.category,
      status: resendKey ? 'sent_resend' : 'queued_local',
    });
  } catch (err) {
    console.error('Failed to log outgoing email to outbox:', err);
  }

  if (resendKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [email.to],
          subject: email.subject,
          text: email.text,
        }),
      });
      if (!response.ok) {
        console.error('Resend API returned status:', response.status);
        return { sent: false, mode: 'resend_error' };
      }
      return { sent: true, mode: 'resend' };
    } catch (err) {
      console.error('Resend request failed:', err);
      return { sent: false, mode: 'resend_error' };
    }
  }

  console.info(`[Local Email Outbox] To: ${email.to} | Subject: ${email.subject}`);
  return { sent: true, mode: 'local_outbox' };
}
