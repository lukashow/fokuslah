# Product Scope

## Overview

A personal focus accountability and productivity platform designed to help individual students and professionals improve their actual productivity through focus sessions, attention monitoring, distraction tracking, calendar-based time planning, analytics, AI-powered task planning, and motivating social features (leaderboards, study rooms, achievements).

The product targets **individual users**. It has no team, workspace, or organization features; social features exist to motivate individuals.

The product will be developed incrementally across six phases.

---

## Phase 1 — MVP: Core Focus Accountability Platform

**Objective:** Build the core productivity platform with focus tracking, attention monitoring, and productivity analytics.

### 1. User Management & Preferences

Web onboarding includes an optional step for copying suggested website blocks and confirming Android blocking timing (CR-0052).

- CR-0046 retires email/password registration. Google and GitHub remain registration options through the Web broker; an existing account can use email and its reusable sign-in token on Web and Extension. Existing password sign-in remains during the transition. CR-0025 introduced the default-off Firebase Web broker; CR-0046 retains Google/GitHub and sign-in for existing password credentials. Verified returning Web users sign in from either auth entry point. Under CR-0031, new Firebase Web users verify their provider identity first, then enter their display name and accept current Terms before Fokuslah! creates an account. Existing CR-0030 users with a pending name keep their resumable onboarding step.
- Web users may prove their original sign-in and explicitly link Google or GitHub to the same account (CR-0033 as amended by CR-0046). Legacy accounts and admins qualify on the same terms. Same-email matching alone never authorizes a link. Linked legacy credentials remain usable in the extension and Android; those clients do not gain Firebase-native sign-in.
- Web Settings includes a private Account page for profile details, sign-in methods, and Privacy & Data (CR-0034). Private profile photos and manually chosen profile status belong to Account only (CR-0035).
- Email verification and account authentication.
- Password recovery and reset.
- Daily, weekly, and monthly productivity time goals.
- Notifications when productivity goals are achieved.
- User preferences:
  - Notification type and volume.
  - UI theme.
  - Language.
  - Other relevant application settings.

### 2. Productivity Utilities

Provide commonly used productivity tools:

- **To-do List:** Create, update, organize, and track tasks with optional subtasks at any depth; every task (parent or subtask) may carry its own due date, and a parent's due date acts as the main deadline for its subtasks.
- **Music Player:** Play background music during productivity sessions.
- **Background Customization:** Set static backgrounds or animations.
- **Pomodoro Timer:** Manage focus and break intervals.
- **Calendar:** Day, week, and month views of events, countdowns, and time planning (see §2.1).
- **Habit Tracker:** Track recurring habits with daily, weekly or monthly targets, time-of-day or interval reminders, and a GitHub-style streak wall.
- **Hydration Tracking:** Record water intake through a preset water habit; its reminders and daily totals are shown alongside other habits.

### 2.1 Calendar & Time Planning

The calendar is where users describe their week and plan focus time.

- **Views:** day, week, and month.
- **Available focus time:** recurring weekly windows when the user can focus (e.g. weekdays 14:00–18:00), optionally marked as preferred.
- **Fixed unavailable time:** recurring commitments that block focus time (e.g. lectures, sleep, work shifts, meals, commuting), with optional start/end dates (e.g. one semester). Times may cross midnight (e.g. sleep 23:30–07:00).
- **Flexible time:** personal time with a fixed duration and frequency but no fixed slot (e.g. "Entertainment, 2 hours, 3 times per week, evenings"). Users can drag each occurrence into the week; occurrences that are not placed are placed automatically in free time and can move when the schedule changes.
- **Events & countdowns:** one-off events (busy or not) and countdowns to important dates.
- **Task blocks:** users drag to-do items onto the calendar to reserve focus time for them, and can start a focus session directly from a task block.
- Completed focus sessions are shown on the calendar for review.

### 3. Pomodoro Focus Sessions

The active-session preparation wait may be skipped after setup, and the scene picker can shuffle to another first-party background (CR-0052).

Allow users to create and manage structured productivity sessions.

**Core Requirements:**

- Start, pause, resume, and end focus sessions.
- Configure custom focus and break durations.
- Support common Pomodoro configurations (e.g., 25/5, 50/10, and long breaks).
- Skip breaks when desired.
- Extend the current focus period without restarting the session.
- Assign a custom session name (e.g., `DSA Chapter 5`, `Client Project X`).
- Select the task the session is for (recommended: exactly one task). Optionally select several tasks (up to 5, not recommended) and switch the "current" task during the session; focus time is attributed to the current task.
- Proctoring (attention and screen monitoring) evaluates relevance against the selected task(s).
- Show a session task panel with the selected task(s), the next subtasks of the same project, and the user's to-do list; allow quick-adding custom to-do items during the session (they are kept in the to-do list) and checking items off.
- Show habits that are due during the session and allow checking them off without leaving the session.
- Categorize sessions:
  - Study.
  - Work.
  - Personal Projects.
