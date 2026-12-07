export function isWaGroupJid(waJid: string | null | undefined): boolean {
  return Boolean(waJid && waJid.trim().endsWith("@g.us"));
}

export function isLegacyNumericId(segment: string): boolean {
  const trimmed = segment.trim();
  if (!/^[1-9][0-9]{0,7}$/.test(trimmed)) {
    return false;
  }
  return true;
}

export function getCustomerProfileHref(phone: string): string {
  const clean = phone.trim();
  return `/customers/${encodeURIComponent(clean)}`;
}

export function getOrderInvoiceHref(bookingCode: string): string {
  const clean = bookingCode.trim();
  return `/orders/${encodeURIComponent(clean)}/invoice`;
}

export function getChatContactSlug(conv: {
  phone: string;
  waJid: string;
}): string {
  const jid = conv.waJid.trim();
  if (jid.endsWith("@g.us")) {
    const groupId = jid.replace(/@g\.us$/i, "");
    return `group-${groupId}`;
  }

  const digits = conv.phone.replace(/\D+/g, "");
  if (digits.startsWith("08") && digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  if (digits.length >= 9 && digits.length <= 15 && !jid.endsWith("@lid")) {
    return digits;
  }

  const jidUser = jid.split("@")[0]?.replace(/[^a-zA-Z0-9_-]/g, "") ?? "";
  if (jid.endsWith("@lid") && jidUser) {
    return `lid-${jidUser}`;
  }
  return digits || jidUser || "unknown";
}

export function getChatThreadHref(
  conv: { phone: string; waJid: string },
  messageId?: number | null
): string {
  const slug = encodeURIComponent(getChatContactSlug(conv));
  if (messageId && Number.isInteger(messageId) && messageId > 0) {
    return `/chat/${slug}?messageId=${messageId}`;
  }
  return `/chat/${slug}`;
}

export function getChatProfileHref(conv: {
  phone: string;
  waJid: string;
}): string {
  const slug = encodeURIComponent(getChatContactSlug(conv));
  return `/chat/${slug}/profile`;
}
