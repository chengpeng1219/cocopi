export const COCOPI_HW_TOTAL_MARKER = '__COCOPI_HW_TOTAL__';
export const FOUR_GIGABYTE_MODEL_MIN_BYTES = 3 * 1024 ** 3;

export function parseHardwareTotalBytes(output) {
  const text = String(output || '');
  const pattern = new RegExp(
    `${COCOPI_HW_TOTAL_MARKER}\\s+(\\d+)`,
    'm'
  );
  const match = text.match(pattern);
  if (!match) return 0;
  const value = Number(match[1]);
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

export function allowsFourGigabyteModels(deviceInfo) {
  const totalBytes = Number(deviceInfo?.hardwareTotalBytes);
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) return true;
  return totalBytes >= FOUR_GIGABYTE_MODEL_MIN_BYTES;
}
