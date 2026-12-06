import QRCode from "qrcode";
import { convertQRIS } from "./converter";
import { parseQRIS } from "./parser";
import { validateQRIS } from "./validator";

export { convertQRIS, parseQRIS, validateQRIS };

export async function generateDynamicQrisDataUrl(
  staticPayload: string,
  amount: number
): Promise<{ dynamicPayload: string; dataUrl: string; merchantName: string }> {
  const check = validateQRIS(staticPayload);
  if (!check.valid) {
    throw new Error(check.errors.join(" "));
  }
  const parsed = parseQRIS(staticPayload);
  const dynamicPayload = convertQRIS(staticPayload, { amount });
  const dataUrl = await QRCode.toDataURL(dynamicPayload, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: "M",
  });
  return {
    dynamicPayload,
    dataUrl,
    merchantName: parsed.merchantName,
  };
}
