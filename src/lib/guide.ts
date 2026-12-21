/**
 * Pure tour logic & smart placement math for the CampusBite Guardian Agent.
 */
export type GuardianMood = 'wave' | 'point' | 'cheer';
export type GuardianMode = 'ask' | 'on' | 'off';

export interface GuardianScene {
  id: string;
  targets: string[];
  title: string;
  text: string;
  mood: GuardianMood;
  step: number;
  total: number;
  lines?: string[];
  stay?: boolean;
  quickLinks?: Array<{ label: string; to: string }>;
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

export const ROBOT_SIZE = { w: 118, h: 146 };
export const BUBBLE_SIZE = { w: 320, h: 168 };

export const WHY_POINTS = [
  'CampusSlot turns scattered student rush into planned hostel delivery windows with real capacity checks.',
  'Exam Week Meal Pass automates 5- or 7-day lunch/dinner calendars with 2-hour IST skip & reschedule rules.',
  'Tiffin Wala connects students to verified Tiffin Uncles with weighted Tiffin Scores (0–100) and TiffinLoop steel dabbas.',
  'Live Swiggy Food MCP connector is wired for discovery, menus, cart & tracking — with honest demo labels everywhere else.',
];

export const QUICK_TOURS = [
  { label: 'Student Home', to: '/student' },
  { label: 'CampusSlot', to: '/student/campusslot' },
  { label: 'Tiffin Wala', to: '/student/tiffin/explore' },
  { label: 'TiffinLoop', to: '/student/tiffin/containers' },
  { label: 'Tiffin Uncle', to: '/tiffin-uncle' },
  { label: 'Ops Batching', to: '/operations/batch-planner' },
];

export function resolveSceneForPath(pathname: string): GuardianScene {
  if (pathname === '/login') {
    return {
      id: 'login',
      targets: ['login-demo-student', 'login-explore-student'],
      title: 'Step 1: Sign in as Student',
      text: 'Click the highlighted "Aarav Sharma (Student)" button to enter CampusBite — no password or setup needed!',
      mood: 'point',
      step: 1,
      total: 6,
      lines: [
        'One click opens Hostel B with CampusSlot, Exam Meal Pass & Tiffin Wala.',
        'Or choose Partner, Tiffin Uncle, or Ops Admin from the same card.',
      ],
    };
  }
  if (pathname === '/student') {
    return {
      id: 'student-home',
      targets: ['hero-tiffin', 'hero-campusslot'],
      title: 'Your 3 Flagship Campus Flows',
      text: 'CampusSlot handles scheduled orders, Meal Pass handles exam weeks, and Tiffin Wala brings everyday ghar-ka-khana.',
      mood: 'cheer',
      step: 2,
      total: 6,
      lines: [
        'Try Tiffin Wala to browse verified Tiffin Uncles & Tiffin Scores.',
        'Or open CampusSlot to book a future hostel delivery window.',
      ],
      quickLinks: [
        { label: 'Book CampusSlot', to: '/student/campusslot' },
        { label: 'Explore Tiffin', to: '/student/tiffin/explore' },
      ],
    };
  }
  if (pathname.startsWith('/student/campusslot')) {
    return {
      id: 'campusslot',
      targets: ['slot-track-btn', 'slot-confirm-btn', 'slot-add-first'],
      title: 'Hands-On: Book a CampusSlot',
      text: 'Follow the glowing button: 1) Click ADD on a dish, 2) Click Pay & Confirm Slot, 3) Click Track Order!',
      mood: 'point',
      step: 3,
      total: 6,
      lines: [
        'Each booking reserves real slot capacity transactionally.',
        'The same order immediately appears in Partner & Ops dashboards.',
      ],
    };
  }
  if (pathname.startsWith('/student/meal-pass')) {
    return {
      id: 'meal-pass',
      targets: ['mealpass-activate-btn'],
      title: 'Hands-On: Exam Week Meal Pass',
      text: 'Pick 5-day or 7-day + Lunch/Dinner, then click Activate Pass to auto-generate your meal calendar!',
      mood: 'cheer',
      step: 3,
      total: 6,
      quickLinks: [{ label: 'Explore Tiffin Wala', to: '/student/tiffin/explore' }],
    };
  }
  if (pathname.startsWith('/student/orders')) {
    return {
      id: 'orders',
      targets: ['nav-role-switcher'],
      title: 'See Your Order Live Across Portals',
      text: 'Open the Account menu up top and switch to Restaurant Partner (or try Tiffin Wala next!).',
      mood: 'cheer',
      step: 4,
      total: 6,
      quickLinks: [
        { label: 'Explore Tiffin Wala', to: '/student/tiffin/explore' },
        { label: 'Meal Pass', to: '/student/meal-pass' },
      ],
    };
  }
  if (pathname.startsWith('/student/tiffin/explore')) {
    return {
      id: 'tiffin-explore',
      targets: ['tiffin-provider-first'],
      title: 'Pick a Verified Tiffin Uncle',
      text: 'Click the highlighted provider card to inspect its Tiffin Score, rotating weekly menu, and trial/pass plans!',
      mood: 'point',
      step: 4,
      total: 6,
    };
  }
  if (pathname.startsWith('/student/tiffin/provider/')) {
    return {
      id: 'tiffin-detail',
      targets: ['tiffin-subscribe-btn', 'tiffin-trial-btn'],
      title: 'Hands-On: Subscribe or Try First Bite',
      text: 'Click Subscribe (Demo Payment) to generate your Tiffin calendar + steel dabba, or click First Bite Trial to taste 1 meal!',
      mood: 'cheer',
      step: 4,
      total: 6,
      quickLinks: [
        { label: 'Tiffin Calendar', to: '/student/tiffin/calendar' },
        { label: 'TiffinLoop', to: '/student/tiffin/containers' },
      ],
    };
  }
  if (pathname.startsWith('/student/tiffin/calendar')) {
    return {
      id: 'tiffin-calendar',
      targets: ['tiffin-skip-first', 'nav-role-switcher'],
      title: 'Manage Your Meals',
      text: 'Try clicking Skip on an upcoming meal — credits update instantly while keeping history safe!',
      mood: 'point',
      step: 5,
      total: 6,
      quickLinks: [{ label: 'TiffinLoop Dabba', to: '/student/tiffin/containers' }],
    };
  }
  if (pathname.startsWith('/student/tiffin/containers')) {
    return {
      id: 'tiffinloop',
      targets: ['tiffin-return-first', 'nav-role-switcher'],
      title: 'Return Your Steel Tiffin',
      text: 'Click Request Container Pickup, then switch to Tiffin Uncle Portal to complete collection & trigger deposit refund!',
      mood: 'cheer',
      step: 5,
      total: 6,
      quickLinks: [{ label: 'Tiffin Uncle Portal', to: '/tiffin-uncle/containers' }],
    };
  }
  if (pathname.startsWith('/student/tiffin')) {
    return {
      id: 'tiffin-hub',
      targets: ['tiffin-provider-first'],
      title: 'Manage Your Tiffin Hub',
      text: 'Click a verified Tiffin Uncle card to view its rotating menu, Tiffin Score breakdown & subscribe!',
      mood: 'wave',
      step: 4,
      total: 6,
      quickLinks: [
        { label: 'Explore All', to: '/student/tiffin/explore' },
        { label: 'Group Tiffin', to: '/student/tiffin/groups' },
      ],
    };
  }
  if (pathname.startsWith('/tiffin-uncle')) {
    return {
      id: 'tiffin-uncle',
      targets: ['tiffin-prep-first', 'nav-role-switcher'],
      title: 'Hands-On: Tiffin Uncle Kitchen',
      text: 'Click the highlighted button to advance a meal through preparing → packed → ready → dispatched → delivered!',
      mood: 'cheer',
      step: 5,
      total: 6,
      quickLinks: [
        { label: 'Weekly Menu', to: '/tiffin-uncle/menu' },
        { label: 'TiffinLoop Returns', to: '/tiffin-uncle/containers' },
      ],
    };
  }
  if (pathname.startsWith('/restaurant')) {
    return {
      id: 'restaurant',
      targets: ['rest-accept-first', 'nav-role-switcher'],
      title: 'Hands-On: Restaurant Partner View',
      text: 'Click Accept on a queued CampusSlot order to move it live — then check Operations!',
      mood: 'point',
      step: 5,
      total: 6,
      quickLinks: [{ label: 'Operations View', to: '/operations' }],
    };
  }
  if (pathname.startsWith('/operations/tiffin')) {
    return {
      id: 'ops-tiffin',
      targets: ['ops-approve-provider', 'nav-role-switcher'],
      title: 'Approve a Pending Tiffin Uncle',
      text: 'Click Approve on Shanti Home Rasoi to make it immediately discoverable by students!',
      mood: 'cheer',
      step: 6,
      total: 6,
    };
  }
  if (pathname.startsWith('/operations')) {
    return {
      id: 'operations',
      targets: ['ops-create-batch-first', 'nav-role-switcher'],
      title: 'Operations & Batching (Simulated)',
      text: 'Click Create Feasible Batch on a compatible group — incompatible orders stay excluded with reasons!',
      mood: 'cheer',
      step: 6,
      total: 6,
      quickLinks: [
        { label: 'Batch Planner', to: '/operations/batch-planner' },
        { label: 'Tiffin Wala Ops', to: '/operations/tiffin' },
      ],
    };
  }
  return {
    id: 'default',
    targets: ['nav-role-switcher'],
    title: 'Explore Any Role',
    text: 'Use the account menu up top to switch seamlessly between Student, Restaurant Partner, Tiffin Uncle, and Ops Admin.',
    mood: 'wave',
    step: 1,
    total: 6,
    stay: true,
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
          ? target.x + target.w + 12
          : side === 'left'
          ? target.x - ROBOT_SIZE.w - 12
          : target.x + target.w / 2 - ROBOT_SIZE.w / 2,
        view.w - ROBOT_SIZE.w
      ),
      y: clamp(
        beside
          ? target.y + target.h / 2 - ROBOT_SIZE.h * 0.55
          : side === 'bottom'
          ? target.y + target.h + 12
          : target.y - ROBOT_SIZE.h - 12,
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
