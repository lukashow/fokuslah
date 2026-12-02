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
 * Transactional email layout in the Fokuslah! design language: the ink/cream
 * palette, card geometry and pill buttons from `apps/web/styles/globals.css`,
 * expressed as vanilla CSS (no framework, no build step) so any mail client
 * can render it. Typography loads Plus Jakarta Sans and Inter from Google
 * Fonts with a full system/CJK fallback stack, and no images or tracking
 * pixels are used. Applies to every critical template through `buildEmail`.
 */
const EMAIL_CSS = `
  :root {
    color-scheme: light;
  }
  body {
    margin: 0;
    padding: 32px 16px;
    background-color: #f8f8f9;
    font-family: 'Inter', system-ui, 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif;
    color: #141414;
  }
  .email-card {
    max-width: 520px;
    margin: 0 auto;
    background-color: #ffffff;
    border-radius: 28px;
    padding: 40px 40px 32px;
    box-shadow: 0 8px 30px rgba(20, 20, 20, 0.05);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
    color: inherit;
    margin-bottom: 32px;
  }
  .brand-tile {
    display: inline-block;
    width: 36px;
    height: 36px;
    line-height: 36px;
    text-align: center;
    border-radius: 12px;
    background-color: #141414;
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
    font-weight: 700;
    font-size: 18px;
  }
  .brand-name {
    font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  .heading {
    font-family: 'Plus Jakarta Sans', system-ui, 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif;
    font-size: 28px;
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.2;
    margin: 0 0 16px;
    color: #141414;
  }
  .paragraph {
    margin: 0 0 16px;
    font-size: 15px;
    line-height: 1.55;
    color: #4b5563;
  }
  .action {
    margin: 28px 0;
  }
  .action-link {
    display: inline-block;
    padding: 14px 28px;
    border-radius: 9999px;
    background-color: #141414;
    color: #ffffff;
    text-decoration: none;
    font-weight: 600;
    font-size: 15px;
    font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
  }
  .footer {
    margin: 28px 0 0;
    padding-top: 20px;
    border-top: 1px solid #eceef1;
    font-size: 12px;
    line-height: 1.5;
    color: #9ca3af;
  }
  .email-plain {
    max-width: 520px;
    margin: 0 auto;
    text-align: center;
    font-size: 12px;
    color: #9ca3af;
    margin-top: 16px;
  }
  @media (max-width: 480px) {
    .email-card {
      padding: 32px 24px 24px;
      border-radius: 22px;
    }
  }
`.trim();

/**
 * Shared layout wrapper: document skeleton, Google Fonts and the vanilla CSS
 * above. Mail clients that strip remote fonts or `<style>` blocks fall back
 * to the system stack; the button keeps inline styles so it survives Gmail.
 */
function emailDocument(body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Fokuslah!</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&family=Inter:wght@400;500&display=swap">
  <style>
${EMAIL_CSS.replace(/^/gm, '    ')}
  </style>
</head>
<body>
${body.replace(/^/gm, '  ')}
</body>
</html>`;
}

const BRAND_MARK = `    <div class="brand">
      <span class="brand-tile">F</span>
      <span class="brand-name">Fokuslah!</span>
    </div>`;

export function buildEmail(parts: EmailParts): EmailTemplate {
  const blocks = parts.paragraphs
    .map(
      (paragraph) =>
        `      <p class="paragraph">${escapeHtml(paragraph)}</p>`,
    )
    .join('\n');
  const button =
    parts.link && parts.linkLabel
      ? `      <p class="action">
        <a class="action-link" href="${escapeHtml(parts.link)}" style="display:inline-block;padding:14px 28px;border-radius:9999px;background-color:#141414;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px">${escapeHtml(parts.linkLabel)}</a>
      </p>`
      : '';
  const footer = parts.footer
    ? `      <p class="footer">${escapeHtml(parts.footer)}</p>`
    : '';
  const body = `<div class="email-card">
${BRAND_MARK}
    <h1 class="heading">${escapeHtml(parts.heading)}</h1>
${blocks}
${button}
${footer}
  </div>`;
  const text = [
    parts.heading,
    ...parts.paragraphs,
    parts.link && parts.linkLabel ? `${parts.linkLabel}: ${parts.link}` : undefined,
    parts.footer,
  ]
    .filter((line): line is string => Boolean(line))
    .join('\n\n');
  return { subject: parts.subject, html: emailDocument(body), text };
}
