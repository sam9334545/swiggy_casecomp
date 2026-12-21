/**
 * Pure linear tour logic & smart placement math for the CampusBite Guardian Agent.
 * Always starts on Student Profile, walks through every Student feature first
 * (Home -> CampusSlot -> Orders -> Meal Pass -> Meal Calendar -> Tiffin Wala ->
 * Tiffin Calendar -> TiffinLoop), and then Partner Kitchen -> Tiffin Uncle -> Ops.
 */
export type GuardianMood = 'wave' | 'point' | 'cheer';
export type GuardianMode = 'ask' | 'on' | 'off';
export type TourRoleKey = 'student' | 'restaurant' | 'tiffin' | 'operations';

export interface TourNavAction {
  label: string;
  to: string;
  switchRole?: TourRoleKey;
}

export interface GuardianDoneOverride {
  event: string;
  title: string;
  text: string;
  pointerLabel?: string;
  targets?: string[];
}

export interface GuardianScene {
  id: string;
  targets: string[];
  pointerLabel?: string;
  targetLabels?: Record<string, string>;
  title: string;
  text: string;
  mood: GuardianMood;
  step: number;
  total: number;
  lines?: string[];
  stay?: boolean;
  prev?: TourNavAction;
  next?: TourNavAction;
  done?: GuardianDoneOverride;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Side = 'right' | 'left' | 'bottom' | 'top';
export interface Landing {
  side: Side;
  robot: Box;
  bubble: Box;
}

export const ROBOT_SIZE = { w: 112, h: 138 };
export const BUBBLE_SIZE = { w: 332, h: 186 };

export const TOUR_TOTAL = 12;

export const WHY_POINTS = [
  'CampusSlot turns messy lunch rush into timed hostel delivery windows with real slot limits.',
  'Exam Week Meal Pass plans 5 or 7 days of meals with one tap and easy skipping.',
  'Tiffin Wala brings trusted local Tiffin Uncles with Tiffin Scores (0–100) and steel dabbas.',
  'One shared database connects Student, Restaurant, Tiffin Uncle, and Operations live.',
];

export interface TourMapItem {
  step: number;
  label: string;
  to: string;
  switchRole?: TourRoleKey;
}

export const TOUR_MAP: TourMapItem[] = [
  { step: 1, label: '1. Student Profile', to: '/student/profile', switchRole: 'student' },
  { step: 2, label: '2. Student Home', to: '/student', switchRole: 'student' },
  { step: 3, label: '3. CampusSlot', to: '/student/campusslot', switchRole: 'student' },
  { step: 4, label: '4. Live Order', to: '/student/orders', switchRole: 'student' },
  { step: 5, label: '5. Meal Pass', to: '/student/meal-pass', switchRole: 'student' },
  { step: 6, label: '6. Meal Calendar', to: '/student/calendar', switchRole: 'student' },
  { step: 7, label: '7. Tiffin Wala', to: '/student/tiffin/explore', switchRole: 'student' },
  { step: 8, label: '8. Tiffin Calendar', to: '/student/tiffin/calendar', switchRole: 'student' },
  { step: 9, label: '9. TiffinLoop', to: '/student/tiffin/containers', switchRole: 'student' },
  { step: 10, label: '10. Partner Kitchen', to: '/restaurant/orders', switchRole: 'restaurant' },
  { step: 11, label: '11. Tiffin Uncle', to: '/tiffin-uncle', switchRole: 'tiffin' },
  { step: 12, label: '12. Ops & Batching', to: '/operations/batch-planner', switchRole: 'operations' },
];

export function notifyGuideDone(eventKey: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('cb:guide-done', { detail: eventKey }));
}

