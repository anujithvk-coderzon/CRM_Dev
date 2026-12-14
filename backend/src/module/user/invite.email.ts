// The invitation email. Keep the wording in sync with the preview in
// frontend/src/app/(dashboard)/users/_components/InviteDialog.tsx

type InviteEmail = { inviterName: string; roleName: string; link: string };

export function inviteEmail({ inviterName, roleName, link }: InviteEmail) {
  const subject = `${inviterName} invited you to join the CRM`;

  const text = `Hi,

${inviterName} has invited you to join the team on the CRM as ${roleName}.

Accept the invitation to set your name and password:
${link}

This link works once and expires in 48 hours.
If you weren't expecting this invitation, you can ignore this email.`;

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f6f4ef;font-family:Arial,Helvetica,sans-serif;color:#1c2330;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e3ded3;border-radius:12px;">
      <tr><td style="padding:32px;">
        <p style="margin:0 0 16px;font-size:15px;">Hi,</p>
        <p style="margin:0 0 16px;font-size:15px;line-height:1.55;">
          <strong>${inviterName}</strong> has invited you to join the team on the CRM as <strong>${roleName}</strong>.
        </p>
        <p style="margin:0 0 24px;font-size:15px;line-height:1.55;">Accept the invitation to set your name and password.</p>
        <a href="${link}" style="display:inline-block;padding:12px 20px;background:#e4652a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;font-size:15px;">Accept invitation</a>
        <p style="margin:24px 0 0;font-size:13px;line-height:1.55;color:#5b6474;">
          This link works once and expires in 48 hours.<br>
          If you weren't expecting this invitation, you can ignore this email.
        </p>
      </td></tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}
