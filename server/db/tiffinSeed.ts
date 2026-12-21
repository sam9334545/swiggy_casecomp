import type { DbInstance } from './database.js';
import { runInTransaction } from './database.js';
import { hashPassword } from '../lib/crypto.js';
import { addDaysToDateKey, getDateKeyInTimezone, localDateTimeToIso } from '../../shared/dates.js';
import { DAYS_OF_WEEK, TIFFIN_POLICIES, type DayOfWeek, type TiffinMealType } from '../../shared/tiffin.js';

export const TIFFIN_DEMO_ACCOUNT = {
  email: 'annapurna.tiffin@demo.campusbite.local',
  password: 'DemoTiffin123!',
  role: 'tiffin_provider' as const,
  label: 'Maa Annapurna Tiffin Service (Tiffin Uncle)',
};

const MENU_TEMPLATES: Record<
  string,
  Record<DayOfWeek, Record<TiffinMealType, { name: string; desc: string; veg: boolean; kcal: number; pro: number; img: string }>>
> = {
  'tp-annapurna': {
    monday: {
      breakfast: { name: 'Kanda Poha & Adrak Chai', desc: 'Flattened rice with peanuts, lemon & homestyle ginger tea.', veg: true, kcal: 340, pro: 8, img: '/images/tiffin-annapurna.jpg' },
      lunch: { name: 'Dal Fry, Aloo Sabzi, 4 Phulka & Rice', desc: 'Light homestyle yellow dal with jeera aloo and fresh soft rotis.', veg: true, kcal: 620, pro: 19, img: '/images/tiffin-annapurna.jpg' },
      dinner: { name: 'Shahi Paneer, 3 Roti & Salad', desc: 'Creamy mildly spiced home paneer gravy with cucumber salad.', veg: true, kcal: 590, pro: 22, img: '/images/tiffin-annapurna.jpg' },
    },
    tuesday: {
      breakfast: { name: 'Idli Sambar & Coconut Chutney', desc: '3 fluffy steamed idlis with comforting vegetable sambar.', veg: true, kcal: 310, pro: 10, img: '/images/rest-dakshin-express.jpg' },
      lunch: { name: 'Punjabi Rajma Chawal & Papad', desc: 'Slow-cooked kidney beans over basmati rice with roasted papad.', veg: true, kcal: 640, pro: 21, img: '/images/tiffin-hero.jpg' },
      dinner: { name: 'Mix Veg, Dal Tadka & 4 Phulka', desc: 'Seasonal carrots, beans, paneer cubes with tadka dal.', veg: true, kcal: 560, pro: 18, img: '/images/tiffin-annapurna.jpg' },
    },
    wednesday: {
      breakfast: { name: 'Aloo Paratha & Fresh Dahi', desc: '2 stuffed whole-wheat parathas with home-set curd & pickle.', veg: true, kcal: 420, pro: 11, img: '/images/tiffin-hero.jpg' },
      lunch: { name: 'Kadhi Pakora, Jeera Rice & 2 Roti', desc: 'Tangy gram-flour kadhi with crisp onion pakoras.', veg: true, kcal: 610, pro: 17, img: '/images/tiffin-annapurna.jpg' },
      dinner: { name: 'Matar Paneer, Dal & 3 Roti', desc: 'Fresh green peas and soft paneer in tomato-onion gravy.', veg: true, kcal: 600, pro: 23, img: '/images/tiffin-annapurna.jpg' },
    },
    thursday: {
      breakfast: { name: 'Suji Upma & Filter Coffee', desc: 'Roasted semolina with mustard seeds, peas and warm coffee.', veg: true, kcal: 320, pro: 9, img: '/images/rest-dakshin-express.jpg' },
      lunch: { name: 'Chole, Steamed Rice & 2 Phulka', desc: 'Light Amritsari chole simmered with whole spices.', veg: true, kcal: 650, pro: 22, img: '/images/tiffin-hero.jpg' },
      dinner: { name: 'Bhindi Masala, Dal Fry & 4 Roti', desc: 'Dry stir-fried okra with homestyle yellow dal.', veg: true, kcal: 520, pro: 16, img: '/images/tiffin-annapurna.jpg' },
    },
    friday: {
      breakfast: { name: 'Besan Chilla & Mint Chutney', desc: '2 savory chickpea-flour pancakes with green chutney.', veg: true, kcal: 350, pro: 15, img: '/images/tiffin-healthy.jpg' },
      lunch: { name: 'Moong Dal Khichdi, Dahi & Pickle', desc: 'Comforting ghee khichdi for light Friday afternoons.', veg: true, kcal: 540, pro: 18, img: '/images/tiffin-hero.jpg' },
      dinner: { name: 'Palak Paneer, 3 Roti & Jeera Rice', desc: 'Fresh spinach puree with cottage cheese cubes.', veg: true, kcal: 610, pro: 24, img: '/images/tiffin-annapurna.jpg' },
    },
    saturday: {
      breakfast: { name: 'Sattu Paratha & Curd', desc: 'Protein-rich Bihari sattu paratha with cool curd.', veg: true, kcal: 410, pro: 14, img: '/images/tiffin-hero.jpg' },
      lunch: { name: 'Veg Pulao, Raita & Dal Makhani', desc: 'Aromatic weekend pulao with slow-simmered black dal.', veg: true, kcal: 670, pro: 20, img: '/images/tiffin-annapurna.jpg' },
      dinner: { name: 'Kadhai Paneer, 3 Butter Roti', desc: 'Crunchy capsicum and paneer in roasted coriander masala.', veg: true, kcal: 630, pro: 22, img: '/images/tiffin-annapurna.jpg' },
    },
    sunday: {
      breakfast: { name: 'Poori Sabzi & Suji Halwa', desc: 'Special Sunday breakfast with mild aloo tomato curry.', veg: true, kcal: 510, pro: 10, img: '/images/tiffin-hero.jpg' },
      lunch: { name: 'Sunday Special Veg Thali', desc: 'Paneer, dal makhani, jeera rice, 3 rotis & gulab jamun.', veg: true, kcal: 720, pro: 22, img: '/images/tiffin-annapurna.jpg' },
      dinner: { name: 'Light Dal Chawal & Aloo Chokha', desc: 'Simple Sunday comfort bowl to wrap up the week.', veg: true, kcal: 510, pro: 15, img: '/images/tiffin-hero.jpg' },
    },
  },
  'tp-zaika': {
    monday: {
      breakfast: { name: 'Egg Bhurji & 2 Multigrain Toast', desc: 'Desi spiced scrambled eggs with fresh coriander.', veg: false, kcal: 390, pro: 20, img: '/images/tiffin-hero.jpg' },
      lunch: { name: 'Homestyle Chicken Curry & Rice', desc: 'Slow-cooked bone-in chicken curry with steamed rice & 2 rotis.', veg: false, kcal: 690, pro: 34, img: '/images/rest-campus-spice.jpg' },
      dinner: { name: 'Egg Curry, 3 Phulka & Jeera Rice', desc: '2 boiled eggs simmered in onion-tomato home masala.', veg: false, kcal: 620, pro: 26, img: '/images/tiffin-hero.jpg' },
    },
    tuesday: {
      breakfast: { name: 'Moong Dal Cheela & Dahi', desc: 'Crisp lentil crepe packed with paneer stuffing.', veg: true, kcal: 350, pro: 16, img: '/images/tiffin-healthy.jpg' },
      lunch: { name: 'Dhaba Dal, Aloo Gobhi & 4 Roti', desc: 'Pure veg homestyle Tuesday classic.', veg: true, kcal: 610, pro: 18, img: '/images/tiffin-annapurna.jpg' },
      dinner: { name: 'Paneer Bhurji, 3 Roti & Dal', desc: 'Crumbled fresh paneer tossed with tomatoes & ginger.', veg: true, kcal: 600, pro: 25, img: '/images/tiffin-annapurna.jpg' },
    },
    wednesday: {
      breakfast: { name: 'Boiled Egg Sandwich & Chai', desc: 'Whole wheat sandwich with mint chutney and warm tea.', veg: false, kcal: 360, pro: 17, img: '/images/rest-wrap-stack.jpg' },
      lunch: { name: 'Chicken Masala, Dal & 3 Roti', desc: 'Regional spiced chicken with light yellow dal.', veg: false, kcal: 710, pro: 36, img: '/images/rest-campus-spice.jpg' },
      dinner: { name: 'Aloo Matar, Dal Tadka & Rice', desc: 'Comforting light home-style dinner bowl.', veg: true, kcal: 560, pro: 16, img: '/images/tiffin-hero.jpg' },
    },
    thursday: {
      breakfast: { name: 'Poha with Sprouts & Tea', desc: 'Energy-packed morning poha topped with steamed moong.', veg: true, kcal: 330, pro: 11, img: '/images/tiffin-healthy.jpg' },
      lunch: { name: 'Lobia Curry, Rice & 3 Roti', desc: 'Black-eyed peas curry with light cumin tempering.', veg: true, kcal: 600, pro: 20, img: '/images/tiffin-annapurna.jpg' },
      dinner: { name: 'Soya Chaap Home Curry & Roti', desc: 'Protein-rich soya chunks in homestyle gravy.', veg: true, kcal: 590, pro: 28, img: '/images/tiffin-annapurna.jpg' },
    },
    friday: {
      breakfast: { name: 'Paneer Paratha & Curd', desc: '2 freshly griddled parathas with home-set curd.', veg: true, kcal: 440, pro: 17, img: '/images/tiffin-hero.jpg' },
      lunch: { name: 'Homestyle Chicken Biryani & Raita', desc: 'Fragrant weekend-eve biryani with cucumber raita.', veg: false, kcal: 740, pro: 33, img: '/images/hero-campusslot.jpg' },
      dinner: { name: 'Dal Tadka, Jeera Aloo & 3 Roti', desc: 'Light balanced dinner after lunch biryani.', veg: true, kcal: 540, pro: 16, img: '/images/tiffin-annapurna.jpg' },
    },
    saturday: {
      breakfast: { name: 'Masala Omelette & Toast', desc: '2-egg omelette with onion, green chilli & toast.', veg: false, kcal: 370, pro: 19, img: '/images/rest-wrap-stack.jpg' },
      lunch: { name: 'Rajma Chawal & Veg Salad', desc: 'Classic Saturday comfort lunch.', veg: true, kcal: 640, pro: 20, img: '/images/tiffin-hero.jpg' },
      dinner: { name: 'Egg Fried Rice & Manchurian', desc: 'Light home-style Saturday treat.', veg: false, kcal: 650, pro: 22, img: '/images/rest-bowl-republic.jpg' },
    },
    sunday: {
      breakfast: { name: 'Chole Bhature (Light Home Style)', desc: 'Sunday special cooked in fresh refined oil.', veg: true, kcal: 540, pro: 15, img: '/images/tiffin-hero.jpg' },
      lunch: { name: 'Sunday Chicken Thali', desc: 'Homestyle chicken curry, dal, pulao, 2 rotis & salad.', veg: false, kcal: 760, pro: 38, img: '/images/rest-campus-spice.jpg' },
      dinner: { name: 'Khichdi, Ghee & Roasted Papad', desc: 'Easy digestion Sunday night bowl.', veg: true, kcal: 490, pro: 16, img: '/images/tiffin-hero.jpg' },
    },
  },
};