export function resolveSceneForPath(pathname: string): GuardianScene {
  if (pathname === '/login') {
    return {
      id: 'login',
      targets: ['login-demo-student', 'login-explore-student'],
      pointerLabel: 'Tap Student Login!',
      title: 'Start in Student Profile',
      text: 'Tap "Aarav Sharma (Student)" to sign in as a student and begin the guided tour!',
      mood: 'point',
      step: 1,
      total: TOUR_TOTAL,
      next: { label: 'Open Student Profile', to: '/student/profile', switchRole: 'student' },
    };
  }

  if (pathname.startsWith('/student/profile')) {
    return {
      id: 'student-profile',
      targets: ['profile-save-btn'],
      pointerLabel: 'Tap Save Preferences!',
      title: 'Step 1: Your Student Profile',
      text: 'Pick your hostel & food preferences, then tap Save Preferences — next we explore CampusSlot!',
      mood: 'point',
      step: 1,
      total: TOUR_TOTAL,
      lines: ['Your hostel sets delivery windows across every feature.'],
      done: {
        event: 'profile-saved',
        title: 'Profile Saved!',
        text: 'Awesome! Tap the glowing CampusBite logo (or "Next: Student Home" below) to explore CampusSlot, Meal Pass & Tiffin Wala.',
        pointerLabel: 'Tap Home!',
        targets: ['nav-student-home'],
      },
      next: { label: 'Next: Student Home', to: '/student' },
    };
  }

  if (pathname === '/student' || pathname === '/student/') {
    return {
      id: 'student-home',
      targets: ['hero-campusslot'],
      pointerLabel: 'Tap CAMPUSSLOT!',
      title: 'Step 2: Explore Student Home',
      text: 'Tap the glowing CAMPUSSLOT card first to book food for a future hostel window.',
      mood: 'point',
      step: 2,
      total: TOUR_TOTAL,
      prev: { label: 'Profile', to: '/student/profile' },
      next: { label: 'Next: CampusSlot', to: '/student/campusslot' },
    };
  }

  if (pathname.startsWith('/student/campusslot')) {
    return {
      id: 'campusslot',
      targets: ['slot-track-btn', 'slot-confirm-btn', 'slot-add-first'],
      pointerLabel: 'Tap this glowing button!',
      targetLabels: {
        'slot-add-first': '1. Tap ADD!',
        'slot-confirm-btn': '2. Tap Confirm!',
        'slot-track-btn': '3. Track Order!',
      },
      title: 'Step 3: Book a CampusSlot',
      text: 'Follow my finger: first tap ADD, then tap Pay & Confirm Slot, then tap Track Order!',
      mood: 'point',
      step: 3,
      total: TOUR_TOTAL,
      lines: [
        'Every tap saves in the real shared database.',
        'The same order will appear in the Partner Kitchen later!',
      ],
      prev: { label: 'Home', to: '/student' },
      next: { label: 'Next: Live Orders', to: '/student/orders' },
    };
  }

  if (pathname.startsWith('/student/orders')) {
    return {
      id: 'orders',
      targets: ['nav-/student/meal-pass', 'nav-role-switcher'],
      pointerLabel: 'Tap Meal Pass!',
      targetLabels: {
        'nav-/student/meal-pass': 'Tap Meal Pass!',
        'nav-role-switcher': 'Tap Account Menu!',
      },
      title: 'Step 4: Order Tracked! Now Meal Pass',
      text: 'Your order is saved live. Tap "Meal Pass" in the top bar to plan a whole exam week!',
      mood: 'cheer',
      step: 4,
      total: TOUR_TOTAL,
      prev: { label: 'CampusSlot', to: '/student/campusslot' },
      next: { label: 'Next: Meal Pass', to: '/student/meal-pass' },
    };
  }

  if (pathname.startsWith('/student/meal-pass')) {
    return {
      id: 'meal-pass',
      targets: ['mealpass-activate-btn'],
      pointerLabel: 'Tap Activate Pass!',
      title: 'Step 5: Exam Week Meal Pass',
      text: 'Choose 5 or 7 days if you want, then tap the glowing Activate Pass button.',
      mood: 'point',
      step: 5,
      total: TOUR_TOTAL,
      prev: { label: 'Orders', to: '/student/orders' },
      next: { label: 'Next: Meal Calendar', to: '/student/calendar' },
    };
  }

  if (pathname.startsWith('/student/calendar')) {
    return {
      id: 'meal-calendar',
      targets: ['mealcal-confirm-skip', 'mealcal-skip-first', 'nav-/student/tiffin'],
      pointerLabel: 'Tap Skip!',
      targetLabels: {
        'mealcal-skip-first': '1. Tap Skip!',
        'mealcal-confirm-skip': '2. Confirm Skip!',
        'nav-/student/tiffin': 'Tap Tiffin Wala!',
      },
      title: 'Step 6: Skip a Meal Anytime',
      text: 'Tap "Skip", then tap "Confirm Skip" in the popup to watch your balance update safely!',
      mood: 'point',
      step: 6,
      total: TOUR_TOTAL,
      done: {
        event: 'mealcal-skipped',
        title: 'Nice! Meal Skipped',
        text: 'Balance updated and history kept! Now tap "Tiffin Wala" at the top for homemade meals.',
        pointerLabel: 'Tap Tiffin Wala!',
        targets: ['nav-/student/tiffin'],
      },
      prev: { label: 'Meal Pass', to: '/student/meal-pass' },
      next: { label: 'Next: Tiffin Wala', to: '/student/tiffin/explore' },
    };
  }

  if (pathname === '/student/tiffin' || pathname === '/student/tiffin/') {
    return {
      id: 'tiffin-hub',
      targets: ['tiffin-provider-first', 'tiffin-tab-explore'],
      pointerLabel: 'Tap a Tiffin Uncle!',
      title: 'Step 7: Meet Tiffin Wala',
      text: 'Tap the glowing Tiffin Uncle card to check their Tiffin Score and homemade menu.',
      mood: 'point',
      step: 7,
      total: TOUR_TOTAL,
      prev: { label: 'Meal Calendar', to: '/student/calendar' },
      next: { label: 'Explore All', to: '/student/tiffin/explore' },
    };
  }

  if (pathname.startsWith('/student/tiffin/explore')) {
    return {
      id: 'tiffin-explore',
      targets: ['tiffin-provider-first'],
      pointerLabel: 'Tap this kitchen!',
      title: 'Step 7: Pick a Verified Tiffin Uncle',
      text: 'Only approved home kitchens show up here. Tap the glowing card to open its menu!',
      mood: 'point',
      step: 7,
      total: TOUR_TOTAL,
      prev: { label: 'Meal Calendar', to: '/student/calendar' },
      next: { label: 'Next: Tiffin Calendar', to: '/student/tiffin/calendar' },
    };
  }

  if (
    pathname.startsWith('/student/tiffin/provider/') ||
    pathname.startsWith('/student/tiffin/subscribe/')
  ) {
    return {
      id: 'tiffin-detail',
      targets: ['tiffin-subscribe-btn', 'tiffin-trial-btn'],
      pointerLabel: 'Tap Subscribe!',
      title: 'Step 7: Subscribe or Try 1 Meal',
      text: 'Tap Subscribe to start a meal plan + steel dabba — or tap First Bite Trial to taste one meal!',
      mood: 'cheer',
      step: 7,
      total: TOUR_TOTAL,
      prev: { label: 'All Tiffin Uncles', to: '/student/tiffin/explore' },
      next: { label: 'Next: Tiffin Calendar', to: '/student/tiffin/calendar' },
    };
  }

  if (pathname.startsWith('/student/tiffin/calendar')) {
    return {
      id: 'tiffin-calendar',
      targets: ['tiffin-skip-first', 'tiffin-tab-containers'],
      pointerLabel: 'Tap Skip!',
      title: 'Step 8: Manage Your Tiffin Meals',
      text: 'Tap "Skip" on the glowing meal — your credits update right away!',
      mood: 'point',
      step: 8,
      total: TOUR_TOTAL,
      done: {
        event: 'tiffin-skipped',
        title: 'Awesome! Credit Saved',
        text: 'Now tap the glowing "TiffinLoop" tab to return your reusable steel dabba!',
        pointerLabel: 'Tap TiffinLoop!',
        targets: ['tiffin-tab-containers'],
      },
      prev: { label: 'Tiffin Uncles', to: '/student/tiffin/explore' },
      next: { label: 'Next: TiffinLoop', to: '/student/tiffin/containers' },
    };
  }

  if (pathname.startsWith('/student/tiffin/containers')) {
    return {
      id: 'tiffinloop',
      targets: ['tiffin-return-first', 'role-restaurant', 'nav-role-switcher'],
      pointerLabel: 'Tap Account Menu!',
      targetLabels: {
        'tiffin-return-first': 'Tap Pickup!',
        'role-restaurant': 'Tap Restaurant Partner!',
        'nav-role-switcher': 'Tap Account Menu!',
      },
      title: 'Step 9: Return Your Steel Dabba',
      text: 'Tap "Request Container Pickup" if a dabba is delivered, or open the Account menu → Restaurant Partner to continue!',
      mood: 'cheer',
      step: 9,
      total: TOUR_TOTAL,
      done: {
        event: 'tiffin-return-requested',
        title: 'Pickup Requested!',
        text: 'All student features done! Open the Account menu → Restaurant Partner (or tap Next below).',
        pointerLabel: 'Tap Restaurant Partner!',
        targets: ['role-restaurant', 'nav-role-switcher'],
      },
      prev: { label: 'Tiffin Calendar', to: '/student/tiffin/calendar' },
      next: { label: 'Next: Partner Kitchen', to: '/restaurant/orders', switchRole: 'restaurant' },
    };
  }

  if (pathname === '/restaurant' || pathname === '/restaurant/') {
    return {
      id: 'restaurant-overview',
      targets: ['side-/restaurant/orders'],
      pointerLabel: 'Tap Orders Queue!',
      title: 'Step 10: Partner Kitchen Portal',
      text: 'Tap "Orders Queue" on the left to accept the same student orders live!',
      mood: 'point',
      step: 10,
      total: TOUR_TOTAL,
      prev: { label: 'TiffinLoop', to: '/student/tiffin/containers', switchRole: 'student' },
      next: { label: 'Open Orders Queue', to: '/restaurant/orders' },
    };
  }

  if (pathname.startsWith('/restaurant')) {
    return {
      id: 'restaurant-orders',
      targets: ['rest-accept-first', 'role-tiffin', 'nav-role-switcher'],
      pointerLabel: 'Tap Accept!',
      targetLabels: {
        'rest-accept-first': 'Tap Accept!',
        'role-tiffin': 'Tap Tiffin Uncle!',
        'nav-role-switcher': 'Tap Account Menu!',
      },
      title: 'Step 10: Accept a Live Order',
      text: 'Tap the glowing "Accept" button on a queued order to start cooking!',
      mood: 'point',
      step: 10,
      total: TOUR_TOTAL,
      done: {
        event: 'rest-order-accepted',
        title: 'Order Accepted!',
        text: 'The student sees this update live! Open the Account menu → Tiffin Uncle Portal (or tap Next below).',
        pointerLabel: 'Tap Tiffin Uncle!',
        targets: ['role-tiffin', 'nav-role-switcher'],
      },
      prev: { label: 'TiffinLoop', to: '/student/tiffin/containers', switchRole: 'student' },
      next: { label: 'Next: Tiffin Uncle', to: '/tiffin-uncle', switchRole: 'tiffin' },
    };
  }

  if (pathname.startsWith('/tiffin-uncle')) {
    return {
      id: 'tiffin-uncle',
      targets: ['tiffin-prep-first', 'role-operations', 'side-/tiffin-uncle/containers'],
      pointerLabel: 'Tap to cook!',
      targetLabels: {
        'tiffin-prep-first': 'Tap to cook!',
        'role-operations': 'Tap Operations Admin!',
        'nav-role-switcher': 'Tap Account Menu!',
        'side-/tiffin-uncle/containers': 'Tap TiffinLoop!',
      },
      title: 'Step 11: Tiffin Uncle Kitchen',
      text: 'Tap the glowing orange button to move a homemade meal forward (preparing → packed → ready)!',
      mood: 'point',
      step: 11,
      total: TOUR_TOTAL,
      done: {
        event: 'tiffin-meal-updated',
        title: 'Meal Moved Forward!',
        text: 'Open the Account menu → Operations Admin (or tap Next below) to batch orders & approve kitchens!',
        pointerLabel: 'Tap Operations Admin!',
        targets: ['role-operations', 'nav-role-switcher'],
      },
      prev: { label: 'Partner Kitchen', to: '/restaurant/orders', switchRole: 'restaurant' },
      next: { label: 'Next: Ops Batching', to: '/operations/batch-planner', switchRole: 'operations' },
    };
  }

  if (pathname === '/operations' || pathname === '/operations/') {
    return {
      id: 'ops-overview',
      targets: ['side-/operations/batch-planner'],
      pointerLabel: 'Tap Batch Planner!',
      title: 'Step 12: Operations Dashboard',
      text: 'Tap "Batch Planner" on the left to group compatible hostel orders into one trip!',
      mood: 'point',
      step: 12,
      total: TOUR_TOTAL,
      prev: { label: 'Tiffin Uncle', to: '/tiffin-uncle', switchRole: 'tiffin' },
      next: { label: 'Open Batch Planner', to: '/operations/batch-planner' },
    };
  }

  if (pathname.startsWith('/operations/tiffin')) {
    return {
      id: 'ops-tiffin',
      targets: ['ops-approve-provider', 'nav-role-switcher'],
      pointerLabel: 'Tap Approve!',
      title: 'Bonus: Approve a New Tiffin Uncle',
      text: 'Tap "Approve" on Shanti Home Rasoi so students can discover and subscribe to them!',
      mood: 'cheer',
      step: 12,
      total: TOUR_TOTAL,
      done: {
        event: 'ops-provider-approved',
        title: 'Kitchen Approved!',
        text: 'You explored the entire CampusBite × Swiggy prototype from Student Profile to Operations!',
        pointerLabel: 'All done!',
        targets: ['nav-role-switcher'],
      },
      prev: { label: 'Batch Planner', to: '/operations/batch-planner' },
      next: { label: 'Restart Tour', to: '/student/profile', switchRole: 'student' },
    };
  }

  if (pathname.startsWith('/operations')) {
    return {
      id: 'ops-batch',
      targets: ['ops-create-batch-first', 'side-/operations/tiffin'],
      pointerLabel: 'Tap Create Batch!',
      title: 'Step 12: Create a Delivery Batch',
      text: 'Tap "Create Feasible Batch" to group matching orders — incompatible ones stay excluded!',
      mood: 'cheer',
      step: 12,
      total: TOUR_TOTAL,
      done: {
        event: 'ops-batch-created',
        title: 'Batch Created!',
        text: 'Bonus step: tap "Tiffin Wala Ops" on the left to approve a new Tiffin Uncle!',
        pointerLabel: 'Tap Tiffin Wala Ops!',
        targets: ['side-/operations/tiffin'],
      },
      prev: { label: 'Tiffin Uncle', to: '/tiffin-uncle', switchRole: 'tiffin' },
      next: { label: 'Bonus: Tiffin Ops', to: '/operations/tiffin' },
    };
  }

  return {
    id: 'default',
    targets: ['nav-role-switcher'],
    pointerLabel: 'Switch portal here',
    title: 'Pick a Stop in the Tour',
    text: 'Tap "Map" below to jump to any feature in CampusBite × Swiggy.',
    mood: 'wave',
    step: 1,
    total: TOUR_TOTAL,
    stay: true,
    next: { label: 'Start at Student Profile', to: '/student/profile', switchRole: 'student' },
  };
}

