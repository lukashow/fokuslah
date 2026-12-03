# User Journey

## Overview

This document defines the end-to-end user journey, from account registration and onboarding to focus session execution and post-session analytics.

The system should guide users through each stage while minimizing unnecessary friction and automating repetitive actions wherever possible.

---

## Step 1 — Account Registration & Authentication

**Objective:** Allow users to securely access the platform.

### User Actions

- Register a new account using email and password.
- Log in using existing credentials.
- Verify email address for first-time registration.
- Review and accept the Terms & Conditions.

### System Behavior

- Validate registration and login credentials.
- Send an email verification link or code.
- Restrict access to protected features until verification is completed.
- Create and initialize the user's account after successful registration.

**Expected Outcome:** User successfully accesses the platform.

---

## Step 2 — Initial Onboarding

**Objective:** Collect essential user information, productivity goals, and device permissions.

### 2.1 User Classification

Ask users to select their primary user category:

- Student.
- Professional.
- Worker.

Use this information for analytics segmentation and future personalization.

### 2.2 Productivity Goal Configuration

Allow users to define their productivity targets:

- Daily productivity time target.
- Weekly productivity time target.
- Monthly productivity time target.

These targets will be used to calculate goal completion and productivity progress.

### 2.3 Weekly Schedule Setup (optional)

Allow users to describe their typical week in a simple weekly grid:

- Available focus time (e.g. weekdays 14:00–18:00, weekends 09:00–12:00).
- Fixed unavailable time such as lectures, sleep, work shifts, and meals.
- Flexible personal time such as "Entertainment, 2 hours, 3 times per week".

Users can skip this step; a default available window is used until they customize it in the calendar.

### 2.4 Device Permissions

Request the necessary permissions for supported monitoring and enforcement features:

- Webcam access.
- Screen capture access.
- Browser extension access (P1): optional at onboarding. For SCREEN, show installation, permission or readiness problems before opening the picker. A disconnected extension pauses the session; offer Resume after reconnection or End session.
- Notification permissions, where applicable.

Explain the purpose of each permission before requesting access.

Allow users to continue with optional monitoring features disabled.

### 2.5 Android App Setup

- Offer the optional Android app for hand detection and app blocking.
- Allow users to skip it and continue onboarding.
- If the user installs it, proceed to Step 2A.

### 2.6 First Focus Session

After completing onboarding:

- Introduce the core focus session workflow.
- Prompt the user to start their first focus session.
- Proceed to the calibration process.

**Expected Outcome:** User profile, productivity goals, and initial device configurations are established.

---

## Step 2A — Android App Setup

**Objective:** Connect the user's Android phone to their account so it can serve as the hand-detection camera and enforce mobile distraction rules.

### 2A.1 Sign In on the Phone

- The user installs the Android app and signs in with their account.
- After sign-in the app registers itself as one of the user's devices; no QR code is needed.
- The desktop shows the phone in the device list.

### 2A.2 Hand Detection Readiness

- Explain that the phone can be used as the camera for hand detection and that camera frames never leave the phone.
- Request camera permission when the user first accepts "Use this phone as hand detection" (Step 3.4).

### 2A.3 Mobile Permissions

Explain Accessibility access for app blocking and Notification access for holding notifications separately. Where the privacy-cleared local insights feature is available, offer **optional** Usage Access: accepting shows suggestions ranked by recent use and simple usage totals on the phone; declining or revoking keeps the manual picker and all baseline companion functions. A suggestion does not select an app on the user's behalf.

### 2A.4 App and Notification Profiles

On Android or Web, create a profile from a preset or from scratch. Choose which apps can open during focus and before the daily goal is met. Set “Allow notifications & sound” separately: a blocked app can notify, or an accessible app can have its notifications held. Calls, alarms and system-critical apps always pass through. The settings explain when Android will redeliver held notifications, without promising immediate release or overriding silent mode.

