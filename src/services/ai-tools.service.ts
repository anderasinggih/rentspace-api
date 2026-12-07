import "server-only";
import {
  handleAssignChatGroups,
  handleCheckUnitAvailability,
  handleUpdateCustomerPersonalization,
  handleValidatePromoCode,
} from "./ai-tools/catalog-crm.tools";
import {
  handleCancelMyBooking,
  handleCreateRentalBooking,
  handleExtendMyBooking,
  handleReopenMyBooking,
  handleRescheduleMyBooking,
  handleSendOrderQris,
} from "./ai-tools/order-lifecycle.tools";
import type { AiToolExecutionInput } from "./ai-tools/shared";

export { RENTAL_AI_FUNCTION_DECLARATIONS } from "./ai-tools/declarations";
export type { QrisAttachment } from "./ai-tools/shared";

const TOOL_HANDLERS: Record<
  string,
  (input: AiToolExecutionInput) => Promise<Record<string, unknown>>
> = {
  check_unit_availability: handleCheckUnitAvailability,
  validate_promo_code: handleValidatePromoCode,
  create_rental_booking: handleCreateRentalBooking,
  send_order_qris: handleSendOrderQris,
  reschedule_my_booking: handleRescheduleMyBooking,
  cancel_my_booking: handleCancelMyBooking,
  reopen_my_booking: handleReopenMyBooking,
  extend_my_booking: handleExtendMyBooking,
  assign_chat_groups: handleAssignChatGroups,
  update_customer_personalization: handleUpdateCustomerPersonalization,
};

export async function executeRentalAiTool(
  input: AiToolExecutionInput
): Promise<Record<string, unknown>> {
  try {
    const handler = TOOL_HANDLERS[input.name];
    if (!handler) {
      return {
        ok: false,
        error: `Tool "${input.name}" tidak dikenal.`,
      };
    }
    return await handler(input);
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Gagal mengeksekusi tool AI.",
    };
  }
}
