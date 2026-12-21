import type { DbInstance } from './database.js';
import { resetAllTables, runInTransaction } from './database.js';
import { hashPassword } from '../lib/crypto.js';
import {
  addDaysToDateKey,
  getDateKeyInTimezone,
  localDateTimeToIso,
} from '../../shared/dates.js';
import { DELIVERY_WINDOWS, DEMO_POLICIES } from '../../shared/policies.js';
import { calculateOrderTotals } from '../../shared/money.js';
import { seedTiffinData, TIFFIN_DEMO_ACCOUNT } from './tiffinSeed.js';

export const DEMO_ACCOUNTS = {
  student: { email: 'aarav.student@demo.campusbite.local', password: 'DemoStudent123!', role: 'student' as const, label: 'Aarav Sharma (Hostel B)' },
  student2: { email: 'priya.student@demo.campusbite.local', password: 'DemoStudent123!', role: 'student' as const, label: 'Priya Verma (Hostel A)' },
  student3: { email: 'rohan.student@demo.campusbite.local', password: 'DemoStudent123!', role: 'student' as const, label: 'Rohan Das (Hostel B)' },
  restaurant: { email: 'campus.kitchen@demo.campusbite.local', password: 'DemoPartner123!', role: 'restaurant_partner' as const, label: 'CampusSpice Kitchen Partner' },
  restaurant2: { email: 'bowl.republic@demo.campusbite.local', password: 'DemoPartner123!', role: 'restaurant_partner' as const, label: 'Bowl Republic Partner' },
  tiffin: TIFFIN_DEMO_ACCOUNT,
  operations: { email: 'ops.admin@demo.campusbite.local', password: 'DemoOps123!', role: 'operations_admin' as const, label: 'CampusBite Operations Admin' },
};