- Record session duration and productivity metrics.

### 4. Attention & Physical Activity Monitoring

**Objective:** Estimate whether users are actively engaged in their intended productivity activities.

Use camera-based monitoring to detect relevant user presence, attention, and physical activity signals.

**Supported Monitoring Inputs:**

- Desktop or laptop webcam, for face, head and eye attention.
- An Android phone running the Fokuslah! Android app (§7), for hand activity and a phone held in the hand. When the user chooses the phone camera on the web, the signed-in app offers "Use this phone as hand detection"; hand detection runs entirely on the phone.
- A phone camera through a web browser or PWA is a backup plan only and is not built in Phase 1.

**Detection Capabilities:**

- Face presence: Determine whether the user's face is visible (webcam).
- Head position: Determine whether the user's head is within the calibrated working range (webcam).
- Eye attention: Estimate whether the user's gaze is within the calibrated attention range (webcam).
- Hand activity: Detect relevant hand movement associated with typing, writing, or other working activities (Android phone camera).

**Attention Violation Handling:**

When potential distractions or lack of attention are detected:

- Record the duration of the detected inactivity or attention violation.
- Temporarily pause the focus timer when configured.
- Play an alert sound or chime.
- Display an on-screen reminder to regain focus.
- Record distraction events for subsequent analytics.

**User Calibration:**

Before starting a monitored session, allow users to calibrate their physical working environment.

Calibration should include:

- Eye calibration using four reference points to establish the valid gaze range.
- Head calibration to establish acceptable head movement boundaries.
- Hand calibration on the Android phone in two short steps: hands still, then normal work (typing or writing).
- Support multiple saved calibration profiles for different devices or working environments: webcam profiles for face, head and eyes, and phone-camera hand profiles that can be named and reused across sessions.
- Allow users to select or recalibrate profiles before starting a session.

### 5. Screen Content Monitoring

**Objective:** Evaluate whether users are interacting with content relevant to their intended tasks.

**Session Configuration:**

- Allow users to define their intended activity before starting a session.
- Examples:
  - Coding.
  - Studying Binary Search Trees.
  - Creating a Google Slides presentation.
- Allow users to configure distracting websites or applications.
- Provide predefined distraction categories and website presets (e.g., YouTube and gaming websites).

**Monitoring Requirements:**

- Observe the explicitly shared surface only during eligible SCREEN focus intervals. In bound mode suppress sampling and upload on sensitive/private pages or unknown browser eligibility; only the separately consented browser-only path can use the BR-SCR-17 exception; this is not a violation.
- Analyze captured content to determine its relevance to the intended activity.
- Generate a screen-content compliance score or classification.
- Identify potentially unrelated or distracting content.
- For extension-bound v1, use a model-free change trigger only after privacy and quality review; otherwise use heartbeat-only. Semantic SigLIP remains localhost-only. Summary rows explain discrete model verdicts, not continuous focus. Only the server-configured provider classifies a fresh frame. A heartbeat bounds staleness, and a second fresh check can confirm distraction.

### 5.1 Desktop browser companion (Chrome and Firefox)

Website blocking and screen monitoring ship together. Separately opted-in users may share redacted, request-only context on supported sites and enable dismissible in-page nudges on distracting tabs. Neither is required to use SCREEN or blocking. Users can configure domain blocklists, allowlists and presets for Focus Mode (active session) and Daily Accountability Mode (until the daily productivity goal is met). Browser Focus Mode and Daily Accountability apply automatically when browser enforcement is enabled, under their existing timing and goal rules (CR-0051). Actual blocking still requires the extension and its permissions, and installing the extension does not itself authorize monitoring.

The browser popup is a launcher and connection indicator, not a second focus dashboard. Manage sessions and view daily progress on the web at `/focus`; manage blocking rules, enrichment and nudge preferences at `/settings/blocking`. Browser permission grants and installation-local private-site exclusions stay in the extension. The verified blocked page keeps its emergency unlock.

Desktop SCREEN offers recommended extension-bound monitoring or, only without a binding, explicit browser-only monitoring of a user-selected share. The latter lacks deterministic private-page suppression, site detection and blocking; it requires a working local sensitive-screen filter. Both modes offer one-click Privacy Pause. If the bound installation disconnects, the timer pauses without a distraction penalty; the user can resume the same session after reconnecting. Timer-only and camera-only sessions remain available without the extension.

