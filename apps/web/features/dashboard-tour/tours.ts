import { APP_ROUTES } from '@fokuslah/shared';
import type { GuidedTourStep } from './guided-tour';

const nav: GuidedTourStep = {
  id: 'nav',
  selector: '[data-tour="nav"]',
  titleKey: 'nav.title',
  bodyKey: 'nav.body',
};

const tab = (id: string): GuidedTourStep => ({
  id,
  selector: '[data-tour="main"]',
  titleKey: `tabs.${id}.title`,
  bodyKey: `tabs.${id}.body`,
});

export interface TabTour {
  id: string;
  steps: readonly GuidedTourStep[];
}

/**
 * One short tour per tab, excluding Settings. The dashboard keeps its richer
 * four-step walkthrough; every other tab introduces its main workspace.
 */
export const TAB_TOURS: Record<string, TabTour> = {
  [APP_ROUTES.DASHBOARD]: {
    id: 'dashboard',
    steps: [
      nav,
      {
        id: 'quick-focus',
        selector: '[data-tour="quick-focus"]',
        titleKey: 'dashboard.quickFocus.title',
        bodyKey: 'dashboard.quickFocus.body',
      },
      {
        id: 'summary',
        selector: '[data-tour="summary"]',
        titleKey: 'dashboard.summary.title',
        bodyKey: 'dashboard.summary.body',
      },
      {
        id: 'plan',
        selector: '[data-tour="plan"]',
        titleKey: 'dashboard.plan.title',
        bodyKey: 'dashboard.plan.body',
      },
    ],
  },
  [APP_ROUTES.FOCUS]: { id: 'focus', steps: [nav, tab('focus')] },
  [APP_ROUTES.TASKS]: { id: 'tasks', steps: [nav, tab('tasks')] },
  [APP_ROUTES.HABITS]: { id: 'habits', steps: [nav, tab('habits')] },
  [APP_ROUTES.CALENDAR]: { id: 'calendar', steps: [nav, tab('calendar')] },
  [APP_ROUTES.ANALYTICS]: { id: 'analytics', steps: [nav, tab('analytics')] },
  [APP_ROUTES.HISTORY]: { id: 'history', steps: [nav, tab('history')] },
};