export function seedTiffinData(db: DbInstance, referenceDate = new Date()): void {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM tiffin_providers').get() as { cnt: number };
  if (existing.cnt > 0) return;

  const nowIso = referenceDate.toISOString();
  const tz = TIFFIN_POLICIES.defaultTimezone;
  const todayKey = getDateKeyInTimezone(referenceDate, tz);
  const tomorrowKey = addDaysToDateKey(todayKey, 1);

  runInTransaction(db, () => {
    // 1. Dedicated Tiffin Uncle demo user (separate from restaurant_partner!)
    const tiffinPwd = hashPassword(TIFFIN_DEMO_ACCOUNT.password);
    db.prepare(`
      INSERT OR IGNORE INTO users (id, email, password_hash, role, full_name, restaurant_id, created_at, updated_at)
      VALUES ('user-tiffin-1', ?, ?, 'tiffin_provider', 'Ramesh & Sunita Devi', NULL, ?, ?)
    `).run(TIFFIN_DEMO_ACCOUNT.email, tiffinPwd, nowIso, nowIso);

    // 2. Seed 4 Approved Tiffin Uncles + 1 Pending Approval Provider (Scenario F)
    const insertProvider = db.prepare(`
      INSERT INTO tiffin_providers (
        id, user_id, name, kitchen_name, tagline, story, city, campus_id, locality,
        years_experience, diet_types_json, meal_types_json, image_url,
        breakfast_price_minor, lunch_price_minor, dinner_price_minor, trial_price_minor,
        daily_capacity, breakfast_capacity, lunch_capacity, dinner_capacity,
        approval_status, hygiene_verified, hygiene_verified_by, hygiene_notes,
        on_time_delivery_pct, meal_consistency_score, container_return_rate,
        accepting_subscriptions, data_source, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'Jamshedpur', 'campus-nitjsr', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'demo', ?, ?)
    `);

    insertProvider.run(
      'tp-annapurna', 'user-tiffin-1',
      'Maa Annapurna Tiffin Service', 'Annapurna Home Rasoi',
      'Pure veg ghar-ka-khana cooked fresh twice daily',
      'Run by Sunita & Ramesh ji for 11 years serving NIT Jamshedpur students with light, low-oil North Indian meals prepared from morning-bought sabzi.',
      'Adityapur Colony, Lane 4', 11, '["veg"]', '["breakfast","lunch","dinner"]',
      '/images/tiffin-annapurna.jpg',
      4500, 7500, 8000, 6900, 120, 40, 60, 60,
      'approved', 1, 'user-ops-1', 'Kitchen cleanliness & cold-chain check passed (demo verification record).',
      95, 92, 96, nowIso, nowIso
    );

    insertProvider.run(
      'tp-zaika', null,
      'Ghar Ka Zaika', 'Zaika Family Kitchen',
      'North Indian & regional home meals (Veg & Non-Veg)',
      'Warm regional home cooking with dedicated veg and non-veg pans, ideal for students missing Sunday family meals.',
      'Kandra Road, Near Main Gate', 7, '["veg","non_veg","mixed"]', '["breakfast","lunch","dinner"]',
      '/images/tiffin-hero.jpg',
      5000, 8500, 9000, 7900, 90, 25, 45, 45,
      'approved', 1, 'user-ops-1', 'Separate veg/non-veg prep zone verified (demo record).',
      91, 89, 90, nowIso, nowIso
    );

    insertProvider.run(
      'tp-healthy', null,
      'Healthy Plate Uncle', 'Balanced Home Bowls',
      'Low-oil high-protein balanced campus tiffins',
      'Curated for hostel students balancing academics and workouts — steamed veggies, brown rice options, sprouts & minimal oil.',
      'NIT Back Gate, Sector 2', 5, '["veg","mixed"]', '["breakfast","lunch","dinner"]',
      '/images/tiffin-healthy.jpg',
      5500, 8900, 8900, 8500, 60, 20, 30, 30,
      'approved', 1, 'user-ops-1', 'Ingredient storage & nutrition prep reviewed (demo record).',
      93, 94, 92, nowIso, nowIso
    );

    insertProvider.run(
      'tp-dilli', null,
      'Dilli Homemade Kitchen', 'Dilli Tiffin House',
      'Classic roti, dal, sabzi, rice & seasonal specials',
      'New partner kitchen serving comforting Delhi-style dal makhani, seasonal parathas, and generous tiffin portions.',
      'Adityapur Station Road', 4, '["veg"]', '["lunch","dinner"]',
      '/images/rest-campus-spice.jpg',
      4500, 7000, 7500, 6500, 70, 0, 40, 40,
      'approved', 0, null, 'Hygiene inspection scheduled (unverified — no false badge shown).',
      null, null, null, nowIso, nowIso
    );

    // Pending approval provider (Operations Scenario F!)
    insertProvider.run(
      'tp-shanti-pending', null,
      'Shanti Home Rasoi', 'Shanti Kitchen',
      'Homestyle Bihari & North Indian vegetarian tiffins',
      'Family-run kitchen applying to join the Tiffin Wala verified network for Hostels A & B.',
      'Shastri Nagar, Block C', 6, '["veg"]', '["lunch","dinner"]',
      '/images/tiffin-hero.jpg',
      4500, 7200, 7500, 6500, 50, 0, 30, 30,
      'pending', 0, null, 'Awaiting operations verification and approval.',
      null, null, null, nowIso, nowIso
    );

    // 3. Independent verification records
    const insertVerif = db.prepare(`
      INSERT INTO tiffin_provider_verifications (id, provider_id, verified_by_user_id, verification_type, outcome, notes, created_at)
      VALUES (?, ?, 'user-ops-1', ?, ?, ?, ?)
    `);
    insertVerif.run('tv-1', 'tp-annapurna', 'hygiene', 'passed', 'Clean kitchen surfaces, covered storage & steel containers verified (demo).', nowIso);
    insertVerif.run('tv-2', 'tp-annapurna', 'approval', 'approved', 'Approved for NIT Jamshedpur Hostels A-D.', nowIso);
    insertVerif.run('tv-3', 'tp-zaika', 'hygiene', 'passed', 'Separate veg & non-veg utensils verified (demo).', nowIso);
    insertVerif.run('tv-4', 'tp-zaika', 'approval', 'approved', 'Approved for NIT Jamshedpur Hostels A-C.', nowIso);
    insertVerif.run('tv-5', 'tp-healthy', 'hygiene', 'passed', 'Low-oil cooking & fresh produce check passed (demo).', nowIso);
    insertVerif.run('tv-6', 'tp-healthy', 'approval', 'approved', 'Approved for Hostels A-D.', nowIso);
    insertVerif.run('tv-7', 'tp-dilli', 'approval', 'approved', 'Approved provisionally — hygiene check still pending.', nowIso);

    // 4. Service areas (hostels)
    const insertArea = db.prepare(
      'INSERT OR IGNORE INTO tiffin_provider_service_areas (provider_id, hostel_id) VALUES (?, ?)'
    );
    for (const h of ['hostel-a', 'hostel-b', 'hostel-c', 'hostel-d']) {
      insertArea.run('tp-annapurna', h);
      insertArea.run('tp-healthy', h);
    }
    for (const h of ['hostel-a', 'hostel-b', 'hostel-c']) {
      insertArea.run('tp-zaika', h);
      insertArea.run('tp-dilli', h);
    }
    insertArea.run('tp-shanti-pending', 'hostel-a');
    insertArea.run('tp-shanti-pending', 'hostel-b');

    // 5. Weekly rotating menus for all providers
    const insertMenu = db.prepare(`
      INSERT INTO tiffin_weekly_menus (
        id, provider_id, day_of_week, meal_type, dish_name, description, is_veg, calories_kcal, protein_grams, image_url, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const pid of ['tp-annapurna', 'tp-zaika', 'tp-healthy', 'tp-dilli', 'tp-shanti-pending']) {
      const template = pid === 'tp-zaika' ? MENU_TEMPLATES['tp-zaika'] : MENU_TEMPLATES['tp-annapurna'];
      for (const day of DAYS_OF_WEEK) {
        for (const meal of ['breakfast', 'lunch', 'dinner'] as const) {
          if ((pid === 'tp-dilli' || pid === 'tp-shanti-pending') && meal === 'breakfast') continue;
          const m = template[day][meal];
          insertMenu.run(
            `tm-${pid}-${day}-${meal}`,
            pid,
            day,
            meal,
            pid === 'tp-healthy' && meal !== 'breakfast' ? `Low-Oil ${m.name}` : m.name,
            m.desc,
            m.veg ? 1 : 0,
            m.kcal,
            m.pro,
            pid === 'tp-healthy' ? '/images/tiffin-healthy.jpg' : m.img,
            nowIso
          );
        }
      }
    }

    // 6. Seed 1 active monthly subscription for Aarav (stu-1) + reusable container + rewards
    const subStart = addDaysToDateKey(todayKey, -3);
    const subEnd = addDaysToDateKey(subStart, 29);
    db.prepare(`
      INSERT INTO tiffin_subscriptions (
        id, subscription_code, student_id, provider_id, duration, meal_combo, diet_pref,
        hostel_id, room_or_block, delivery_window, start_date, end_date,
        pause_start_date, pause_end_date, status, total_meals, consumed_meals, skipped_meals,
        remaining_meals, price_per_meal_minor, subtotal_minor, discount_minor, deposit_minor,
        total_paid_minor, include_reusable_container, group_id, from_trial_id, is_demo_payment,
        created_at, updated_at
      ) VALUES ('tsub-seed-1', 'TW-8001', 'stu-1', 'tp-annapurna', 'monthly', 'lunch_dinner', 'veg',
        'hostel-b', 'Block 2, Room 214', '12:30-13:30 / 19:30-20:30', ?, ?, NULL, NULL,
        'active', 12, 2, 1, 9, 6820, 93000, 11160, 15000, 96840, 1, NULL, NULL, 1, ?, ?)
    `).run(subStart, subEnd, nowIso, nowIso);

    // Seed sample upcoming + past delivered + skipped meals on this subscription
    const insertMeal = db.prepare(`
      INSERT INTO tiffin_subscription_meals (
        id, subscription_id, student_id, provider_id, hostel_id, service_date, meal_type,
        delivery_window, dish_name_snapshot, is_veg, status, cutoff_at, skip_reason,
        rescheduled_from_date, created_at, updated_at
      ) VALUES (?, 'tsub-seed-1', 'stu-1', 'tp-annapurna', 'hostel-b', ?, ?, ?, ?, 1, ?, ?, ?, NULL, ?, ?)
    `);

    const seededMeals: Array<{ d: number; type: TiffinMealType; dish: string; status: string; skipReason?: string }> = [
      { d: -2, type: 'lunch', dish: 'Dal Fry, Aloo Sabzi, 4 Phulka & Rice', status: 'delivered' },
      { d: -2, type: 'dinner', dish: 'Shahi Paneer, 3 Roti & Salad', status: 'delivered' },
      { d: -1, type: 'lunch', dish: 'Punjabi Rajma Chawal & Papad', status: 'skipped', skipReason: 'Went home for weekend' },
      { d: 0, type: 'lunch', dish: 'Chole, Steamed Rice & 2 Phulka', status: 'preparing' },
      { d: 0, type: 'dinner', dish: 'Bhindi Masala, Dal Fry & 4 Roti', status: 'scheduled' },
      { d: 1, type: 'lunch', dish: 'Moong Dal Khichdi, Dahi & Pickle', status: 'scheduled' },
      { d: 1, type: 'dinner', dish: 'Palak Paneer, 3 Roti & Jeera Rice', status: 'scheduled' },
      { d: 2, type: 'lunch', dish: 'Veg Pulao, Raita & Dal Makhani', status: 'scheduled' },
      { d: 2, type: 'dinner', dish: 'Kadhai Paneer, 3 Butter Roti', status: 'scheduled' },
      { d: 3, type: 'lunch', dish: 'Sunday Special Veg Thali', status: 'scheduled' },
      { d: 3, type: 'dinner', dish: 'Light Dal Chawal & Aloo Chokha', status: 'scheduled' },
      { d: 4, type: 'lunch', dish: 'Dal Fry, Aloo Sabzi, 4 Phulka & Rice', status: 'scheduled' },
    ];

    seededMeals.forEach((m, idx) => {
      const dateKey = addDaysToDateKey(todayKey, m.d);
      const window = m.type === 'lunch' ? '12:30-13:30' : '19:30-20:30';
      const [sh, sm] = window.split('-')[0].split(':').map(Number);
      const startIso = localDateTimeToIso(dateKey, sh, sm, tz);
      const cutoffAt = new Date(new Date(startIso).getTime() - TIFFIN_POLICIES.skipCutoffMinutes * 60_000).toISOString();
      insertMeal.run(
        `tsm-seed-${idx + 1}`, dateKey, m.type, window, m.dish, m.status, cutoffAt, m.skipReason ?? null, nowIso, nowIso
      );
    });

    // 7. Verified student reviews (ONLY backed by completed meals!)
    const insertReview = db.prepare(`
      INSERT INTO tiffin_reviews (
        id, provider_id, student_id, verified_source_type, verified_source_id,
        rating, food_quality_rating, accuracy_rating, comment, created_at
      ) VALUES (?, ?, ?, 'subscription_meal', ?, ?, ?, ?, ?, ?)
    `);
    insertReview.run('trev-1', 'tp-annapurna', 'stu-1', 'tsm-seed-1', 5, 5, 5, 'Tastes exactly like home dal and soft phulkas, zero excess oil.', nowIso);
    insertReview.run('trev-2', 'tp-annapurna', 'stu-1', 'tsm-seed-2', 5, 5, 4, 'Paneer portion was generous and arrived piping hot.', nowIso);
    insertReview.run('trev-3', 'tp-zaika', 'stu-3', 'seed-zaika-order-1', 4, 4, 5, 'Consistent chicken curry every Wednesday.', nowIso);
    insertReview.run('trev-4', 'tp-healthy', 'stu-2', 'seed-healthy-order-1', 5, 5, 5, 'Very light and balanced for long library days.', nowIso);

    // 8. TiffinLoop stainless-steel reusable containers & deposit history
    const insertContainer = db.prepare(`
      INSERT INTO tiffin_containers (
        id, container_code, provider_id, student_id, subscription_id, status,
        deposit_minor, deposit_status, return_due_date, reuse_count, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 15000, ?, ?, ?, ?, ?)
    `);
    insertContainer.run('tc-1', 'TL-101', 'tp-annapurna', 'stu-1', 'tsub-seed-1', 'delivered', 'held', tomorrowKey, 14, nowIso, nowIso);
    insertContainer.run('tc-2', 'TL-102', 'tp-annapurna', null, null, 'available', 'refunded', null, 22, nowIso, nowIso);
    insertContainer.run('tc-3', 'TL-103', 'tp-annapurna', 'stu-2', null, 'return_requested', 'held', todayKey, 18, nowIso, nowIso);
    insertContainer.run('tc-4', 'TL-104', 'tp-zaika', 'stu-3', null, 'cleaning', 'refund_eligible', null, 9, nowIso, nowIso);
    insertContainer.run('tc-5', 'TL-105', 'tp-healthy', null, null, 'ready_for_reuse', 'refunded', null, 31, nowIso, nowIso);

    db.prepare(`
      INSERT INTO tiffin_container_events (id, container_id, previous_status, new_status, actor_id, actor_role, notes, created_at)
      VALUES ('tce-1', 'tc-1', 'dispatched', 'delivered', 'user-tiffin-1', 'tiffin_provider', '3-tier steel dabba handed at Hostel B desk (demo).', ?)
    `).run(nowIso);

    // Green points reward history
    db.prepare(`
      INSERT INTO tiffin_green_rewards (id, student_id, container_id, points, reason, created_at)
      VALUES ('tgr-1', 'stu-1', 'tc-2', 25, 'Timely stainless-steel tiffin return (demo)', ?),
             ('tgr-2', 'stu-1', 'tc-2', 25, '3-return streak bonus (demo)', ?)
    `).run(nowIso, nowIso);

    // 9. First Bite Trial demo order (delivered -> eligible for feedback & conversion)
    db.prepare(`
      INSERT INTO tiffin_trial_orders (
        id, trial_code, student_id, provider_id, meal_type, dish_name_snapshot,
        service_date, delivery_window, hostel_id, price_minor, status,
        feedback_rating, feedback_comment, discount_percent, converted_subscription_id,
        created_at, updated_at
      ) VALUES ('ttrial-seed-1', 'FB-201', 'stu-2', 'tp-healthy', 'lunch', 'Low-Oil Punjabi Rajma Chawal & Papad',
        ?, '12:30-13:30', 'hostel-a', 8500, 'reviewed', 5, 'Super light and fresh!', 10, NULL, ?, ?)
    `).run(todayKey, nowIso, nowIso);

    // 10. Group Tiffin collective example (Hostel B roommates)
    db.prepare(`
      INSERT INTO tiffin_groups (
        id, group_code, name, creator_student_id, provider_id, hostel_id,
        duration, meal_combo, min_members, discount_percent, status, created_at, updated_at
      ) VALUES ('tgrp-seed-1', 'GRP-HB01', 'Hostel B Wing 2 Lunch Crew', 'stu-1', 'tp-annapurna', 'hostel-b',
        'monthly', 'lunch', 3, 12, 'forming', ?, ?)
    `).run(nowIso, nowIso);
    db.prepare(`
      INSERT INTO tiffin_group_members (id, group_id, student_id, diet_pref, payment_status, subscription_id, joined_at)
      VALUES ('tgm-1', 'tgrp-seed-1', 'stu-1', 'veg', 'paid', 'tsub-seed-1', ?),
             ('tgm-2', 'tgrp-seed-1', 'stu-3', 'veg', 'pending', NULL, ?)
    `).run(nowIso, nowIso);

    // 11. City & campus market expansion configs
    const insertMarket = db.prepare(`
      INSERT INTO tiffin_market_configs (id, city, campus_name, status, hostel_cluster_count, waitlist_count, notes, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertMarket.run('mkt-jsr', 'Jamshedpur', 'NIT Jamshedpur (Pilot)', 'active', 4, 0, 'Active competition pilot market with synthetic demo data.', nowIso);
    insertMarket.run('mkt-kota', 'Kota', 'Coaching Student Cluster', 'pilot_waitlist', 0, 142, 'Proposed test market — illustrative waitlist count.', nowIso);
    insertMarket.run('mkt-delhi', 'Delhi', 'North Campus PGs & Hostels', 'pilot_waitlist', 0, 218, 'Proposed test market — illustrative waitlist count.', nowIso);
    insertMarket.run('mkt-blr', 'Bengaluru', 'BTM & Koramangala Hostels', 'inactive', 0, 96, 'Future city expansion target (not launched).', nowIso);
    insertMarket.run('mkt-pune', 'Pune', 'Kothrud & Viman Nagar Colleges', 'inactive', 0, 74, 'Future city expansion target (not launched).', nowIso);
  });
}
