export interface EmailTemplate {
  subject: string;
  html: string;
  text: string;
}

/** Variables a critical template may use; links are built by the notification service. */
export interface EmailTemplateVars {
  link?: string;
}

export type EmailTemplateFactory = (vars: EmailTemplateVars) => EmailTemplate;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

interface EmailParts {
  subject: string;
  heading: string;
  paragraphs: readonly string[];
  linkLabel?: string;
  link?: string;
  footer?: string;
}

/**
 * Minimal transactional layout: inline styles only and no remote fonts, images
 * or tracking pixels, so an email never makes a third-party request (PRV-01…09).
 */
export function buildEmail(parts: EmailParts): EmailTemplate {
  const blocks = parts.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:22px">${escapeHtml(paragraph)}</p>`,
    )
    .join('');
  const button =
    parts.link && parts.linkLabel
      ? `<p style="margin:24px 0"><a href="${escapeHtml(parts.link)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:600">${escapeHtml(parts.linkLabel)}</a></p>`
      : '';
  const footer = parts.footer
    ? `<p style="margin:24px 0 0;font-size:12px;line-height:18px;color:#6b7280">${escapeHtml(parts.footer)}</p>`
    : '';
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#111827;max-width:520px"><h1 style="font-size:20px;line-height:28px;margin:0 0 16px">${escapeHtml(parts.heading)}</h1>${blocks}${button}${footer}</div>`;
  const text = [
    parts.heading,
    ...parts.paragraphs,
    parts.link && parts.linkLabel ? `${parts.linkLabel}: ${parts.link}` : undefined,
    parts.footer,
  ]
    .filter((line): line is string => Boolean(line))
    .join('\n\n');
  return { subject: parts.subject, html, text };
}