### 6. Productivity Analytics

**Objective:** Help users understand their actual productivity and identify patterns that affect focus.

**Core Metrics:**

- Real productivity time versus total Pomodoro focus time.
- Productivity percentage per session.
- Daily and weekly productivity trends.
- Improvements in actual productivity over time.
- Best and worst productivity hours.
- Average time before the first distraction occurs.
- Frequency and duration of attention violations.
- Sources and categories of distractions across sessions.

**Analytics Presentation:**

- Provide session-level productivity summaries.
- Provide daily and weekly performance reports.
- Visualize productivity trends.
- Highlight recurring distraction patterns.
- Compare actual productivity against user-defined goals.

### 7. Android Companion App

Develop an Android companion application that is a camera for hand detection and enforces productivity restrictions on the phone. The user signs in on the phone; the app then registers itself as one of the user's devices. Sessions are still hosted by the web app.

**Hand Detection Companion:**

- When the user chooses the phone camera while preparing a session on the web, the signed-in app shows "Use this phone as hand detection"; the first phone that accepts becomes the session's camera.
- The phone computes hand activity and detects a held phone on the device; camera frames never leave the phone.
- Hand calibration runs on the phone and can be saved as a named phone profile on the web.

- **App access:** Create profiles from presets or from scratch on Android or Web. Link them to Study, Work or Personal Project, or use the default. Focus and daily-goal app access remain separate; system-critical apps are always accessible.
- **Notifications:** During focus lock, hold eligible notifications for automatic Android redelivery rather than cancel them. Users choose “Allow notifications & sound” independently of whether an app may open. System-critical apps, calls and alarms pass through. No post-session count or summary. Ship only with a tested, disclosed maximum redelivery lag.
- **Optional local insights:** With separate Usage Access, use recent app usage to suggest apps during setup and show simple totals on the phone. Without access, the user chooses apps manually; no usage history is sent to Fokuslah!. This is not native platform analytics.
- **Optional pickup detection:** A confirmed pickup on the bound phone during desktop focus can count as a real distraction without a camera. A break, pause or allowed app does not start a pickup violation. Local usage processing and pickup detection each need a documented review against unchanged PRV-05; defer any slice that does not pass.
- **Optional surfaces:** Users may add a home-screen widget for goal progress, timer and lock status, and a Quick Settings tile to refresh status. Omitting or removing both changes nothing about pairing, enforcement or the session.

Application blocking and notification management ship in Phase 1 behind their own release flag, separate from browser blocking.

---

## Phase 2 — Android P2 Extras

The camera companion, app blocking and notification management ship in Phase 1 (§7). Phase 2 adds the optional, privacy-gated Android extras on top of that companion:

- **App profiles:** shared Android/Web profiles with category mappings and a default fallback, so session categories can select a policy.
- **Local usage insights:** with separate Usage Access, suggest apps during setup and show simple totals on the phone; nothing is sent to Fokuslah!.
- **Pickup detection:** a confirmed pickup on the bound phone can count as a real distraction without a camera, after its own PRV-05 review.
- **Optional surfaces:** a home-screen widget for goal, timer and lock state, plus a Quick Settings tile that refreshes status.

These ship in M14 after Phase 1 (CR-0014).

---

## Phase 3 — AI Planner on the Task Hierarchy

**Objective:** Let users hand over a large piece of work and get a realistic, calendar-based plan to finish it before its deadline. (CR-0020: the planner operates on the unified task hierarchy — there is no separate "large task" entity; a root task with subtasks is the project.)

### 1. Planning Tasks

Users submit a **root task** — for example "OOP Assignment 1", an exam, a project, or a work deliverable — with:

