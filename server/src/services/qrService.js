import QRCode from 'qrcode';
import { v2 as cloudinary } from 'cloudinary';

export function configureCloudinary() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) return false;
  cloudinary.config({ cloud_name: CLOUDINARY_CLOUD_NAME, api_key: CLOUDINARY_API_KEY, api_secret: CLOUDINARY_API_SECRET, secure: true });
  return true;
}

export async function createQr(registrationId, token) {
  const base = (
    process.env.PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL}`
      : 'http://localhost:5000')
  ).trim().replace(/\/+$/, '');
  const verificationUrl = `${base}/api/registrations/verify/${token}`;
  const buffer = await QRCode.toBuffer(verificationUrl, {
    type: 'png', width: 720, margin: 3, errorCorrectionLevel: 'H',
    color: { dark: '#2B1A30', light: '#FFFFFF' }
  });
  let upload = null;
  if (configureCloudinary()) {
    try {
     upload = await new Promise((resolve, reject) => {
  const stream = cloudinary.uploader.upload_stream({
    folder: 'utsav-registrations/utsav-2027',
    public_id: registrationId,
    resource_type: 'image',
    overwrite: true,
    format: 'png',
    timeout: 12000
  }, (error, result) => error ? reject(error) : resolve(result));

  stream.end(buffer);
});
    } catch (error) {
      // QR buffer remains usable for email if the optional media host is temporarily unavailable.
      console.error('Cloudinary upload failed; continuing with generated QR buffer:', error.message);
    }
  }
  return { buffer, imageUrl: upload?.secure_url || null, publicId: upload?.public_id || null, verificationUrl };
}
