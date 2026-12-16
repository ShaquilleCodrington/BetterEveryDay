# BetterEveryDay

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE) [![Website](https://img.shields.io/badge/web-bettereveryday.study-black)](https://bettereveryday.study/)

**Make becoming better every day feel easier than it did yesterday.**

BetterEveryDay is a free, open-source productivity ecosystem designed to help students and young professionals organize their work, track their progress, pursue their goals, and keep everything moving forward.

Built around the idea that becoming better shouldn't feel like another responsibility to manage, BetterEveryDay brings together the tools, structure, and visibility needed to turn intentions into action, then that action into meaningful progress.

- [BetterEveryDay Website](https://bettereveryday.study/)
- [Latest Release](https://github.com/ShaquilleCodrington/BetterEveryDay/releases)
- [Documentation](https://github.com/ShaquilleCodrington/BetterEveryDay/wiki)

---

## ⬇️ Get Started

BetterEveryDay is currently available in open beta, with a desktop application and an accessible web experience.

**[Try BetterEveryDay Online](https://bettereveryday.study/)**

**[Download the Latest Desktop Release](https://github.com/ShaquilleCodrington/BetterEveryDay/releases)**

### Current Beta

- Windows desktop application
- Downloadable Windows executable installer
- Automatic application updates
- Offline-first experience
- Free during beta
- Active development and ongoing improvements

To install the desktop application, visit the [GitHub Releases](https://github.com/ShaquilleCodrington/BetterEveryDay/releases) page and download the latest Windows installer.

Once installed, the application will notify you when new updates become available.

### Windows Installation Notice

Windows may display a Microsoft Defender SmartScreen warning when installing BetterEveryDay because the installer may not yet have an established signing reputation.

If you downloaded the installer from the official [GitHub Releases](https://github.com/ShaquilleCodrington/BetterEveryDay/releases) page, select **More info**, then **Run anyway**, if prompted.

---

## Our Mission

BetterEveryDay exists to reduce the friction between ideas and action.

Whether you're planning your day, organizing responsibilities, capturing ideas, developing habits, or working toward long-term goals, your productivity environment should make it easier to continue—not harder to manage.

We believe personal progress should be visible, understandable, and sustainable.

Our goal is to build an ecosystem that grows alongside its users, bringing together productivity, continuity, and thoughtful collaboration without sacrificing the simplicity of the experience.

Every release is guided by one principle:

> **Make becoming better every day feel easier than it did yesterday.**

---

## Current Features

BetterEveryDay brings multiple productivity tools together in one connected workspace.

### Organize

- **Dashboard:** A central view of your workspace, responsibilities, activity, and progress.
- **Notebooks:** Capture and organize thoughts, notes, and ideas using flexible blocks.
- **Tasks:** Manage responsibilities, priorities, and connected work.
- **Journeys:** Organize and track progress toward personal goals.
- **Calendar:** Understand upcoming responsibilities and how your work fits into your schedule. Tasks can have a time and repeat (daily, weekdays, weekly, monthly).
- **Reminders:** Set them like an alarm: the words, the time, how often it repeats and its own sound. Make one from a task or straight on the Calendar, or link a reminder you already have. It rings in the app until you stop or snooze it, goes off by the real time (not your computer's clock), and shows what you missed the next time you open the app.
- **Google Calendar:** Connect it in Settings > Notifications and reminders also go on your main Google Calendar, so Google alerts you even when BetterEveryDay is closed. BetterEveryDay only creates, changes and deletes the events it adds.
- **Folders:** Keep your workspace structured and organized.

### Business and Teams

- **Personal and Business modes:** Switch between your own workspace and your business or group.
- **Teams, groups and meetings:** Invite people by @username or email, organize them into teams and tiers, and plan meetings on the shared calendar.
- **Shared pages and tasks:** Share a notebook page or a task with your team or the whole group, view-only or editable. Teammates update its status and checklist, and your own copy follows.

### Focus

- **Congruence:** Dynamic visual environments that respond to your work and activity.
- **Sessions:** Structure focused work and track time spent.
- **Floating Timer:** Keep track of your focus sessions while working.
- **Activity Navigation:** Move between different areas of your workspace without losing your flow.

### Continuity

- **Offline-First:** Access and continue working within your workspace without depending on a constant internet connection.
- **Local and Cloud Continuity:** Maintain application state across supported environments through the storage layer. A completed task stays completed on every device; an older copy can never reopen it.
- **Daily Snapshots:** One saved copy of your data per day. Bring back deleted items, or tasks that were completed and came back open, from Settings > Deleted.

The desktop (Electron) and phone (Capacitor) builds are paused while the web app is the focus. Their code stays in the repository and comes back with the app stores.

---

## Roadmap

BetterEveryDay is continuously evolving. Development focuses on strengthening the current experience while expanding the capabilities of the ecosystem.

### Current Focus

- Beta testing and community feedback.
- User experience refinement.
- Performance, stability, and reliability improvements.
- Continued development of connected productivity workflows.
- Documentation and onboarding improvements.

### Upcoming Development

- Calendar day pages: click a day to open it as a page with hourly time slots, each holding blocks (text, checklists, meetings), with that day's tasks underneath.
- Group calendar events: create an event once in BetterEveryDay and send it, with email reminders, to everyone you list.
- Personal and business budgets side by side, with a combined colour-coded view.
- Expanded calendar and habit capabilities.
- Improved session history.
- Dedicated community feedback board.
- Native mobile application, with reminders that set real alarms on your phone.
- Expanded continuity across supported devices.

### Future Vision

- BetterEveryDay Office.
- Collaboration and shared workspaces.
- Expanded community experiences.
- AI-assisted productivity.
- A more connected productivity ecosystem across devices.

The mobile web experience is already available, with a dedicated native mobile application planned for future development.

---

## Join the Community

BetterEveryDay is growing one improvement, one conversation, and one contribution at a time.

We're building more than a productivity application. We're building an ecosystem shaped by the people who use it.

Have an idea for a feature? Found something that could work better? Want to see something added?

We want to hear from you. Your feedback helps shape what BetterEveryDay becomes.

- [Visit BetterEveryDay](https://bettereveryday.study/)
- [Download the Latest Release](https://github.com/ShaquilleCodrington/BetterEveryDay/releases)
- [Explore the Documentation](https://github.com/ShaquilleCodrington/BetterEveryDay/wiki)
- [Report an Issue or Suggest a Feature](https://github.com/ShaquilleCodrington/BetterEveryDay/issues)

---

## Privacy

Read the [Privacy Policy](https://bettereveryday.study/privacy/). BetterEveryDay's use and transfer of information received from Google APIs adheres to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.

---

## For Developers

```bash
npm install
npm run dev                                         # the app on localhost
npx tsc -b                                          # type check
npx tsx --test tests/tasks/taskLifecycle.test.ts    # task completion and sync rules
npm i --no-save @firebase/rules-unit-testing                                        # once, for the rules tests
npx firebase emulators:exec --only firestore --project demo-bettereveryday "node tests/rules/rules.test.mjs"   # Firestore rules
```

Google Calendar needs `VITE_GOOGLE_CLIENT_ID` (a Web OAuth client with your site and localhost as JavaScript origins). Without it the feature shows as "not set up".

---

## License

BetterEveryDay is open source under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0).

In plain words: you can use, study, change and share the code, including for commercial work. If you change it and run it for other people, including as a website or online service, you must share your changed source code with those users under the same license.

Copyright (C) 2026 Shaquille Codrington.

The name "BetterEveryDay" and its logo are not covered by the license. Forks and copies need their own name and logo. Third-party packages keep their own licenses (mostly MIT, Apache-2.0 and ISC).

Want to contribute? See [CONTRIBUTING.md](CONTRIBUTING.md).

---

**Welcome to BetterEveryDay. We're just getting started.**

*Reduce the friction between ideas and action.*
