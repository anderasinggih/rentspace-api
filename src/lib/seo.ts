import { normalizePhoneTo08 } from "./whatsapp-format";

export function slugifySeo(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
}

export function buildWhatsAppOrderUrl(phone: string, message: string): string {
  const normalized = normalizePhoneTo08(phone);
  const digits = normalized
    ? `62${normalized.slice(1)}`
    : phone.replace(/[^0-9]/g, "");
  const cleanDigits = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  if (!cleanDigits) {
    return "#";
  }
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`;
}

export function formatDurationLabelId(hours: number): string {
  if (hours >= 24 && hours % 24 === 0) {
    const days = hours / 24;
    return days === 1 ? "24 Jam (1 Hari)" : `${days} Hari (${hours} Jam)`;
  }
  return `${hours} Jam`;
}

export function buildCanonicalUrl(baseUrl: string, path: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (!cleanBase) {
    return cleanPath;
  }
  return `${cleanBase}${cleanPath === "/" ? "" : cleanPath}`;
}

export function buildLocalBusinessJsonLd(input: {
  name: string;
  description: string;
  url: string;
  telephone: string;
  address: string;
  city?: string | null;
  priceRange?: string | null;
}): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: input.name,
    description: input.description,
    url: input.url,
    telephone: input.telephone,
    ...(input.priceRange ? { priceRange: input.priceRange } : {}),
    address: {
      "@type": "PostalAddress",
      streetAddress: input.address,
      ...(input.city ? { addressLocality: input.city } : {}),
      addressCountry: "ID",
    },
  };
}

export function buildProductJsonLd(input: {
  name: string;
  brand: string;
  description: string;
  url: string;
  lowPrice: number;
  highPrice: number;
  offerCount: number;
  available: boolean;
}): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    brand: {
      "@type": "Brand",
      name: input.brand,
    },
    description: input.description,
    url: input.url,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "IDR",
      lowPrice: input.lowPrice,
      highPrice: input.highPrice,
      offerCount: input.offerCount,
      availability: input.available
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
    },
  };
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; url: string }>
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function buildFaqJsonLd(
  items: Array<{ question: string; answer: string }>
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}
