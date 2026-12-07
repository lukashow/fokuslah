# Fokuslah!

![Fokuslah! logo](https://github.com/lukashow/fokuslah/blob/master/public/logo.png?raw=true)

**Beat procrastination, catch distractions in real time, and stay genuinely accountable.**

![Fokuslah! cover](https://github.com/lukashow/fokuslah/blob/master/public/cover.jpg?raw=true)

### Try Fokuslah! & Project Links
- **Live Demo:** [fokuslah.lukas.how](https://fokuslah.lukas.how) *(Sign in via Google or GitHub)*
- **Demo Video:** [https://www.youtube.com/watch?v=_DiANt7Ex_A](https://www.youtube.com/watch?v=_DiANt7Ex_A)
- **Submission Artifacts (Research Report, Privacy Agreement & Installers):** [https://drive.google.com/drive/u/1/folders/1iJCJVpI0sfy2nXyGZuSHAT7Vs5sgcvrG](https://drive.google.com/drive/u/1/folders/1iJCJVpI0sfy2nXyGZuSHAT7Vs5sgcvrG)
- **Android App Invitation (invited `hackathon@ilmu.ai`):** [https://play.google.com/apps/internaltest/4701490792329072223](https://play.google.com/apps/internaltest/4701490792329072223)
- **App Link:** [https://play.google.com/store/apps/details?id=com.stuckqueuevalley.fokuslah](https://play.google.com/store/apps/details?id=com.stuckqueuevalley.fokuslah)

*Note: If Google Workspace blocks login on your organization account, please use a standard `@gmail.com` account. Occasionally the app link may not work in mobile. Try access the link with web browser and choose "Install on another devices"*

---

### The Story & The Problem
In a world engineered for short-form dopamine, traditional Pomodoro timers fail because they rely purely on willpower. Once willpower fades, nothing stops you from grabbing your phone or opening another tab.

This problem is personal for us. While building our public project, *LifeForge*, my friends Amelia and Melvin (collaborators of six years) and I kept losing momentum to multiplayer Tetris. **We used this hackathon to build the tool we wished existed, for ourselves to fight distraction and demotivation.**

---

### How We Designed It
Before coding, we observed our real-world distraction habits and identified three core failures:
1. **Walking away from the desk** to lie down when tired.
2. **Checking notifications** and falling into doomscrolling loops.
3. **Drifting into trivial side tasks** instead of our main goal.

To counter all three, **Fokuslah!** locks in your environment across every screen:
- **AI Webcam & Screen Proctoring:** Local face tracking detects when you leave your desk, paired with real-time browser screen monitoring.
- **Cross-Platform Distraction Blocking:** A browser extension intercepts distracting sites (like YouTube), while our Android app locks mobile apps until daily focus goals are met.
- **Honest Session Timeline:** Logs every distraction attempt on your timeline so you stay accountable to your actual work time.
- **Immersive Focus Workspace:** Customizable ambient backgrounds paired with live session tracking and inline task checklists.
- **AI Habit Builder & Weekly Planner:** Breaks high-level goals into daily habits with streak tracking and drag-and-drop weekly scheduling.
- **Productivity Analytics:** Tracks your productive ratio, peak focus hours, and distraction trends.

---

### How We Built It
- **End-to-End TypeScript (`Next.js 16` + `NestJS 11`):** Running frontend (React 19, Tailwind CSS 4) and backend (Socket.IO, Zod 4) in strict TypeScript provides end-to-end type safety and an agent-friendly codebase.
- **Data Layer (`PostgreSQL 16` + `Drizzle ORM` + `Redis 7`):** Chosen for stability and predictable schema migrations.
- **Native Mobile & Extensions (`Kotlin 2` + `WXT`):** Built the Android companion app with Jetpack Compose for low-overhead blocking, and used WXT to ship one Manifest V3 extension across Chrome and Firefox.
- **Smart CI/CD (`GitHub Actions` + `Docker` + `Turborepo`):** Compiling all targets (web, API, APK, extensions, DB) took **800 seconds**, so we wrote a selective deployment script that detects and ships only changed workspaces.
- **100% Agentic Development Workflow:** Built entirely via agentic engineering (see `AGENTS.md` in our repo), letting us focus human effort on architecture, code review, and testing.

---

### Challenges We Ran Into
- **Taming Our First Monorepo:** To keep separate packages from drifting in design, we standardized internal `@fokuslah/*` workspaces and shared TypeScript contracts.
- **Managing Agent Context Windows:** Full-stack monorepos quickly exhaust AI context. By having agents log progress incrementally in atomic steps, multiple agents worked concurrently across packages without collisions—letting us ship a full MVP in six days.

---

### What's Next for Fokuslah!
Six days built the foundation (full roadmap in `docs/`). Next up:
- **Multiplayer Co-Working Rooms** with live video calls
- **Gamified Accountability** with achievements and leaderboards
- **AI-Assisted Study Tools** to create a complete, sticky productivity ecosystem
