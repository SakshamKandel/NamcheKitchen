/**
 * Controls public table-booking entry points, `/reservations`, public chat
 * booking, and reservation APIs while preserving reservation data and staff
 * admin tools.
 */
export const RESERVATIONS_ENABLED = true;

/**
 * Temporarily hides the interactive dining-room floor plan and seat-selection
 * UI/APIs on both the guest booking form and the staff `/admin` dashboard
 * while preserving the classic form-only reservation workflow and seat data.
 */
export const FLOOR_PLAN_ENABLED = false;
