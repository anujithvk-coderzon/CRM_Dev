type Mail = { to: string; subject: string; text: string; html: string };

export async function sendMail({to,subject,text,html}:Mail) {
  const apiKey=process.env.BREVO_API_KEY;
  if(!apiKey) {
    console.log("Brevo API_KEY is missing") 
    return
  }
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: process.env.MAIL_FROM_EMAIL, name: process.env.MAIL_FROM_NAME ?? "CRM" },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
  });

  if (!res.ok) throw new Error(`Brevo ${res.status}: ${await res.text()}`);
}