Optionally link a profile to a session category; otherwise the default applies. Only settings the user saves are synchronized. The Web editor never shows a discovered phone inventory, usage chart or suggestions ranked from the phone's history.

### 2A.5 Setup Completion

- Confirm successful device setup.
- Synchronize relevant user settings.
- Display the connected device status on the desktop.
- Allow users to remove or reconnect their mobile device later.
- If the pickup feature has cleared privacy and runtime review, offer a separate opt-in for one paired phone during desktop focus. Explain what counts and how the user can stop sensing. Pairing does not enable it.
- Offer the optional goal/timer/lock widget and status-refresh tile. Skip both to use the same companion without adding anything to the launcher or Quick Settings.

**Expected Outcome:** The Android phone is linked to the account and ready for hand detection and productivity enforcement.

---

## Step 3 — Pre-Session Calibration & Initialization

**Objective:** Ensure that all selected monitoring components are calibrated and functioning correctly before starting a focus session.

### 3.0 Task Selection

Before configuring monitoring, the user chooses what the session is for:

- Start from a task block in the calendar (the task is pre-selected), or pick a task from the to-do list.
- One task is recommended. The user may select up to 5 tasks; the app explains that proctoring is more accurate with a single task.
- The session name and intended activity are pre-filled from the selected task(s) (and their project and topics) and can be edited.
- Sessions without a task are allowed (a plain Pomodoro timer or free study).

### 3.1 Calibration Requirement Check

Before every monitored session:

- Check whether the user's current calibration profile is available.
- For face and eye monitoring, determine whether the camera has changed since the profile was recorded; if it has, initiate a calibration benchmark.
- For hand monitoring (Android phone camera), use the chosen phone profile directly; the first seconds of monitored work check that the phone can see the hands.

### 3.2 Calibration Benchmark

- Ask the user to simulate normal working behavior.
- Display live monitoring results.
- Evaluate whether the existing calibration is sufficiently accurate.
- Prompt the user to recalibrate if accuracy is insufficient.

### 3.3 Monitoring Configuration

Allow users to select which monitoring components will be enabled for the session:

- Face detection.
- Eye attention detection.
- Hand activity detection (requires the Android app; see Step 2A).
- Screen content monitoring.
- Mobile device presence monitoring.

Only perform calibration for selected monitoring components.

### 3.4 Individual Calibration Procedures

#### A. Face Calibration

**Objective:** Establish the acceptable head-position range.

- Ask the user to maintain a forward-facing gaze.
- Instruct the user to move their head to:
  - Leftmost position.
  - Rightmost position.
  - Topmost position.
  - Bottommost position.
- Record the valid head-position boundaries.

#### B. Eye Calibration

**Objective:** Establish the acceptable gaze range.

- Ask the user to keep their head facing forward.
- Instruct the user to move their eyes toward:
  - Top-left.
  - Bottom-left.
  - Top-right.
  - Bottom-right.
- Record the four-point gaze calibration.

#### C. Hand Calibration

**Objective:** Identify common working and non-working hand states. Hands are watched by the Android phone, never by the webcam.

To connect the phone:

- The user chooses "Use phone camera" on the web.
- Each of the user's signed-in Android phones shows "Use this phone as hand detection"; the first phone that accepts becomes the camera, and the prompt disappears on the others.
- If no phone accepts in time, the web offers to ask again or to continue without hand detection.

On the phone, ask the user to:

- Hold their hands completely still.
- Then work normally, such as typing or writing.

Record the still and working motion levels. Holding a phone needs no calibration step; it is detected directly.

Calibration choices on the web:

- Offer the saved phone calibration profiles (the default is preselected), recalibration of one of them, or calibration on the phone now.
- A new phone calibration can be used for this session without saving; afterwards, offer to save it under a name for reuse.

#### D. Mobile Device Calibration

**Objective:** Verify mobile device presence and connectivity.

- Check whether the signed-in Android phone is connected.
- Allow users to toggle mobile presence detection.
- Verify that the device can communicate with the desktop session.

