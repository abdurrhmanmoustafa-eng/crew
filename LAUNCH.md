# Crew launch checklist

Tick items off as they're done (`[ ]` → `[x]`). Roughly in the order they should happen.

## 0. Decide the name
- [ ] Settle the final name ("Crew" is the working name). Do this before buying the domain or listing on the app stores.

## 1. Domain
- [ ] Buy the domain (about $10–15 a year)
- [ ] Point it at the cloud server (step 2)
- [ ] HTTPS turns on automatically through Caddy (already set up in `deploy/`)

## 2. Cloud, AI and voice for everyone
- [ ] Rent a server (Hetzner or DigitalOcean, about $10–25 a month to start; see `DEPLOY.md`)
- [ ] Put Crew's own AI keys on the server (Gemini/Claude, Composio for apps), so users don't need their own
- [ ] Turn on cloud mode (`CREW_CLOUD=1`): sign up, log in, plan limits
- [ ] Set each plan's monthly AI allowance (Pro / Extra / Ultra)
- [ ] Payments: connect Stripe so people can buy Pro $30, Extra $100, Ultra $300
- [ ] Voice for all users: natural call voices from the cloud, counted against each plan
- [ ] Phone app logs in to the cloud (not only pairing with a PC on the same Wi-Fi)
- [ ] Password reset by email
- [ ] Backups and basic monitoring on the server

## 3. Landing page
- [x] Desktop version
- [ ] Phone version: fix the parts that are cut off or don't fit
- [ ] Real download links (Windows, Mac, App Store, Google Play)
- [ ] Privacy policy and terms of service pages (the app stores require these)
- [ ] Contact / support email

## 4. Finish the desktop app
- [ ] Final pass on every screen (light and dark)
- [ ] Sign in to the cloud from the desktop app
- [ ] Windows installer that opens without security warnings (code signing)
- [ ] Automatic updates

## 5. Mac support
- [ ] Build the desktop app for Mac
- [ ] Sign and notarize it with an Apple Developer account (the same $99/year account as the App Store)
- [ ] Test on a real Mac

## 6. Finish the phone app
- [ ] Test on a real phone: voice calls, attachments, notifications
- [ ] Real push notifications (so Bots can reach you when the app is closed)
- [ ] App icon, splash screen and store screenshots
- [ ] Build release versions for iPhone and Android

## 7. App stores
- [ ] Apple Developer Program ($99 a year), then submit to the App Store
- [ ] Google Play developer account ($25 one time), then submit to Google Play
- [ ] Store listings: description, screenshots, privacy details

## 8. Launch video
- [x] First version of the film with sound
- [ ] Add your meeting recordings
- [ ] Final edit and export

## 9. Release Crew 🚀
- [ ] Everything above is ticked
- [ ] Final test: sign up, pay, make a Bot, chat, call, on desktop, web and phone
- [ ] Publish the landing page, the apps and the video