- Title, type (exam, assignment, project, work, other), description, and importance.
- Assignment briefs, syllabi or notes as PDF, DOCX, Markdown or plain text, including scanned PDFs and explicitly uploaded PNG/JPEG photos of printed pages. Fokuslah! extracts text on its own server. Only the extracted text, not the photos or rendered pages, goes to the configured planning model with the task inputs.
- An optional due date (the project's deadline, date-only) and optional start date.

### 2. Deadline Detection

- The AI reads the description and extracted text to find the deadline and shows the quoted source text.
- If no deadline is found, the system suggests one: the earliest date by which the estimated work fits into the user's available focus time with a safety buffer.
- The user always confirms or edits the deadline before anything is scheduled.

### 3. AI Breakdown

- The AI breaks the planning task into small, measurable items that become **subtasks** with time estimates, order, and priority.
- The user reviews, edits, reorders, deletes, or adds subtasks before accepting. Accepted subtasks are normal to-do items.
- Users may divide the work into ordered milestones: intermediate **stage tasks** within the project, each with an optional target due date before the final deadline. AI suggestions for stages, targets or membership are drafts until the user accepts them. Tasks stay grouped by project and stage in both the to-do list and session panel.

### 4. Automatic Scheduling

- The scheduler spreads accepted work across the available time before its deadline, respecting stage order, stage targets, daily load and the final deadline buffer. When projects compete for time during rebalance, the earliest effective deadline among their next eligible stages takes priority. Projects without milestones retain their final deadline.
- Scheduled subtasks appear as task blocks in the calendar; users can drag, resize, or lock them.
- When the plan is not feasible, the user gets clear warnings and suggestions (add available time, move the deadline, reduce scope, or reduce flexible time).
- Missed blocks and changes (new commitments, completed subtasks, edited estimates) automatically re-balance the remaining work, never moving blocks the user locked.
- Dated stage tasks appear as markers in day, week and month views; they do not reserve time. Users still receive final-deadline reminders and see progress against the plan.

### 5. Timetable File Import

In Phase 3 only, users may import a local `.ics` timetable. They choose a term and preview each row, its effect on free time, duplicates and conflicts before saving. A weekly class becomes a fixed block only if that preserves every date; otherwise supported occurrences become individual events, at their actual dates, omitting cancelled occurrences. Unsupported entries are flagged. This is a one-time file import, not a calendar subscription or account connection. Import, OCR and milestones ship together; the MVP calendar is unchanged.

---

## Phase 4 — Multiplayer & Social Productivity

**Objective:** Motivate individuals to accumulate more focus time through social accountability: seeing others focus, healthy competition on leaderboards, and rewards for consistency. These features are opt-in and are not team or organization features.

### 1. Virtual Study Rooms

- Allow users to join shared study sessions.
- Support video calling between participants.
- Display other participants while studying.
- Encourage accountability through shared focus sessions.

### 2. Leaderboards

- Rank users based on configurable productivity metrics (productive time, productivity rate, completed sessions, streaks).
- Support daily, weekly, and overall rankings, globally and within study rooms.
- Participation is opt-in under a public display name; only monitored sessions count, so rankings reflect real focus.
- Encourage healthy productivity competition.

### 3. Achievements & Rewards

- Award achievements for productivity milestones.
- Track personal records and accomplishments.
- Introduce streak-based rewards.
- Encourage consistent productivity habits.

---

## Phase 5 — Full Native Android Application

**Objective:** Deliver a standalone Android application with the core functionality of the platform.

**Requirements:**

- Implement the existing productivity and accountability features natively.
- Support focus sessions, productivity tracking, analytics, and enforcement.
- Integrate Android application blocking and notification management.
- Support the calendar, AI planner, and multiplayer features where applicable.

**Limitation:**

- Screen content monitoring and continuous screen scanning will not be supported in the native Android application.

---

## Phase 6 — To Be Defined

**Objective:** Reserved for future product expansion.

Potential scope and features will be determined based on:

- User feedback.
- Product adoption and retention.
- Technical feasibility.
- Performance and scalability requirements.
- New productivity and AI capabilities.

---

## Product-Wide Requirements

The following principles should apply across all development phases:

1. **Privacy:** Camera, screen, and behavioral monitoring must be transparent, permission-based, and configurable by users.
2. **Accuracy:** Attention monitoring should distinguish between genuine distraction and legitimate working behaviors.
3. **Configurability:** Users should be able to customize productivity rules, monitoring sensitivity, and enforcement behavior.
4. **Reliability:** Focus timers and productivity records should remain consistent across sessions and supported devices.
5. **Extensibility:** Architecture should support future AI integrations, additional platforms, and new productivity features.
6. **User Control:** Users should retain control over their schedules, tasks, calibration profiles, and productivity settings.
7. **Data Security:** Sensitive camera and screen data should be minimized, securely processed, and retained only when necessary.
8. **No Third-Party Client Requests:** Client apps load all assets (icons, fonts, models, media) from Fokuslah! itself. Exceptions are user-selected YouTube backgrounds and the feature-gated Firebase auth surfaces approved by CR-0025 and the exact localized email action document approved by CR-0029; see PRV-09.
9. **Individual Focus:** The product serves individual users; social features are opt-in motivation tools, not team management.