### 3.5 Calibration Completion

- Validate the calibration results.
- Display the calibration status for each selected monitoring component.
- Allow users to retry unsuccessful calibration procedures.
- Save successful calibration results to the selected profile.

### 3.6 Session Confirmation

After calibration:

- Display the session configuration and selected monitoring components.
- Ask the user to confirm whether they are ready to start.
- If confirmed, initiate a 10-second countdown.
- Start the configured Pomodoro focus timer after the countdown.

### 3.7 Mobile Lockdown Initialization

When mobile enforcement is enabled:

- Automatically activate mobile lockdown at the beginning of the focus session.
- Verify whether lockdown was successfully activated.
- If automatic activation fails:
  - Display a warning on the desktop.
  - Prompt the user to scan the displayed QR code using the mobile application.
  - Allow manual lockdown activation.
- Clearly indicate whether mobile lockdown is active.

**Expected Outcome:** Monitoring components are initialized, calibration is completed, and the focus session begins successfully.

---

## Step 4 — Active Focus Session & Lockdown

**Objective:** Maintain user accountability throughout the focus session while handling interruptions and attention violations.

### 4.1 Normal Focus State

While the user is actively focusing:

- Run the Pomodoro timer.
- Monitor the selected attention and activity signals.
- Analyze screen content if enabled.
- Enforce configured website and application restrictions.
- Record focus duration and monitoring events.

### 4.2 User Pauses the Session

When the user manually pauses the focus session:

- Pause the Pomodoro timer.
- Suspend active focus monitoring where appropriate.
- Maintain mobile lockdown unless the user explicitly requests temporary unlocking.
- Provide an optional temporary unlock button.

**Temporary Unlock Behavior:**

- Allow the user to temporarily unlock restricted mobile applications.
- Automatically reactivate lockdown when the user resumes the focus session.
- Verify lockdown status after reactivation.

### 4.3 User Stops the Session

When the user terminates the focus session:

- Stop the Pomodoro timer.
- Terminate active monitoring.
- Release website and application restrictions.
- Unlock the paired mobile device.
- Save the session records.
- Proceed to post-session analytics.

### 4.4 Attention Violation Detected

When the monitoring system detects potential lack of attention:

- Record the detected event and its duration.
- Identify the potential distraction source, if available.
- Trigger the configured reminder mechanism.

**Reminder Mechanisms:**

- Audio chime.
- On-screen notification.
- Visual prompt.
- Other user-configured alerts.

### 4.5 Attention Recovery

- Temporarily pause the focus timer when an attention violation requires acknowledgment.
- Prompt the user to regain focus.
- Wait for the user to acknowledge the reminder or satisfy the configured recovery condition.
- Resume the timer and monitoring after successful recovery.
- Record the interruption and recovery duration.

### 4.6 Session Task Panel

During the session, a side panel shows:

- The selected task(s), with the current task highlighted. With several tasks, the user switches the current task; focus time is attributed to the current task.
- The next subtasks of the same project (Phase 3).
- The user's to-do list (due today, overdue, and top undated items).
- A quick-add field for custom to-do items; added items are kept in the to-do list and linked to the session.

Users can check items off without leaving the session. Completing the current task prompts the user to pick the next one; the session continues.

**Expected Outcome:** The system maintains accountability, records interruptions, and helps users return to their intended activities.

---

## Step 5 — Post-Session Summary & Analytics

**Objective:** Provide immediate feedback on the user's actual productivity and progress toward their goals.

### 5.1 Session Summary

Display the following metrics:

- Total session duration.
- Total scheduled focus time.
- Actual productive time.
- Total distraction or interruption duration.
- Productivity percentage.
- Number of attention violations.
- Number of successful attention recoveries.

### 5.2 Productivity Calculation

Calculate the productivity percentage using:

`Productivity Percentage = (Actual Productive Time / Total Focus Time) × 100`

