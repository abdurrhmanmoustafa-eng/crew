import type { Toolkit } from './types.js';

/**
 * Crew's built-in app list: shown when Composio isn't configured, and used for logos when Composio has none.
 * Slugs follow Composio toolkit slugs. Logos live in web/public/apps (supplied PNGs + Simple Icons tiles).
 */
type Entry = Omit<Toolkit, 'connected' | 'managedAuth' | 'noAuth'>;

const P = 'productivity';
const COMM = 'communication';
const DESIGN = 'images & design';
const DEV = 'developer tools';
const SEC = 'security & identity tools';
const CRM = 'crm';
const MKT = 'marketing';
const FIN = 'finance';
const SOCIAL = 'social media';
const DATA = 'analytics';
const SHOP = 'e-commerce';
const SUPPORT = 'customer support';
const FILES = 'file management';
const MEDIA = 'entertainment & media';

const a = (slug: string, name: string, logo: string, description: string, ...categories: string[]): Entry => ({
  slug,
  name,
  logo: `/apps/${logo}`,
  description,
  categories,
});

export const BUILTIN_APPS: Entry[] = [
  // Google Workspace & everyday tools (supplied logos)
  a('gmail', 'Gmail', 'gmail.png', 'Read, search, draft and send email.', P, COMM),
  a('googlecalendar', 'Google Calendar', 'gcal.png', 'See your schedule, find time and create events.', P),
  a('googledocs', 'Google Docs', 'gdocs.png', 'Create and edit documents.', P),
  a('googledrive', 'Google Drive', 'gdrive.png', 'Find, read and organize files.', P, FILES),
  a('googlesheets', 'Google Sheets', 'gsheets.png', 'Read and update spreadsheets.', P, DATA),
  a('slack', 'Slack', 'slack.png', 'Read channels, post messages and reply in threads.', COMM),
  a('notion', 'Notion', 'notion.png', 'Search, read and write pages and databases.', P),
  a('linear', 'Linear', 'linear.png', 'Create and update issues and projects.', DEV, P),
  a('dropbox', 'Dropbox', 'dropbox.png', 'Find, read and share files.', FILES),
  a('canva', 'Canva', 'canva.png', 'Create and export designs.', DESIGN),
  a('youtube', 'YouTube', 'youtube.png', 'Search videos and manage your channel.', MEDIA, SOCIAL),
  a('jira', 'Jira', 'atlassian.png', 'Track issues, sprints and projects.', DEV, P),
  a('plaid', 'Bank accounts', 'plaid.png', 'Read balances and transactions (read-only).', FIN),
  // More Google
  a('googlemeet', 'Google Meet', 'googlemeet.svg', 'Create and join meetings.', COMM),
  a('googleslides', 'Google Slides', 'googleslides.svg', 'Create and edit presentations.', P, DESIGN),
  a('googleforms', 'Google Forms', 'googleforms.svg', 'Build forms and read responses.', P),
  a('google_analytics', 'Google Analytics', 'googleanalytics.svg', 'Report on traffic and conversions.', DATA, MKT),
  a('googleads', 'Google Ads', 'googleads.svg', 'Manage campaigns and read performance.', MKT),
  // Productivity
  a('confluence', 'Confluence', 'confluence.svg', 'Search and write team docs.', P),
  a('trello', 'Trello', 'trello.svg', 'Manage boards, lists and cards.', P),
  a('asana', 'Asana', 'asana.svg', 'Create and track tasks and projects.', P),
  a('clickup', 'ClickUp', 'clickup.svg', 'Manage tasks, docs and goals.', P),
  a('todoist', 'Todoist', 'todoist.svg', 'Add and complete to-dos.', P),
  a('airtable', 'Airtable', 'airtable.svg', 'Read and update bases and records.', P, DATA),
  a('calendly', 'Calendly', 'calendly.svg', 'Share scheduling links and see bookings.', P),
  a('typeform', 'Typeform', 'typeform.svg', 'Create forms and read responses.', P, MKT),
  a('miro', 'Miro', 'miro.svg', 'Work on whiteboards and diagrams.', DESIGN, P),
  a('evernote', 'Evernote', 'evernote.svg', 'Search and write notes.', P),
  a('basecamp', 'Basecamp', 'basecamp.svg', 'Manage projects, to-dos and messages.', P),
  a('loom', 'Loom', 'loom.svg', 'Find and share video messages.', COMM),
  a('zapier', 'Zapier', 'zapier.svg', 'Trigger your existing Zaps.', P, DEV),
  // Communication
  a('zoom', 'Zoom', 'zoom.svg', 'Schedule meetings and read recordings.', COMM),
  a('discord', 'Discord', 'discord.svg', 'Read and post in servers and channels.', COMM),
  a('whatsapp', 'WhatsApp', 'whatsapp.svg', 'Send and read business messages.', COMM),
  a('telegram', 'Telegram', 'telegram.svg', 'Send and read messages with a bot.', COMM),
  // Design
  a('figma', 'Figma', 'figma.svg', 'Read files, comments and components.', DESIGN),
  a('framer', 'Framer', 'framer.svg', 'Manage sites and CMS content.', DESIGN),
  a('webflow', 'Webflow', 'webflow.svg', 'Publish and update site content.', DESIGN, MKT),
  // Developer tools
  a('github', 'GitHub', 'github.svg', 'Work with repos, issues and pull requests.', DEV),
  a('gitlab', 'GitLab', 'gitlab.svg', 'Work with projects, issues and merge requests.', DEV),
  a('bitbucket', 'Bitbucket', 'bitbucket.svg', 'Work with repos and pull requests.', DEV),
  a('sentry', 'Sentry', 'sentry.svg', 'Investigate errors and issues.', DEV),
  a('vercel', 'Vercel', 'vercel.svg', 'Check deployments and projects.', DEV),
  a('netlify', 'Netlify', 'netlify.svg', 'Check deploys and sites.', DEV),
  a('supabase', 'Supabase', 'supabase.svg', 'Query and manage your database.', DEV),
  a('cloudflare', 'Cloudflare', 'cloudflare.svg', 'Manage DNS, Workers and zones.', DEV),
  a('digital_ocean', 'DigitalOcean', 'digitalocean.svg', 'Manage droplets and apps.', DEV),
  a('posthog', 'PostHog', 'posthog.svg', 'Read product analytics and events.', DATA, DEV),
  a('mixpanel', 'Mixpanel', 'mixpanel.svg', 'Analyze product usage.', DATA),
  a('resend', 'Resend', 'resend.svg', 'Send transactional email.', DEV, COMM),
  // Sales, marketing & support
  a('hubspot', 'HubSpot', 'hubspot.svg', 'Manage contacts, deals and companies.', CRM, MKT),
  a('mailchimp', 'Mailchimp', 'mailchimp.svg', 'Manage audiences and campaigns.', MKT),
  a('intercom', 'Intercom', 'intercom.svg', 'Read and reply to conversations.', SUPPORT),
  a('zendesk', 'Zendesk', 'zendesk.svg', 'Work the support queue.', SUPPORT),
  // Commerce & finance
  a('shopify', 'Shopify', 'shopify.svg', 'Manage products, orders and customers.', SHOP),
  a('stripe', 'Stripe', 'stripe.svg', 'Look up payments, customers and invoices.', FIN, SHOP),
  a('quickbooks', 'QuickBooks', 'quickbooks.svg', 'Read invoices, bills and reports.', FIN),
  a('xero', 'Xero', 'xero.svg', 'Read invoices and accounts.', FIN),
  a('gusto', 'Gusto', 'gusto.svg', 'Look up payroll and people.', FIN),
  a('brex', 'Brex', 'brex.svg', 'Review spend and transactions.', FIN),
  a('coinbase', 'Coinbase', 'coinbase.svg', 'Check balances and prices (read-only).', FIN),
  // Social & media
  a('twitter', 'X (Twitter)', 'x.svg', 'Read and draft posts.', SOCIAL),
  a('reddit', 'Reddit', 'reddit.svg', 'Search and read communities.', SOCIAL),
  a('instagram', 'Instagram', 'instagram.svg', 'Manage business posts and insights.', SOCIAL),
  a('facebook', 'Facebook', 'facebook.svg', 'Manage Pages and posts.', SOCIAL),
  a('spotify', 'Spotify', 'spotify.svg', 'Search music and manage playlists.', MEDIA),
  // Files & security
  a('box', 'Box', 'box.svg', 'Find, read and share files.', FILES),
  a('1password', '1Password', '1password.svg', 'Let Bots sign in with your saved logins.', SEC),
  a('bitwarden', 'Bitwarden', 'bitwarden.svg', 'Let Bots sign in with your saved logins.', SEC),
  // Research
  a('perplexityai', 'Perplexity', 'perplexity.svg', 'Run deep web research.', P),
];

const byKey = new Map<string, Entry>();
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
for (const e of BUILTIN_APPS) {
  byKey.set(norm(e.slug), e);
  byKey.set(norm(e.name), e);
}

/** Our bundled logo for an app, matched by slug or name. */
export function builtinLogo(slug: string, name?: string): string | undefined {
  return byKey.get(norm(slug))?.logo ?? (name ? byKey.get(norm(name))?.logo : undefined);
}

export function builtinCatalog(): Omit<Toolkit, 'connected'>[] {
  return BUILTIN_APPS.map((e) => ({ ...e, managedAuth: true, noAuth: false }));
}
