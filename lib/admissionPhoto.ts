export function admissionPhotoStatus(applicant: any) {
  const required = applicant?.admission_photo_required === true;
  const waived = applicant?.admission_photo_waived === true;
  const url = applicant?.admission_photo_url || null;
  const reason = applicant?.admission_photo_reason || null;
  const completed = Boolean(applicant?.notification_prefs?.onboarding?.completedAt);
  return { required, waived, url, reason, ready: !required || (completed && (waived || Boolean(url && !reason))) };
}

export function matchesSignupContact(applicant: any, proof: { method:string; contact:string }) {
  const digits = (value: unknown) => String(value || '').replace(/\D/g, '');
  if (proof.method === 'email') return proof.contact === String(applicant.email || '').trim().toLowerCase();
  return proof.method === 'phone' && Boolean(digits(proof.contact)) && digits(proof.contact) === digits(applicant.phone);
}
