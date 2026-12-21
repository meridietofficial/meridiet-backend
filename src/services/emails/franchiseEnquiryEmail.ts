import { c, emailLayout, footerText } from './layout';

export const franchiseEnquiryAdminEmail = (data: {
  id: number;
  full_name: string;
  phone: string;
  city: string;
  space: string | null;
  timeline: string | null;
  questions: string | null;
  submitted_at: Date;
}): { subject: string; html: string; text: string } => {
  const subject = `[Franchise Enquiry #${data.id}] ${data.full_name} — ${data.city}`;

  const fmtDate = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const row = (label: string, value: string, alt: boolean) => `
    <tr><td style="padding:13px 20px;${alt ? `background:${c.greenBg};` : ''}border-bottom:1px solid ${c.border};">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td style="font-size:13px;font-weight:600;color:${c.textMid};width:35%;vertical-align:top;">${label}</td>
        <td style="font-size:14px;font-weight:700;color:${c.textDark};">${value}</td>
      </tr></table>
    </td></tr>`;

  const bodyHtml = `
    <h1 style="margin:0 0 16px 0;font-size:22px;font-weight:800;color:${c.textDark};">
      New Franchise Enquiry 🏪
    </h1>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:${c.textMid};">
      Someone has applied to open a <strong style="color:${c.green};">MeriDiet Academy + Clinic</strong>
      centre. Review the details below and follow up at your earliest convenience.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
      style="margin:0 0 24px 0;border:1px solid ${c.border};border-radius:10px;overflow:hidden;">
      ${row('Enquiry #',   `#${data.id}`,  true)}
      ${row('Full Name',   data.full_name, false)}
      ${row('Phone',
        `<a href="tel:${data.phone}" style="color:${c.green};text-decoration:none;">${data.phone}</a>`,
        true)}
      ${row('City / State', data.city, false)}
      ${row('Space Available', data.space   || '—', true)}
      ${row('Opening Timeline', data.timeline || '—', false)}
      ${row('Submitted',   fmtDate(data.submitted_at), true)}
      ${data.questions ? `
      <tr><td style="padding:13px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td style="font-size:13px;font-weight:600;color:${c.textMid};width:35%;vertical-align:top;">Questions</td>
          <td style="font-size:14px;color:${c.textDark};line-height:1.6;">${data.questions}</td>
        </tr></table>
      </td></tr>` : ''}
    </table>

    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px 0;">
      <tr>
        <td style="border-radius:8px;background:${c.green};">
          <a href="https://admin.meridiet.com/dashboard/franchise-enquiries"
             target="_blank"
             style="display:inline-block;padding:13px 28px;font-size:14px;font-weight:700;
                    letter-spacing:0.4px;color:#fff;text-decoration:none;border-radius:8px;">
            View in Admin Panel →
          </a>
        </td>
      </tr>
    </table>

    <p style="margin:0;font-size:13px;line-height:1.6;color:${c.textMid};">
      You can call <a href="tel:${data.phone}" style="color:${c.green};font-weight:600;">${data.phone}</a>
      or reach them on WhatsApp to follow up.
    </p>
  `;

  const html = emailLayout({
    preheader: `New franchise enquiry from ${data.full_name} in ${data.city} — reply to follow up.`,
    bodyHtml,
  });

  const text = [
    `NEW FRANCHISE ENQUIRY #${data.id}`,
    ``,
    `Name     : ${data.full_name}`,
    `Phone    : ${data.phone}`,
    `City     : ${data.city}`,
    `Space    : ${data.space    || '—'}`,
    `Timeline : ${data.timeline || '—'}`,
    `Submitted: ${fmtDate(data.submitted_at)}`,
    data.questions ? `Questions: ${data.questions}` : '',
    ``,
    `Admin panel: https://admin.meridiet.com/dashboard/franchise-enquiries`,
    ``,
    ...footerText,
  ].filter(Boolean).join('\n');

  return { subject, html, text };
};
