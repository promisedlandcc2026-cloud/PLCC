import React, {useEffect, useState} from 'react';
import {authedFetch} from '../lib/authedFetch';

type PhotoState = {
  required: boolean;
  waived?: boolean;
  verified?: boolean;
  url?: string | null;
  reason?: string | null;
  submitted?: boolean;
};
const API = '/api/vault?resource=users&subResource=admission-photo';

export default function AdmissionProfilePhoto({onReady}: {onReady?: (ready: boolean) => void}) {
  const [photo, setPhoto] = useState<PhotoState>();
  const [uploaded, setUploaded] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void authedFetch(API).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load your profile photo.');
      if (active) setPhoto(data);
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    onReady?.(Boolean(photo && (!photo.required || (photo.verified && (photo.waived || (photo.url && !photo.reason))))) && !busy);
  }, [photo, busy, onReady]);

  async function upload(file: File) {
    setError('');
    setUploaded(false);
    if (file.size > 3_000_000) {
      setError('Choose a photo under 3 MB.');
      return;
    }
    setBusy(true);
    try {
      const encoded = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
        reader.onerror = () => reject(new Error('Could not read that photo.'));
        reader.readAsDataURL(file);
      });
      const response = await authedFetch(API, {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({image:encoded}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not upload the photo.');
      setPhoto(current => current && {...current,url:data.url,reason:null});
      setUploaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload the photo.');
    } finally { setBusy(false); }
  }

  if (photo && !photo.required) return null;
  return <section className="my-4 space-y-3 rounded-xl border bg-white p-4 text-left text-[#16251f]">
    <h2 className="font-bold">Profile photo</h2>
    {!photo && !error && <p role="status">Checking profile photo…</p>}
    {photo && (!photo.verified ? <div className="text-sm">Sign in using an email or text code to verify your contact before uploading.
        <button type="button" className="ml-2 underline" onClick={() => {setError('');setRefresh(value => value + 1);}}>Check verification</button>
      </div> : photo.waived ? <p className="text-sm">Admissions granted a photo exception.</p> :
      <>
        <p className="text-sm">Choose a recent, clear photo of yourself with your face visible. Your approved photo will appear on your PLCC profile. Contact Admissions if you need an exception.</p>
        {photo.reason && <p role="status" className="whitespace-pre-line rounded-lg bg-amber-50 p-2 text-sm"><strong>Admissions requested a replacement.</strong> {photo.reason}</p>}
        {photo.url && !photo.reason && <img src={photo.url} alt="Your uploaded profile photo" className="h-20 w-20 rounded-full object-cover"/>}
        <label className="block text-sm font-semibold">
          {photo.url ? 'Replace profile photo' : 'Upload profile photo'}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} className="mt-2 block w-full text-sm"
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void upload(file);
            }}/>
        </label>
        {busy && <p role="status">Uploading photo…</p>}
        {photo.url && !photo.reason && !busy && (!photo.submitted || uploaded) &&
          <p role="status" className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-900">
            {photo.submitted ? 'Replacement photo saved. Admissions can review it now.' :
              'Photo saved. Complete your profile and select Submit profile so Admissions can review it.'}
          </p>}
      </>)}
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
  </section>;
}
