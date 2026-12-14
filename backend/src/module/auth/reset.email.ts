// The "reset your password" email.

type ResetEmail = { name: string; link: string };

export function resetEmail({ name, link }: ResetEmail) {
  const subject = "Reset your CRM password";

  const text = `Hi ${name},

Someone (hopefully you) asked to reset the password for your CRM account.

Choose a new password here:
${link}

This link works once and expires in 1 hour.
If you didn't ask for this, you can ignore this email: your password stays the same.`;

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f6f4ef;font-family:Arial,Helvetica,sans-serif;color:#1c2330;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e3ded3;border-radius:12px;">
      <tr><td style="padding:32px;">
        <p style="margin:0 0 16px;font-size:15px;">Hi ${name},</p>
        <p style="margin:0 0 24px;font-size:15px;line-height:1.55;">Someone (hopefully you) asked to reset the password for your CRM account.</p>
        <a href="${link}" style="display:inline-block;padding:12px 20px;background:#e4652a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;font-size:15px;">Choose a new password</a>
        <p style="margin:24px 0 0;font-size:13px;line-height:1.55;color:#5b6474;">
          This link works once and expires in 1 hour.<br>
          If you didn't ask for this, you can ignore this email: your password stays the same.
        </p>
      </td></tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}
