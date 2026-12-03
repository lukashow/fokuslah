# Success Metrics (KPIs)

The north-star metric is **Daily Active Focus Hours (DAFH)**: more genuinely productive time per active user. All metrics are computed from server-side data (`daily_stats`, `focus_sessions`, `task_blocks`, preferences) as aggregates only; no third-party analytics are used.

| Metric                              | Definition                                                                             | Target                                    | Phase                                 |
| ----------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------- |
| **Daily Active Focus Hours (DAFH)** | Average productive hours per user per day, over users with ≥ 1 session that day        | Increasing month over month               | P1                                    |
| **Session Completion Rate**         | Sessions ending `COMPLETED` without an emergency unlock ÷ sessions started             | > 85%                                     | P1                                    |
| **Productivity Rate Trend**         | Median per-user productivity % (monitored sessions), month vs previous month           | Positive trend for users active ≥ 4 weeks | P1                                    |
| **Goal Achievement Rate**           | Daily goals achieved ÷ user-days with a daily goal                                     | > 60%                                     | P1                                    |
| **Monitored Session Share**         | Sessions with ≥ 1 monitoring component ÷ all sessions                                  | > 50%                                     | P1                                    |
| **Week-4 Retention**                | Users with ≥ 1 session in week 4 after registration ÷ registered users                 | > 40%                                     | P1                                    |
| **Schedule Adherence**              | Task blocks marked `DONE` ÷ task blocks whose time has passed                          | > 70%                                     | P1 (manual blocks), P3 (AI-scheduled) |
| **Deadline Success**                | Planning projects completed on or before their deadline ÷ projects with a passed deadline | > 80%                                     | P3                                    |
| **Enforcement Effectiveness**       | Intercepts per focus hour, month over month                                            | Decreasing per user over time             | P1 web and Android                    |
| **Social Motivation Uplift**        | DAFH of leaderboard opt-in users vs non-opt-in users (same tenure cohort)              | Opt-in ≥ non-opt-in                       | P4                                    |
| **Streak Health**                   | Share of weekly active users with a focus streak ≥ 7 days                              | > 30%                                     | P4                                    |
