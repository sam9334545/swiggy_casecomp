import type { DbInstance } from '../../db/database.js';
import type { Order, OrderItem, OrderStatus, OrderType, DataSource } from '../../../shared/types.js';
import { getStatusEventsForEntity } from '../audit/auditService.js';

const ORDER_BASE_SELECT = `
  SELECT
    o.*,
    s.full_name AS student_name,
    r.name AS restaurant_name,
    r.pickup_location AS pickup_location,
    h.name AS hostel_name,
    ds.label AS slot_label,
    ds.service_date AS slot_service_date,
    ds.start_at AS slot_start_at,
    ds.end_at AS slot_end_at,
    b.id AS batch_id,
    b.batch_code AS batch_code
  FROM orders o
  JOIN students s ON s.id = o.student_id
  JOIN restaurants r ON r.id = o.restaurant_id
  JOIN hostels h ON h.id = o.hostel_id
  JOIN delivery_slots ds ON ds.id = o.delivery_slot_id
  LEFT JOIN batch_orders bo ON bo.order_id = o.id
  LEFT JOIN batches b ON b.id = bo.batch_id
`;

function mapOrderRow(
  row: Record<string, unknown>,
  items: OrderItem[],
  includeHistory: boolean,
  db: DbInstance
): Order {
  const id = String(row.id);
  return {
    id,
    bookingRef: String(row.booking_ref),
    studentId: String(row.student_id),
    studentName: row.student_name ? String(row.student_name) : undefined,
    restaurantId: String(row.restaurant_id),
    restaurantName: row.restaurant_name ? String(row.restaurant_name) : undefined,
    pickupLocation: row.pickup_location ? String(row.pickup_location) : undefined,
    campusId: String(row.campus_id),
    hostelId: String(row.hostel_id),
    hostelName: row.hostel_name ? String(row.hostel_name) : undefined,
    deliverySlotId: String(row.delivery_slot_id),
    slotLabel: row.slot_label ? String(row.slot_label) : undefined,
    slotServiceDate: row.slot_service_date ? String(row.slot_service_date) : undefined,
    slotStartAt: row.slot_start_at ? String(row.slot_start_at) : undefined,
    slotEndAt: row.slot_end_at ? String(row.slot_end_at) : undefined,
    orderType: row.order_type as OrderType,
    source: row.source as DataSource,
    providerOrderId: row.provider_order_id ? String(row.provider_order_id) : null,
    status: row.status as OrderStatus,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    subtotalMinor: Number(row.subtotal_minor),
    taxesMinor: Number(row.taxes_minor),
    deliveryFeeMinor: Number(row.delivery_fee_minor),
    discountMinor: Number(row.discount_minor),
    totalMinor: Number(row.total_minor),
    currency: String(row.currency),
    scheduledFor: String(row.scheduled_for),
    releaseAt: row.release_at ? String(row.release_at) : null,
    specialInstructions: row.special_instructions ? String(row.special_instructions) : null,
    isSimulatedRelease: Boolean(row.is_simulated_release),
    batchId: row.batch_id ? String(row.batch_id) : null,
    batchCode: row.batch_code ? String(row.batch_code) : null,
    items,
    statusHistory: includeHistory ? getStatusEventsForEntity(db, 'order', id) : undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function loadItemsForOrders(db: DbInstance, orderIds: string[]): Map<string, OrderItem[]> {
  const map = new Map<string, OrderItem[]>();
  if (orderIds.length === 0) return map;
  const placeholders = orderIds.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`)
    .all(...orderIds) as Array<Record<string, unknown>>;
  for (const r of rows) {
    const orderId = String(r.order_id);
    const list = map.get(orderId) ?? [];
    list.push({
      id: String(r.id),
      orderId,
      menuItemId: String(r.menu_item_id),
      itemNameSnapshot: String(r.item_name_snapshot),
      unitPriceMinorSnapshot: Number(r.unit_price_minor_snapshot),
      quantity: Number(r.quantity),
      itemTotalMinor: Number(r.item_total_minor),
      customizationsSnapshot: r.customizations_snapshot_json
        ? (JSON.parse(String(r.customizations_snapshot_json)) as Record<string, unknown>)
        : null,
    });
    map.set(orderId, list);
  }
  return map;
}

export function getOrderById(db: DbInstance, id: string, includeHistory = true): Order | null {
  const row = db
    .prepare(`${ORDER_BASE_SELECT} WHERE o.id = ?`)
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  const itemsMap = loadItemsForOrders(db, [id]);
  return mapOrderRow(row, itemsMap.get(id) ?? [], includeHistory, db);
}

export interface OrderFilterParams {
  studentId?: string;
  restaurantId?: string;
  campusId?: string;
  hostelId?: string;
  deliverySlotId?: string;
  serviceDate?: string;
  status?: string;
  itemQuery?: string;
}

export function queryOrders(db: DbInstance, filters: OrderFilterParams = {}): Order[] {
  const where: string[] = [];
  const params: Array<string> = [];

  if (filters.studentId) {
    where.push('o.student_id = ?');
    params.push(filters.studentId);
  }
  if (filters.restaurantId) {
    where.push('o.restaurant_id = ?');
    params.push(filters.restaurantId);
  }
  if (filters.campusId) {
    where.push('o.campus_id = ?');
    params.push(filters.campusId);
  }
  if (filters.hostelId) {
    where.push('o.hostel_id = ?');
    params.push(filters.hostelId);
  }
  if (filters.deliverySlotId) {
    where.push('o.delivery_slot_id = ?');
    params.push(filters.deliverySlotId);
  }
  if (filters.serviceDate) {
    where.push('ds.service_date = ?');
    params.push(filters.serviceDate);
  }
  if (filters.status) {
    where.push('o.status = ?');
    params.push(filters.status);
  }

  const sql = `${ORDER_BASE_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ds.start_at ASC, o.created_at DESC`;
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  const ids = rows.map((r) => String(r.id));
  const itemsMap = loadItemsForOrders(db, ids);

  let orders = rows.map((r) => mapOrderRow(r, itemsMap.get(String(r.id)) ?? [], false, db));
  if (filters.itemQuery?.trim()) {
    const q = filters.itemQuery.trim().toLowerCase();
    orders = orders.filter(
      (o) =>
        o.bookingRef.toLowerCase().includes(q) ||
        o.items.some((it) => it.itemNameSnapshot.toLowerCase().includes(q))
    );
  }
  return orders;
}