export function seedDatabase(db: DbInstance, options?: { reset?: boolean; referenceDate?: Date }): {
  seeded: boolean;
  todayKey: string;
} {
  if (options?.reset) {
    resetAllTables(db);
  } else {
    const existing = db.prepare('SELECT COUNT(*) as cnt FROM campuses').get() as { cnt: number };
    if (existing.cnt > 0) {
      seedTiffinData(db, options?.referenceDate ?? new Date());
      return {
        seeded: false,
        todayKey: getDateKeyInTimezone(options?.referenceDate ?? new Date(), DEMO_POLICIES.defaultTimezone),
      };
    }
  }

  const now = options?.referenceDate ?? new Date();
  const nowIso = now.toISOString();
  const tz = DEMO_POLICIES.defaultTimezone;
  const todayKey = getDateKeyInTimezone(now, tz);
  const tomorrowKey = addDaysToDateKey(todayKey, 1);

  runInTransaction(db, () => {
    // 1. Campus
    const campusId = 'campus-nitjsr';
    db.prepare(`
      INSERT INTO campuses (id, name, short_name, city, timezone, active, created_at)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `).run(campusId, 'NIT Jamshedpur (Illustrative Demo Campus)', 'NIT Jamshedpur', 'Jamshedpur', tz, nowIso);

    // 2. Hostels / Delivery Points
    const hostels = [
      { id: 'hostel-a', name: 'Hostel A — Main Gate', code: 'H-A', address: 'North Academic Road, Near Gate 1', instructions: 'Drop at Hostel A reception table.' },
      { id: 'hostel-b', name: 'Hostel B — Central Block', code: 'H-B', address: 'Central Quad, Opposite Badminton Court', instructions: 'Drop at Hostel B security lobby desk.' },
      { id: 'hostel-c', name: 'Hostel C — East Wing', code: 'H-C', address: 'East Campus Lane, Near Library Annexe', instructions: 'Hand over at East Wing portico.' },
      { id: 'hostel-d', name: 'Hostel D — Girls Block', code: 'H-D', address: 'South Perimeter Gate, Near Amphitheatre', instructions: 'Leave at Hostel D main gate parcel shelf.' },
    ];
    const insertHostel = db.prepare(`
      INSERT INTO hostels (id, campus_id, name, code, address, delivery_instructions, active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `);
    for (const h of hostels) {
      insertHostel.run(h.id, campusId, h.name, h.code, h.address, h.instructions, nowIso);
    }

    // 3. Restaurants (all explicitly demo-seeded)
    const restaurants = [
      {
        id: 'rest-campus-spice',
        name: 'CampusSpice Kitchen',
        cuisine: 'North Indian • Thalis',
        description: 'Homestyle dal makhani, paneer curries, and hearty campus thalis cooked fresh before each delivery window.',
        pickupLocation: 'Adityapur Market Hub, Stall 14',
        prepTimeMinutes: 18,
        rating: 4.5,
        accent: '#EA580C',
        acceptingOrders: 1,
      },
      {
        id: 'rest-bowl-republic',
        name: 'Bowl Republic',
        cuisine: 'Rice Bowls • Asian',
        description: 'Protein-packed teriyaki, rajma, and burnt garlic rice bowls designed for quick exam-week eating.',
        pickupLocation: 'Main Gate Plaza, Unit 3',
        prepTimeMinutes: 15,
        rating: 4.6,
        accent: '#059669',
        acceptingOrders: 1,
      },
      {
        id: 'rest-dakshin-express',
        name: 'Dakshin Express',
        cuisine: 'South Indian • Tiffin',
        description: 'Crisp masala dosas, mini idli boxes, and comforting curd rice meals for light study lunches.',
        pickupLocation: 'Station Road Arcade, Shop 8',
        prepTimeMinutes: 14,
        rating: 4.4,
        accent: '#D97706',
        acceptingOrders: 1,
      },
      {
        id: 'rest-wrap-stack',
        name: 'Wrap & Stack Cafe',
        cuisine: 'Rolls • Sandwiches',
        description: 'Grilled kathi rolls, loaded paneer wraps, and cold coffee combos for late-evening library sprints.',
        pickupLocation: 'Student Plaza Annex, Unit 6',
        prepTimeMinutes: 12,
        rating: 4.3,
        accent: '#2563EB',
        acceptingOrders: 1,
      },
    ];

    const insertRest = db.prepare(`
      INSERT INTO restaurants (
        id, provider, provider_restaurant_id, name, cuisine, description,
        pickup_location, prep_time_minutes, rating, campus_service_area,
        active, accepting_orders, image_accent, data_source, created_at, updated_at
      ) VALUES (?, 'demo', NULL, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 'demo', ?, ?)
    `);
    for (const r of restaurants) {
      insertRest.run(
        r.id, r.name, r.cuisine, r.description, r.pickupLocation,
        r.prepTimeMinutes, r.rating, 'NIT Jamshedpur (All Hostels)',
        r.acceptingOrders, r.accent, nowIso, nowIso
      );
    }

    // 4. Menu Items
    const menuItems = [
      // CampusSpice Kitchen
      { id: 'item-cs-1', restId: 'rest-campus-spice', name: 'Homestyle Paneer Thali', desc: 'Shahi paneer, dal tadka, jeera rice, 3 rotis, salad & raita.', price: 14900, cat: 'Thalis', tags: ['veg', 'high-protein'], periods: ['lunch', 'dinner'], passEligible: 1, avail: 1 },
      { id: 'item-cs-2', restId: 'rest-campus-spice', name: 'Executive Veg Deluxe Thali', desc: 'Dal makhani, seasonal sabzi, pulao, 2 butter naan & gulab jamun.', price: 16900, cat: 'Thalis', tags: ['veg'], periods: ['lunch', 'dinner'], passEligible: 1, avail: 1 },
      { id: 'item-cs-3', restId: 'rest-campus-spice', name: 'Homestyle Chicken Curry Combo', desc: 'Slow-cooked chicken curry with steamed rice and 2 tawa rotis.', price: 17900, cat: 'Combos', tags: ['non-veg', 'high-protein'], periods: ['lunch', 'dinner'], passEligible: 1, avail: 1 },
      { id: 'item-cs-4', restId: 'rest-campus-spice', name: 'Rajma Chawal Bowl', desc: 'Punjabi rajma simmered with ginger served over basmati rice.', price: 11900, cat: 'Bowls', tags: ['veg', 'comfort'], periods: ['lunch'], passEligible: 1, avail: 1 },
      { id: 'item-cs-5', restId: 'rest-campus-spice', name: 'Chole Kulche Platter', desc: 'Spiced Amritsari chole with 2 soft butter kulchas and pickled onions.', price: 12900, cat: 'Combos', tags: ['veg'], periods: ['lunch', 'dinner'], passEligible: 0, avail: 1 },
      { id: 'item-cs-6', restId: 'rest-campus-spice', name: 'Special Kadhai Mushroom', desc: 'Currently sold out for today — demo unavailable item state.', price: 15900, cat: 'Mains', tags: ['veg'], periods: ['dinner'], passEligible: 0, avail: 0 },

      // Bowl Republic
      { id: 'item-br-1', restId: 'rest-bowl-republic', name: 'Paneer Tikka Rice Bowl', desc: 'Smoky paneer tikka, spiced makhani gravy, herbed rice & mint chutney.', price: 15900, cat: 'Rice Bowls', tags: ['veg', 'high-protein'], periods: ['lunch', 'dinner'], passEligible: 1, avail: 1 },
      { id: 'item-br-2', restId: 'rest-bowl-republic', name: 'Chilli Garlic Noodles & Manchurian', desc: 'Wok-tossed noodles with crisp veg manchurian balls.', price: 14900, cat: 'Asian Bowls', tags: ['veg', 'spicy'], periods: ['dinner'], passEligible: 1, avail: 1 },
      { id: 'item-br-3', restId: 'rest-bowl-republic', name: 'Teriyaki Chicken Power Bowl', desc: 'Glazed chicken thigh, jasmine rice, charred broccoli & sesame seeds.', price: 18900, cat: 'Rice Bowls', tags: ['non-veg', 'high-protein'], periods: ['lunch', 'dinner'], passEligible: 1, avail: 1 },
      { id: 'item-br-4', restId: 'rest-bowl-republic', name: 'Burrito Bean & Corn Bowl', desc: 'Mexican spiced rice, black beans, sweet corn salsa & curd dip.', price: 14500, cat: 'Power Bowls', tags: ['veg', 'gluten-free'], periods: ['lunch'], passEligible: 1, avail: 1 },
      { id: 'item-br-5', restId: 'rest-bowl-republic', name: 'Iced Lemon Peach Tea', desc: 'Chilled brewed tea with lemon and light peach syrup.', price: 6900, cat: 'Beverages', tags: ['veg', 'vegan'], periods: ['lunch', 'dinner'], passEligible: 0, avail: 1 },

      // Dakshin Express
      { id: 'item-de-1', restId: 'rest-dakshin-express', name: 'Masala Dosa Meal Box', desc: 'Crisp dosa with potato masala, sambar, coconut & tomato chutneys.', price: 10900, cat: 'Dosas', tags: ['veg', 'vegan'], periods: ['lunch', 'dinner'], passEligible: 1, avail: 1 },
      { id: 'item-de-2', restId: 'rest-dakshin-express', name: 'Ghee Podi Mini Idli Bowl', desc: '10 mini idlis tossed in aromatic podi masala and desi ghee.', price: 9900, cat: 'Tiffin', tags: ['veg'], periods: ['lunch'], passEligible: 1, avail: 1 },
      { id: 'item-de-3', restId: 'rest-dakshin-express', name: 'South Indian Curd Rice & Vada', desc: 'Tempered cooling curd rice with crispy medu vada and pickle.', price: 11500, cat: 'Meals', tags: ['veg', 'light'], periods: ['lunch', 'dinner'], passEligible: 1, avail: 1 },
      { id: 'item-de-4', restId: 'rest-dakshin-express', name: 'Filter Coffee Flask (250ml)', desc: 'Freshly decoction-brewed Madras filter coffee.', price: 7900, cat: 'Beverages', tags: ['veg'], periods: ['lunch', 'dinner'], passEligible: 0, avail: 1 },

      // Wrap & Stack Cafe
      { id: 'item-ws-1', restId: 'rest-wrap-stack', name: 'Double Paneer Kathi Roll', desc: 'Charred paneer, onions, bell peppers & mint mayo in flaky paratha.', price: 12900, cat: 'Rolls', tags: ['veg', 'high-protein'], periods: ['lunch', 'dinner'], passEligible: 1, avail: 1 },
      { id: 'item-ws-2', restId: 'rest-wrap-stack', name: 'Chicken Tikka Cheese Wrap', desc: 'Juicy tikka pieces, melted cheddar & jalapeno ranch.', price: 14900, cat: 'Rolls', tags: ['non-veg'], periods: ['dinner'], passEligible: 1, avail: 1 },
      { id: 'item-ws-3', restId: 'rest-wrap-stack', name: 'Smoked Veg Club Sandwich', desc: 'Triple-layer grilled sandwich with peri-peri fries.', price: 13900, cat: 'Sandwiches', tags: ['veg'], periods: ['lunch', 'dinner'], passEligible: 0, avail: 1 },
      { id: 'item-ws-4', restId: 'rest-wrap-stack', name: 'Cold Brew Study Fuel', desc: 'Smooth chilled coffee with a hint of vanilla.', price: 8900, cat: 'Beverages', tags: ['veg'], periods: ['lunch', 'dinner'], passEligible: 0, avail: 1 },
    ];

    const insertItem = db.prepare(`
      INSERT INTO menu_items (
        id, restaurant_id, provider_item_id, name, description, price_minor,
        currency, category, dietary_tags_json, meal_period_tags_json,
        is_available, is_pass_eligible, availability_checked_at, source, created_at, updated_at
      ) VALUES (?, ?, NULL, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?, 'demo', ?, ?)
    `);
    for (const m of menuItems) {
      insertItem.run(
        m.id, m.restId, m.name, m.desc, m.price, m.cat,
        JSON.stringify(m.tags), JSON.stringify(m.periods),
        m.avail, m.passEligible, nowIso, nowIso, nowIso
      );
    }

    // 5. Users & Students
    const studentPwdHash = hashPassword(DEMO_ACCOUNTS.student.password);
    const partnerPwdHash = hashPassword(DEMO_ACCOUNTS.restaurant.password);
    const opsPwdHash = hashPassword(DEMO_ACCOUNTS.operations.password);

    const insertUser = db.prepare(`
      INSERT INTO users (id, email, password_hash, role, full_name, restaurant_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertUser.run('user-student-1', DEMO_ACCOUNTS.student.email, studentPwdHash, 'student', 'Aarav Sharma', null, nowIso, nowIso);
    insertUser.run('user-student-2', DEMO_ACCOUNTS.student2.email, studentPwdHash, 'student', 'Priya Verma', null, nowIso, nowIso);
    insertUser.run('user-student-3', DEMO_ACCOUNTS.student3.email, studentPwdHash, 'student', 'Rohan Das', null, nowIso, nowIso);
    insertUser.run('user-student-4', 'ananya.student@demo.campusbite.local', studentPwdHash, 'student', 'Ananya Roy', null, nowIso, nowIso);
    insertUser.run('user-partner-1', DEMO_ACCOUNTS.restaurant.email, partnerPwdHash, 'restaurant_partner', 'Vikram Mehta', 'rest-campus-spice', nowIso, nowIso);
    insertUser.run('user-partner-2', DEMO_ACCOUNTS.restaurant2.email, partnerPwdHash, 'restaurant_partner', 'Neha Kapoor', 'rest-bowl-republic', nowIso, nowIso);
    insertUser.run('user-ops-1', DEMO_ACCOUNTS.operations.email, opsPwdHash, 'operations_admin', 'Siddharth Rao', null, nowIso, nowIso);

    const insertStudent = db.prepare(`
      INSERT INTO students (
        id, user_id, full_name, email, phone, campus_id, hostel_id,
        dietary_preferences_json, spice_preference, allergies, onboarding_completed, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    insertStudent.run('stu-1', 'user-student-1', 'Aarav Sharma', DEMO_ACCOUNTS.student.email, '+91 90000 00101', campusId, 'hostel-b', JSON.stringify(['veg', 'high-protein']), 'medium', 'None', nowIso, nowIso);
    insertStudent.run('stu-2', 'user-student-2', 'Priya Verma', DEMO_ACCOUNTS.student2.email, '+91 90000 00102', campusId, 'hostel-a', JSON.stringify(['veg']), 'mild', 'Peanuts', nowIso, nowIso);
    insertStudent.run('stu-3', 'user-student-3', 'Rohan Das', DEMO_ACCOUNTS.student3.email, '+91 90000 00103', campusId, 'hostel-b', JSON.stringify(['non-veg']), 'spicy', 'None', nowIso, nowIso);
    insertStudent.run('stu-4', 'user-student-4', 'Ananya Roy', 'ananya.student@demo.campusbite.local', '+91 90000 00104', campusId, 'hostel-c', JSON.stringify(['veg', 'light']), 'mild', 'None', nowIso, nowIso);

    // 6. Delivery Slots (12 days starting today so 7-day passes always fit)
    const insertSlot = db.prepare(`
      INSERT INTO delivery_slots (
        id, campus_id, hostel_id, service_date, meal_period, label,
        start_at, end_at, capacity, reserved_count, status, provenance, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo', ?, ?)
    `);

    const slotIdFor = (hostelId: string, dateKey: string, code: string) =>
      `slot-${hostelId}-${dateKey}-${code}`;

    for (let dayOffset = 0; dayOffset < 12; dayOffset++) {
      const dateKey = addDaysToDateKey(todayKey, dayOffset);
      for (const h of hostels) {
        for (const period of ['lunch', 'dinner'] as const) {
          for (const win of DELIVERY_WINDOWS[period]) {
            const id = slotIdFor(h.id, dateKey, win.code);
            const startAt = localDateTimeToIso(dateKey, win.startHour, win.startMin, tz);
            const endAt = localDateTimeToIso(dateKey, win.endHour, win.endMin, tz);
            // Default capacity 18; make one tomorrow dinner slot at Hostel D intentionally full for UX demos
            let capacity = 18;
            let reservedCount = 0;
            let status: 'open' | 'full' = 'open';
            if (dayOffset === 1 && h.id === 'hostel-d' && win.code === '19:30-20:00') {
              capacity = 10;
              reservedCount = 10;
              status = 'full';
            }
            insertSlot.run(
              id, campusId, h.id, dateKey, period, win.label,
              startAt, endAt, capacity, reservedCount, status, nowIso, nowIso
            );
          }
        }
      }
    }

    // 7. Simulated Delivery Partners
    const insertPartner = db.prepare(`
      INSERT INTO delivery_partners (
        id, display_name, code, vehicle_type, provider, provider_partner_id,
        availability_status, max_batch_capacity, is_simulated, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'demo', NULL, ?, ?, 1, ?, ?)
    `);
    insertPartner.run('rider-1', 'Karan Kumar (Simulated)', 'SIM-R01', 'EV Scooter', 'available', 6, nowIso, nowIso);
    insertPartner.run('rider-2', 'Meera Singh (Simulated)', 'SIM-R02', 'EV Scooter', 'available', 6, nowIso, nowIso);
    insertPartner.run('rider-3', 'Arjun Verma (Simulated)', 'SIM-R03', 'E-Cycle', 'available', 5, nowIso, nowIso);
    insertPartner.run('rider-4', 'Deepak Nair (Simulated)', 'SIM-R04', 'EV Scooter', 'offline', 6, nowIso, nowIso);

    // Helper to reserve slot & insert order
    const insertOrderStmt = db.prepare(`
      INSERT INTO orders (
        id, booking_ref, student_id, restaurant_id, campus_id, hostel_id, delivery_slot_id,
        order_type, source, provider_order_id, status, rejection_reason,
        subtotal_minor, taxes_minor, delivery_fee_minor, discount_minor, total_minor,
        currency, scheduled_for, release_at, special_instructions, is_simulated_release,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'demo', NULL, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, 1, ?, ?)
    `);
    const insertOrderItemStmt = db.prepare(`
      INSERT INTO order_items (
        id, order_id, menu_item_id, item_name_snapshot, unit_price_minor_snapshot,
        quantity, item_total_minor, customizations_snapshot_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
    `);
    const insertEventStmt = db.prepare(`
      INSERT INTO status_events (
        id, entity_type, entity_id, previous_status, new_status,
        actor_id, actor_role, reason, metadata_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertPaymentStmt = db.prepare(`
      INSERT INTO payments (
        id, student_id, order_id, meal_pass_id, provider, provider_payment_id,
        amount_minor, currency, status, is_simulated, failure_reason, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'demo_payments', ?, ?, 'INR', ?, 1, NULL, ?, ?)
    `);

    const menuById = new Map(menuItems.map((m) => [m.id, m]));
    const bumpSlot = (slotId: string) => {
      db.prepare(`
        UPDATE delivery_slots
        SET reserved_count = reserved_count + 1,
            status = CASE WHEN reserved_count + 1 >= capacity THEN 'full' ELSE 'open' END,
            updated_at = ?
        WHERE id = ? AND reserved_count < capacity
      `).run(nowIso, slotId);
    };

    const seedOrder = (params: {
      id: string;
      ref: string;
      studentId: string;
      hostelId: string;
      dateKey: string;
      windowCode: string;
      restaurantId: string;
      status: string;
      itemIds: Array<{ id: string; qty: number }>;
      instructions?: string;
      orderType?: 'campus_slot' | 'meal_pass_redemption';
      rejectionReason?: string;
    }) => {
      const slotId = slotIdFor(params.hostelId, params.dateKey, params.windowCode);
      const slot = db.prepare('SELECT start_at FROM delivery_slots WHERE id = ?').get(slotId) as { start_at: string };
      const resolvedItems = params.itemIds.map(({ id, qty }) => {
        const m = menuById.get(id)!;
        return { id: m.id, name: m.name, unitPriceMinor: m.price, quantity: qty };
      });
      const totals = calculateOrderTotals({
        items: resolvedItems,
        gstRatePercent: DEMO_POLICIES.gstRatePercent,
        deliveryFeeMinor:
          params.orderType === 'meal_pass_redemption'
            ? DEMO_POLICIES.mealPassDeliveryFeeMinor
            : DEMO_POLICIES.campusSlotDeliveryFeeMinor,
      });
      const releaseAt = new Date(
        new Date(slot.start_at).getTime() - DEMO_POLICIES.scheduledReleaseLeadMinutes * 60_000
      ).toISOString();

      insertOrderStmt.run(
        params.id, params.ref, params.studentId, params.restaurantId, campusId,
        params.hostelId, slotId, params.orderType ?? 'campus_slot',
        params.status, params.rejectionReason ?? null,
        totals.subtotalMinor, totals.taxesMinor, totals.deliveryFeeMinor,
        totals.discountMinor, totals.totalMinor,
        slot.start_at, releaseAt, params.instructions ?? null, nowIso, nowIso
      );

      resolvedItems.forEach((it, idx) => {
        insertOrderItemStmt.run(
          `oi-${params.id}-${idx + 1}`, params.id, it.id, it.name,
          it.unitPriceMinor, it.quantity, it.unitPriceMinor * it.quantity
        );
      });

      bumpSlot(slotId);

      insertEventStmt.run(
        `ev-${params.id}-1`, 'order', params.id, null, params.status,
        'user-student-1', 'student', 'Seeded demo order', JSON.stringify({ seeded: true }), nowIso
      );

      if (params.orderType !== 'meal_pass_redemption') {
        insertPaymentStmt.run(
          `pay-${params.id}`, params.studentId, params.id, null,
          `DEMO-TXN-${params.ref}`, totals.totalMinor, 'succeeded', nowIso, nowIso
        );
      }
    };

    // 8. Seed Orders (Feasible batch group + incompatible candidates for Scenario 3!)
    // Group A (FEASIBLE): CampusSpice Kitchen -> Hostel B -> Tomorrow 12:30-13:00 (3 compatible orders)
    seedOrder({
      id: 'ord-seed-1', ref: 'CB-1001', studentId: 'stu-1', hostelId: 'hostel-b',
      dateKey: tomorrowKey, windowCode: '12:30-13:00', restaurantId: 'rest-campus-spice',
      status: 'accepted', itemIds: [{ id: 'item-cs-1', qty: 1 }],
      instructions: 'Less spicy dal please.',
    });
    seedOrder({
      id: 'ord-seed-2', ref: 'CB-1002', studentId: 'stu-3', hostelId: 'hostel-b',
      dateKey: tomorrowKey, windowCode: '12:30-13:00', restaurantId: 'rest-campus-spice',
      status: 'preparing', itemIds: [{ id: 'item-cs-3', qty: 1 }],
      instructions: 'Extra onion salad.',
    });
    seedOrder({
      id: 'ord-seed-3', ref: 'CB-1003', studentId: 'stu-1', hostelId: 'hostel-b',
      dateKey: tomorrowKey, windowCode: '12:30-13:00', restaurantId: 'rest-campus-spice',
      status: 'booked', itemIds: [{ id: 'item-cs-4', qty: 1 }],
    });

    // Incompatible orders for demo clarity in Batch Preview:
    // - Different restaurant (Bowl Republic -> Hostel B -> Tomorrow 12:30-13:00)
    seedOrder({
      id: 'ord-seed-4', ref: 'CB-1004', studentId: 'stu-3', hostelId: 'hostel-b',
      dateKey: tomorrowKey, windowCode: '12:30-13:00', restaurantId: 'rest-bowl-republic',
      status: 'accepted', itemIds: [{ id: 'item-br-3', qty: 1 }],
      instructions: 'Sesame on the side.',
    });
    // - Different hostel (CampusSpice -> Hostel A -> Tomorrow 12:30-13:00)
    seedOrder({
      id: 'ord-seed-5', ref: 'CB-1005', studentId: 'stu-2', hostelId: 'hostel-a',
      dateKey: tomorrowKey, windowCode: '12:30-13:00', restaurantId: 'rest-campus-spice',
      status: 'accepted', itemIds: [{ id: 'item-cs-2', qty: 1 }],
    });
    // - Different slot window (CampusSpice -> Hostel B -> Tomorrow 13:00-13:30)
    seedOrder({
      id: 'ord-seed-6', ref: 'CB-1006', studentId: 'stu-3', hostelId: 'hostel-b',
      dateKey: tomorrowKey, windowCode: '13:00-13:30', restaurantId: 'rest-campus-spice',
      status: 'booked', itemIds: [{ id: 'item-cs-1', qty: 1 }, { id: 'item-cs-5', qty: 1 }],
    });
    // - Already delivered (CampusSpice -> Hostel A -> Today 12:30-13:00)
    seedOrder({
      id: 'ord-seed-7', ref: 'CB-1007', studentId: 'stu-2', hostelId: 'hostel-a',
      dateKey: todayKey, windowCode: '12:30-13:00', restaurantId: 'rest-campus-spice',
      status: 'delivered', itemIds: [{ id: 'item-cs-1', qty: 1 }],
    });
    // - Rejected example
    seedOrder({
      id: 'ord-seed-8', ref: 'CB-1008', studentId: 'stu-4', hostelId: 'hostel-c',
      dateKey: tomorrowKey, windowCode: '19:30-20:00', restaurantId: 'rest-campus-spice',
      status: 'rejected', itemIds: [{ id: 'item-cs-6', qty: 1 }],
      rejectionReason: 'Menu item temporarily sold out.',
    });
    // - Bowl Republic compatible pair at Hostel A (Tomorrow dinner)
    seedOrder({
      id: 'ord-seed-9', ref: 'CB-1009', studentId: 'stu-2', hostelId: 'hostel-a',
      dateKey: tomorrowKey, windowCode: '19:30-20:00', restaurantId: 'rest-bowl-republic',
      status: 'accepted', itemIds: [{ id: 'item-br-1', qty: 1 }],
    });
    seedOrder({
      id: 'ord-seed-10', ref: 'CB-1010', studentId: 'stu-4', hostelId: 'hostel-c',
      dateKey: tomorrowKey, windowCode: '12:30-13:00', restaurantId: 'rest-dakshin-express',
      status: 'ready_for_pickup', itemIds: [{ id: 'item-de-1', qty: 2 }],
    });
    // - Today dinner order ready for campus tracking
    seedOrder({
      id: 'ord-seed-11', ref: 'CB-1011', studentId: 'stu-1', hostelId: 'hostel-b',
      dateKey: todayKey, windowCode: '19:30-20:00', restaurantId: 'rest-wrap-stack',
      status: 'preparing', itemIds: [{ id: 'item-ws-1', qty: 1 }, { id: 'item-ws-4', qty: 1 }],
    });

    // 9. Existing completed batch (for Hostel A history/metrics)
    const batchId = 'batch-seed-1';
    const slotTodayA = slotIdFor('hostel-a', todayKey, '12:30-13:00');
    db.prepare(`
      INSERT INTO batches (
        id, batch_code, campus_id, restaurant_id, hostel_id, delivery_slot_id,
        status, assigned_delivery_partner_id, planned_order_count,
        compatibility_notes, created_by, is_simulated, created_at, updated_at
      ) VALUES (?, 'BCH-100', ?, 'rest-campus-spice', 'hostel-a', ?, 'delivered', 'rider-3', 1, 'Seeded completed demo batch', 'user-ops-1', 1, ?, ?)
    `).run(batchId, campusId, slotTodayA, nowIso, nowIso);
    db.prepare(`
      INSERT INTO batch_orders (batch_id, order_id, sequence_number, created_at)
      VALUES (?, 'ord-seed-7', 1, ?)
    `).run(batchId, nowIso);

    // 10. Seed Exam Week Meal Passes (1 active 5-day for Aarav, 1 active 7-day for Priya)
    const passStart = addDaysToDateKey(todayKey, 1);
    const pass5End = addDaysToDateKey(passStart, 4);
    const pass7End = addDaysToDateKey(passStart, 6);

    db.prepare(`
      INSERT INTO meal_passes (
        id, pass_code, student_id, campus_id, hostel_id, restaurant_id,
        plan_days, meal_selection, default_menu_item_lunch_id, default_menu_item_dinner_id,
        preferred_lunch_window, preferred_dinner_window, start_date, end_date,
        status, total_entitlements, remaining_entitlements, price_minor, currency,
        terms_version, is_demo_payment, created_at, updated_at
      ) VALUES (?, 'MP-501', 'stu-1', ?, 'hostel-b', 'rest-campus-spice',
        5, 'lunch', 'item-cs-1', NULL, '12:30-13:00', NULL, ?, ?,
        'active', 5, 5, 54900, 'INR', ?, 1, ?, ?)
    `).run('pass-seed-1', campusId, passStart, pass5End, DEMO_POLICIES.termsVersion, nowIso, nowIso);

    insertPaymentStmt.run(
      'pay-pass-seed-1', 'stu-1', null, 'pass-seed-1',
      'DEMO-PAY-MP501', 54900, 'succeeded', nowIso, nowIso
    );

    const insertScheduledMeal = db.prepare(`
      INSERT INTO scheduled_meals (
        id, meal_pass_id, student_id, restaurant_id, menu_item_id, meal_name_snapshot,
        hostel_id, delivery_slot_id, service_date, meal_period, status, cutoff_at,
        linked_order_id, skip_reason, rescheduled_from_date, rescheduled_from_slot_id,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, NULL, ?, ?)
    `);

    for (let i = 0; i < 5; i++) {
      const dateKey = addDaysToDateKey(passStart, i);
      const slotId = slotIdFor('hostel-b', dateKey, '12:30-13:00');
      const slot = db.prepare('SELECT start_at FROM delivery_slots WHERE id = ?').get(slotId) as { start_at: string };
      const cutoffAt = new Date(
        new Date(slot.start_at).getTime() - DEMO_POLICIES.skipCutoffMinutes * 60_000
      ).toISOString();
      const isSkipped = i === 2;
      insertScheduledMeal.run(
        `sm-seed-1-${i + 1}`, 'pass-seed-1', 'stu-1', 'rest-campus-spice',
        'item-cs-1', 'Homestyle Paneer Thali', 'hostel-b', slotId, dateKey,
        'lunch', isSkipped ? 'skipped' : 'scheduled', cutoffAt,
        isSkipped ? 'Lab session ran late (demo example)' : null, nowIso, nowIso
      );
      if (!isSkipped) {
        bumpSlot(slotId);
      }
    }

    // Second seeded 7-day pass (Priya Verma at Hostel A, lunch & dinner, Bowl Republic)
    db.prepare(`
      INSERT INTO meal_passes (
        id, pass_code, student_id, campus_id, hostel_id, restaurant_id,
        plan_days, meal_selection, default_menu_item_lunch_id, default_menu_item_dinner_id,
        preferred_lunch_window, preferred_dinner_window, start_date, end_date,
        status, total_entitlements, remaining_entitlements, price_minor, currency,
        terms_version, is_demo_payment, created_at, updated_at
      ) VALUES (?, 'MP-701', 'stu-2', ?, 'hostel-a', 'rest-bowl-republic',
        7, 'both', 'item-br-4', 'item-br-2', '13:00-13:30', '20:00-20:30', ?, ?,
        'active', 14, 14, 139900, 'INR', ?, 1, ?, ?)
    `).run('pass-seed-2', campusId, passStart, pass7End, DEMO_POLICIES.termsVersion, nowIso, nowIso);

    insertPaymentStmt.run(
      'pay-pass-seed-2', 'stu-2', null, 'pass-seed-2',
      'DEMO-PAY-MP701', 139900, 'succeeded', nowIso, nowIso
    );

    for (let i = 0; i < 7; i++) {
      const dateKey = addDaysToDateKey(passStart, i);
      for (const period of ['lunch', 'dinner'] as const) {
        const winCode = period === 'lunch' ? '13:00-13:30' : '20:00-20:30';
        const menuId = period === 'lunch' ? 'item-br-4' : 'item-br-2';
        const menuName = period === 'lunch' ? 'Burrito Bean & Corn Bowl' : 'Chilli Garlic Noodles & Manchurian';
        const slotId = slotIdFor('hostel-a', dateKey, winCode);
        const slot = db.prepare('SELECT start_at FROM delivery_slots WHERE id = ?').get(slotId) as { start_at: string };
        const cutoffAt = new Date(
          new Date(slot.start_at).getTime() - DEMO_POLICIES.skipCutoffMinutes * 60_000
        ).toISOString();
        insertScheduledMeal.run(
          `sm-seed-2-${i + 1}-${period}`, 'pass-seed-2', 'stu-2', 'rest-bowl-republic',
          menuId, menuName, 'hostel-a', slotId, dateKey,
          period, 'scheduled', cutoffAt, null, nowIso, nowIso
        );
        bumpSlot(slotId);
      }
    }

    // 11. Notifications (simulated reminders)
    const insertNotif = db.prepare(`
      INSERT INTO notifications (id, user_id, title, message, category, is_simulated, read_at, created_at)
      VALUES (?, ?, ?, ?, ?, 1, NULL, ?)
    `);
    insertNotif.run(
      'notif-1', 'user-student-1',
      'Upcoming CampusSlot tomorrow',
      'Booking CB-1001 from CampusSpice Kitchen is accepted for Hostel B (12:30–1:00 PM).',
      'booking', nowIso
    );
    insertNotif.run(
      'notif-2', 'user-student-1',
      'Meal Pass Reminder (Simulated)',
      'Your 5-Day Lunch Pass MP-501 starts tomorrow. Skip cutoff is 2 hours before each delivery window (IST).',
      'reminder', nowIso
    );
    insertNotif.run(
      'notif-3', 'user-partner-1',
      '3 scheduled orders queued for Hostel B',
      'Tomorrow 12:30–1:00 PM window has confirmed CampusSlot demand ready for prep planning.',
      'operations', nowIso
    );
  });

  seedTiffinData(db, now);

  return { seeded: true, todayKey };
}
