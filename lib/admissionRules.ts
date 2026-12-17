/**
 * PLCC ONE Member Admissions Center (Dec 17 2026).
 * The admission rules in one place, shared by the server (which enforces them), the page and the tests.
 * The database triggers guard verification and photos a second time.
 */
export type AdmissionStatus = 'verify' | 'photo' | 'duplicate' | 'ready';
export type PhotoState = { required: boolean; waived: boolean; url: string | null; reason: string | null; ready: boolean };

export const STATUS_LABEL: Record<AdmissionStatus, string> = {
  verify: 'Awaiting verification',
  photo: 'Awaiting profile photo',
  duplicate: 'Possible duplicate',
  ready: 'Ready to admit',
};

export const DELETE_REASONS = [
  'Duplicate registration',
  'Did not complete onboarding',
  'Suspicious or fake account',
  'Applicant asked to be removed',
  'Test account',
  'Other',
] as const;

export const RECOVERY_DAYS = 30;
export const REMINDER_HOURS = 24;
export const MAX_BULK_DELETE = 25;
export const MAX_BULK_REMIND = 50;
export const DAY_MS = 86_400_000;

/** A usable photo, an authorized exception, or an account from before photos were required. */
export function photoSatisfied(photo: PhotoState): boolean {
  return !photo.required || photo.waived || Boolean(photo.url && !photo.reason);
}

/** What the applicant still has to do, ignoring duplicates. */
export function outstanding(verified: boolean, photo: PhotoState): Exclude<AdmissionStatus, 'duplicate'> {
  return !verified ? 'verify' : photoSatisfied(photo) ? 'ready' : 'photo';
}

export function admissionStatus(verified: boolean, photo: PhotoState, hasDuplicates: boolean): AdmissionStatus {
  return hasDuplicates ? 'duplicate' : outstanding(verified, photo);
}

export type AdmissionPermissions = { admit: boolean; delete: boolean; bulkDelete: boolean };

/** Admissions team admits. Deleting also needs an administrator role; bulk deletion is Super Admin only. */
export function admissionPermissions(role: string | null | undefined, admissionsRight: boolean): AdmissionPermissions {
  const superAdmin = String(role || '').toUpperCase() === 'SUPER_ADMIN';
  const admin = String(role || '').toUpperCase() === 'ADMIN';
  return { admit: superAdmin || admissionsRight, delete: superAdmin || (admin && admissionsRight), bulkDelete: superAdmin };
}

export function reminderText(name: string, need: 'verify' | 'photo', photoReason?: string | null) {
  const hello = `Hello ${name.trim() || 'friend'},`;
  const body = need === 'verify'
    ? ['Thank you for signing up for PLCC ONE. One step is left before Admissions can review your application: please confirm your email address or phone number.',
      'Open PLCC ONE, sign in with the same email or phone number you registered with, and enter the 6-digit code we send you. If you do not see the email, check your Spam folder.',
      'https://one.plccone.org/#/login']
    : ['Thank you for confirming your details on PLCC ONE. Admissions still needs a clear photo of your face before your application can be reviewed.',
      ...(photoReason ? [`Note about your last photo: ${photoReason}`] : []),
      'Sign in to PLCC ONE and add your photo here:',
      'https://one.plccone.org/#/onboarding'];
  return {
    subject: need === 'verify' ? 'Please confirm your PLCC ONE account' : 'Please add your PLCC ONE profile photo',
    text: [hello, ...body, 'If you did not sign up for PLCC ONE, you can ignore this message.', 'Thank you,\nPLCC Admissions'].join('\n\n'),
  };
}

/** One account that looks like the same person. `directory` is the status shown in Canaan → Members. */
export type DuplicateFacts = { status: 'member' | 'waiting'; verified: boolean; directory: string | null };
export type DuplicateVerdict = 'active' | 'member' | 'this_verified' | 'other_verified' | 'both_verified' | 'none';

/** Which copy is the real one? An Active account settles it; after that, a verified contact. */
export function duplicateVerdict(thisVerified: boolean, matches: DuplicateFacts[]): DuplicateVerdict {
  if (matches.some((d) => d.status === 'member' && d.directory === 'Active')) return 'active';
  if (matches.some((d) => d.status === 'member')) return 'member';
  const otherVerified = matches.some((d) => d.verified);
  return thisVerified ? (otherVerified ? 'both_verified' : 'this_verified') : otherVerified ? 'other_verified' : 'none';
}
