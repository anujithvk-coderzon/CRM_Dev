type TaskAssignedEmail = { assignerName: string; taskTitle: string; projectName: string; link: string };

// the email a person gets when a task is given to them
export function taskAssignedEmail({ assignerName, taskTitle, projectName, link }: TaskAssignedEmail) {
  const subject = `New task: ${taskTitle}`;

  const text = `Hi,

${assignerName} gave you a task on ${projectName}:
${taskTitle}

Open the project:
${link}`;

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f6f4ef;font-family:Arial,Helvetica,sans-serif;color:#1c2330;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e3ded3;border-radius:12px;">
      <tr><td style="padding:32px;">
        <p style="margin:0 0 16px;font-size:15px;">Hi,</p>
        <p style="margin:0 0 16px;font-size:15px;line-height:1.55;">
          <strong>${esc(assignerName)}</strong> gave you a task on <strong>${esc(projectName)}</strong>.
        </p>
        <p style="margin:0 0 24px;font-size:17px;line-height:1.45;font-weight:bold;">${esc(taskTitle)}</p>
        <a href="${link}" style="display:inline-block;padding:12px 20px;background:#e4652a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;font-size:15px;">Open the project</a>
      </td></tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

// names and titles are typed by people, so they are escaped before going into HTML
const esc = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
