import { admissionPhotoStatus, matchesSignupContact } from '../../lib/admissionPhoto.js';

export async function handleAdmissionPhoto(req: any, res: any, admin: any, userId: string) {
  res.setHeader('Cache-Control', 'private, no-store');
  const { data: applicant, error } = await admin.from('users').select('*').eq('id', userId).maybeSingle();
  if (error) return res.status(503).json({error:'Could not check the profile photo. Try again.'});
  const status = admissionPhotoStatus(applicant);
  if (applicant?.role !== 'PENDING' || !status.required) {
    return res.status(req.method === 'GET' ? 200 : 403).json({ required:false });
  }
  const proofs = await admin.from('signup_contact_verifications').select('method,contact').eq('user_id', userId);
  if (proofs.error) return res.status(503).json({error:'Could not check contact verification.'});
  const verified = (proofs.data || []).some(proof => matchesSignupContact(applicant, proof));
  if (req.method === 'GET') {
    return res.status(200).json({...status, verified, submitted:Boolean(applicant.notification_prefs?.onboarding?.completedAt)});
  }
  if (req.method !== 'POST') return res.status(405).json({error:'Method not allowed.'});
  if (!verified) return res.status(403).json({error:'Verify your email or phone before uploading a photo.'});
  if (status.waived) return res.status(409).json({error:'Admissions has granted a photo exception.'});

  const image = typeof req.body?.image === 'string' ? req.body.image : '';
  if (image.length > 4_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) {
    return res.status(400).json({error:'Choose a JPG, PNG or WebP image under 3 MB.'});
  }
  let jpeg: Buffer;
  try {
    const { default:sharp } = await import('sharp');
    const photo = sharp(Buffer.from(image, 'base64'), {limitInputPixels:25_000_000});
    const metadata = await photo.metadata();
    if (!['jpeg','png','webp'].includes(metadata.format || '')) throw new Error('Unsupported image');
    jpeg = await photo.rotate().resize(640,640,{fit:'inside',withoutEnlargement:true}).jpeg({quality:84}).toBuffer();
  } catch {
    return res.status(400).json({error:'Choose a readable JPG, PNG or WebP photo.'});
  }
  const path = `admission-photos/${crypto.randomUUID()}.jpg`;
  const bucket = admin.storage.from('avatars');
  const upload = await bucket.upload(path,jpeg,{contentType:'image/jpeg',upsert:false});
  if (upload.error) return res.status(503).json({error:'Could not upload your photo. Try again.'});
  const url = bucket.getPublicUrl(path).data.publicUrl;
  let update = admin.from('users').update({admission_photo_url:url, admission_photo_reason:null})
    .eq('id',userId).eq('role','PENDING').eq('admission_photo_waived',false);
  update = status.url ? update.eq('admission_photo_url', status.url) : update.is('admission_photo_url',null);
  update = status.reason ? update.eq('admission_photo_reason',status.reason) : update.is('admission_photo_reason',null);
  const saved = await update.select('id').maybeSingle();
  if (saved.error || !saved.data) {
    await bucket.remove([path]);
    return res.status(409).json({error:'Your application changed. Reload and upload your photo again.'});
  }
  const oldPath = status.url?.match(/\/admission-photos\/([a-f0-9-]+\.jpg)$/i)?.[1];
  if (oldPath) await bucket.remove([`admission-photos/${oldPath}`]);
  if (applicant.notification_prefs?.onboarding?.completedAt) {
    const { notifyApplicantReady } = await import('./signupVerification.js');
    await notifyApplicantReady(admin, userId);
  }
  return res.status(200).json({url});
}
