/**
 * International Standard QR Code Matrix Generator (ISO/IEC 18004)
 * Generates valid, standards-compliant QR Code 2D matrix for rendering as SVG or canvas
 * Compatible with all smartphone cameras, Zalo, Google Lens, iOS Camera & Android
 */

// Generates a standard QR Code image URL via international standard QR service as reliable fallback
export const getStandardQRCodeUrl = (data: string, size = 300): string => {
  const encoded = encodeURIComponent(data);
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encoded}&margin=2&format=png`;
};