Ensure that paused periods and scheduled breaks are handled consistently according to the platform's productivity calculation rules.

### 5.3 Goal Progress

Display progress toward:

- Daily productivity target.
- Weekly productivity target.
- Monthly productivity target.

For each target:

- Show completed productivity time.
- Show target productivity time.
- Display completion percentage.
- Indicate whether the user is currently on track to achieve the target.

### 5.4 Session Insights

Provide relevant insights where sufficient data is available:

- Most frequent distraction sources.
- Average time before the first distraction.
- Periods with the highest and lowest focus.
- Changes in productivity compared with previous sessions.
- Suggestions for improving future focus sessions.

### 5.5 Next Actions

Allow users to:

- Start another focus session.
- Review detailed analytics.
- Update productivity goals.
- Adjust monitoring preferences.
- Return to the dashboard.

**Expected Outcome:** User understands their session performance and can make informed decisions to improve future productivity.

---

## Step 6 — Planning a Project (Phase 3)

**Objective:** Turn a large piece of work into scheduled focus blocks that finish before the deadline.

**Optional Phase 3 calendar setup:** From the calendar, select a timetable file and term. Compare the proposed fixed blocks and individual events against existing commitments; check time zones, holidays, moved classes, duplicates and skipped entries. Select which rows to save. Cancelling leaves the calendar unchanged. If the calendar changed since preview, review the affected conflicts again.

### 6.1 Submit the Planning Task

- Enter title, type, description, importance, optional start date and deadline (date only). This creates a root task in the unified task hierarchy.
- Attach PDF, DOCX, Markdown, plain text or a PNG/JPEG photo of a printed brief. Scanned pages are processed on Fokuslah!’s server. Photos do not go to the planning model.

### 6.2 AI Analysis

- The AI reads the description and extracted text, shows evidence for a detected deadline, and proposes subtasks and optional stages. If a scan is still processing, retry later; if it is unreadable, replace it, paste text or explicitly continue without it.
- If no deadline is found, the system suggests one based on the estimated work and the user's available focus time.

### 6.3 Review

- The user confirms or edits the deadline.
- The user edits, reorders, removes, or adds subtasks and stages, then accepts. Stage dates are optional and must precede the final deadline; the AI cannot commit its own suggestions.

### 6.4 Scheduling

- Subtasks are spread across the period up to the deadline as task blocks in the calendar, within available focus time and around fixed, busy, and flexible time.
- Preview shows any stage that cannot finish by its target, the minutes that do not fit and ways to adjust the plan. The scheduler does not silently schedule late or move protected blocks.

### 6.5 Execution & Re-balancing

- The user starts focus sessions from task blocks; the task is pre-selected.
- The task list and session panel group the same tasks by project and stage. Dated stages appear in all three calendar views without taking up time.
- Missed blocks, completed subtasks, stage edits and calendar changes rebalance remaining work. A nearer stage target can outrank a competing project's final deadline; user, locked and other protected blocks stay in place.
- The user receives reminders before the deadline and sees progress (subtasks done, focus time vs estimate, on track or behind).

**Expected Outcome:** The user knows exactly what to work on each day to finish the project on time.

---

## User Journey Completion Criteria

A successful end-to-end journey should satisfy the following conditions:

1. User can register, authenticate, and complete onboarding.
2. User can configure productivity goals and device permissions.
3. User can optionally set up the Android app for hand detection and app blocking.
4. User can configure and complete monitoring calibration.
5. User can start, pause, resume, and stop focus sessions.
6. System can detect and record configured attention violations.
7. System can enforce and release configured restrictions.
8. User receives an understandable post-session productivity report.
9. Productivity records contribute to daily, weekly, and monthly goal tracking.
10. User can describe their week in the calendar and reserve focus time for tasks.
11. User can run a session for a selected task and manage to-dos from the session task panel.
12. (Phase 3) User can submit a planning task and receive a confirmed deadline and a scheduled breakdown in the calendar.
