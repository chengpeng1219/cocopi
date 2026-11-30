const PRODUCT_BRAND_PATTERN = /MaixCAM\s*2|MaixCam\s*2|MAIXCAM\s*2/g;

export function normalizeProductBrand(value) {
  return String(value ?? '').replace(PRODUCT_BRAND_PATTERN, 'cocopi2');
}
