// Generates app logo tiles in web/public/apps/ from Simple Icons (CC0, https://simpleicons.org):
// the official brand mark on its brand color, as a rounded-square SVG.
// Brand logos are trademarks of their owners and are used only to identify the apps Crew connects to.
// Run: node web/scripts/gen-app-logos.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as si from 'simple-icons';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/apps');
fs.mkdirSync(out, { recursive: true });

// file name -> simple-icons slug (only brands without a supplied PNG logo)
const ICONS = {
  github: 'github', gitlab: 'gitlab', bitbucket: 'bitbucket', figma: 'figma', hubspot: 'hubspot', zoom: 'zoom',
  discord: 'discord', trello: 'trello', asana: 'asana', clickup: 'clickup', airtable: 'airtable', shopify: 'shopify',
  stripe: 'stripe', intercom: 'intercom', zendesk: 'zendesk', calendly: 'calendly', typeform: 'typeform',
  mailchimp: 'mailchimp', x: 'x', reddit: 'reddit', whatsapp: 'whatsapp', telegram: 'telegram', box: 'box',
  miro: 'miro', webflow: 'webflow', wordpress: 'wordpress', quickbooks: 'quickbooks', xero: 'xero', sentry: 'sentry',
  vercel: 'vercel', supabase: 'supabase', googleanalytics: 'googleanalytics', googleads: 'googleads',
  todoist: 'todoist', loom: 'loom', spotify: 'spotify', instagram: 'instagram', facebook: 'facebook', tiktok: 'tiktok',
  '1password': '1password', bitwarden: 'bitwarden', perplexity: 'perplexity', posthog: 'posthog', mixpanel: 'mixpanel',
  resend: 'resend', evernote: 'evernote', basecamp: 'basecamp', gusto: 'gusto', brex: 'brex', coinbase: 'coinbase',
  googlemeet: 'googlemeet', googleslides: 'googleslides', googleforms: 'googleforms', framer: 'framer',
  cloudflare: 'cloudflare', netlify: 'netlify', digitalocean: 'digitalocean', zapier: 'zapier', jira: 'jira',
  confluence: 'confluence',
};

const lum = (hex) => {
  const n = parseInt(hex, 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
};

let n = 0;
for (const [file, slug] of Object.entries(ICONS)) {
  const key = 'si' + slug.charAt(0).toUpperCase() + slug.slice(1);
  const icon = si[key];
  if (!icon) { console.warn('missing', slug); continue; }
  const bg = `#${icon.hex}`;
  const fg = lum(icon.hex) > 190 ? '#111111' : '#FFFFFF';
  // Near-black brands get a soft border so the tile reads on dark backgrounds.
  const border = lum(icon.hex) < 40 ? '<rect x="1" y="1" width="62" height="62" rx="14" fill="none" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="2"/>' : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img"><title>${icon.title}</title><rect width="64" height="64" rx="15" fill="${bg}"/>${border}<g transform="translate(16 16) scale(1.3333)"><path fill="${fg}" d="${icon.path}"/></g></svg>\n`;
  fs.writeFileSync(path.join(out, `${file}.svg`), svg);
  n++;
}
console.log(`wrote ${n} logos to ${out}`);