const clamp = (v: number, max: number) => Math.round(Math.max(10, Math.min(v, max - 10)));
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function computeLanding(
  target: Box,
  view: { w: number; h: number },
  bubbleH = BUBBLE_SIZE.h
): Landing {
  const options = (['right', 'left', 'bottom', 'top'] as const).map((side) => {
    const beside = side === 'right' || side === 'left';
    const robot: Box = {
      ...ROBOT_SIZE,
      x: clamp(
        side === 'right'
          ? target.x + target.w + 14
          : side === 'left'
          ? target.x - ROBOT_SIZE.w - 14
          : target.x + target.w / 2 - ROBOT_SIZE.w / 2,
        view.w - ROBOT_SIZE.w
      ),
      y: clamp(
        beside
          ? target.y + target.h / 2 - ROBOT_SIZE.h * 0.52
          : side === 'bottom'
          ? target.y + target.h + 18
          : target.y - ROBOT_SIZE.h - 18,
        view.h - ROBOT_SIZE.h
      ),
    };
    const bx = clamp(
      side === 'left' ? robot.x + robot.w - BUBBLE_SIZE.w : robot.x,
      view.w - BUBBLE_SIZE.w
    );
    const above = robot.y - bubbleH - 8;
    const below = robot.y + robot.h + 8;
    const goUp = side === 'top' || (side !== 'bottom' && above >= 12);
    const bubble: Box = {
      w: BUBBLE_SIZE.w,
      h: bubbleH,
      x: bx,
      y: clamp(goUp ? above : below, view.h - bubbleH),
    };
    const score =
      (overlaps(robot, target) || overlaps(bubble, target) ? 1000 : 0) +
      (side === 'right' ? 0 : side === 'left' ? 5 : 20);
    return { side, robot, bubble, score };
  });
  const best = options.reduce((a, b) => (b.score < a.score ? b : a));
  return { side: best.side, robot: best.robot, bubble: best.bubble };
}
