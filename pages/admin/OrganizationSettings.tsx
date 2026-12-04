import React from 'react';
import {
   Building2,
   Camera,
   CheckCircle2,
   Globe,
   Loader2,
   MapPin,
   Phone,
   Search,
   User,
   X,
   AlertCircle,
} from 'lucide-react';
import { logActivity } from '../../lib/logger';
import { canaanOrigin, hostOf } from '../../api/_utils/plccOrigins';

type StaffMember = { id: string; name?: string; email?: string; role?: string };
type Notice = { kind: 'success' | 'error'; text: string } | null;

const inputClass =
   'w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-[15px] font-medium text-ink placeholder:text-gray-400 outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/25';

const Field: React.FC<{ label: string; hint?: string; htmlFor: string; className?: string; children: React.ReactNode }> = ({
   label,
   hint,
   htmlFor,
   className = '',
   children,
}) => (
   <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-ink">
         {label}
      </label>
      {children}
      {hint ? <p className="mt-1.5 text-xs text-gray-500">{hint}</p> : null}
   </div>
);

const Section: React.FC<{ icon: React.ReactNode; title: string; description: string; children: React.ReactNode }> = ({
   icon,
   title,
   description,
   children,
}) => (
   <section className="rounded-2xl border border-gray-200 bg-white shadow-xs">
      <header className="flex items-start gap-3 border-b border-gray-100 px-6 py-5">
         <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-cream text-burgundy">{icon}</div>
         <div>
            <h2 className="text-base font-bold text-ink">{title}</h2>
            <p className="text-sm text-gray-500">{description}</p>
         </div>
      </header>
      <div className="px-6 py-6">{children}</div>
   </section>
);

const initialOf = (name?: string) => (name || '?').trim().charAt(0).toUpperCase() || '?';

const OrganizationSettingsPage: React.FC = () => {
   const [name, setName] = React.useState('');
   const [address, setAddress] = React.useState('');
   const [city, setCity] = React.useState('');
   const [state, setState] = React.useState('');
   const [zip, setZip] = React.useState('');
   const [phone, setPhone] = React.useState('');
   const [website, setWebsite] = React.useState('');
   const [logoUrl, setLogoUrl] = React.useState('');
   const [primaryContactId, setPrimaryContactId] = React.useState<string | null>(null);
   const [staff, setStaff] = React.useState<StaffMember[]>([]);
   const [searchQuery, setSearchQuery] = React.useState('');
   const [isLoading, setIsLoading] = React.useState(true);
   const [isSaving, setIsSaving] = React.useState(false);
   const [notice, setNotice] = React.useState<Notice>(null);

   React.useEffect(() => {
      fetchOrganization();
      fetchStaff();
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, []);

   React.useEffect(() => {
      if (notice?.kind !== 'success') return;
      const t = window.setTimeout(() => setNotice(null), 4000);
      return () => window.clearTimeout(t);
   }, [notice]);

   const fetchStaff = async () => {
      try {
         const res = await fetch('/api/community?resource=chat&subResource=mentors');
         if (res.ok) {
            const data = await res.json();
            const staffList = Array.isArray(data) ? data : data.mentors || data.staff || [];
            setStaff(staffList);
         }
      } catch (e) {
         console.error('Failed to fetch staff', e);
      }
   };

   const fetchOrganization = async () => {
      try {
         setIsLoading(true);
         const res = await fetch('/api/organization', {
            headers: {
               Authorization: `Bearer ${localStorage.getItem('awc_auth_token')}`,
               'x-user-id': localStorage.getItem('awc_user_id') || '',
            },
         });

         if (!res.ok) throw new Error('Fetch failed');
         const org = await res.json();

         if (org) {
            setName(org.name || '');
            setAddress(org.address || org.address_line1 || '');
            setCity(org.city || '');
            setState(org.state || '');
            setZip(org.zip || '');
            setPhone(org.phone || '');
            setWebsite(org.website || '');
            setLogoUrl(org.logo_url || '');
            setPrimaryContactId(org.primary_contact_id || null);
         }
      } catch (err) {
         console.error('Failed to fetch organization settings:', err);
         setNotice({ kind: 'error', text: 'Could not load the organization profile. Refresh the page to try again.' });
      } finally {
         setIsLoading(false);
      }
   };

   const handleSave = async () => {
      const authToken = localStorage.getItem('awc_auth_token');
      const authUserId = localStorage.getItem('awc_user_id');

      if (!authToken || !authUserId) {
         setNotice({ kind: 'error', text: 'Your session has expired. Please sign in again.' });
         return;
      }

      setIsSaving(true);
      setNotice(null);

      try {
         const res = await fetch('/api/organization', {
            method: 'POST',
            headers: {
               'Content-Type': 'application/json',
               Authorization: `Bearer ${authToken}`,
               'x-user-id': authUserId,
            },
            body: JSON.stringify({
               name,
               address,
               city,
               state,
               zip,
               phone,
               website,
               logo_url: logoUrl,
               primary_contact_id: primaryContactId,
            }),
         });

         if (!res.ok) {
            const errorData = await res.json().catch(() => ({}));
            throw new Error(errorData.error || 'Save failed');
         }

         logActivity('Organization Settings Updated', `Updated profile information for ${name}`, 'warning', 'organization', 'settings');
         setNotice({ kind: 'success', text: 'Organization profile saved.' });
         fetchOrganization();
      } catch (err) {
         console.error(err);
         setNotice({ kind: 'error', text: 'Could not save: ' + (err instanceof Error ? err.message : 'Unknown error') });
      } finally {
         setIsSaving(false);
      }
   };

   const onLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onloadend = () => setLogoUrl(reader.result as string);
      reader.readAsDataURL(file);
   };

   const primaryContact = staff.find((s) => s.id === primaryContactId);
   const q = searchQuery.trim().toLowerCase();
   const matches = q
      ? staff.filter((s) => (s.name || '').toLowerCase().includes(q) || (s.email || '').toLowerCase().includes(q)).slice(0, 25)
      : [];
   const locationLine = [address, city, state].filter(Boolean).join(', ');

   if (isLoading) {
      return (
         <div className="flex items-center justify-center gap-2 p-16 text-sm font-medium text-gray-500">
            <Loader2 size={18} className="animate-spin" /> Loading organization profile…
         </div>
      );
   }

   return (
      <div className="mx-auto max-w-5xl space-y-6 pb-24 animate-in fade-in duration-300">
         {/* Header */}
         <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
               <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Organization Profile</h1>
               <p className="mt-1 text-sm text-gray-500">The church's name, contact details and location, as shown across PLCC ONE.</p>
            </div>
            <button
               onClick={handleSave}
               disabled={isSaving}
               className="inline-flex items-center justify-center gap-2 rounded-xl bg-burgundy px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-burgundy-dark disabled:opacity-60"
            >
               {isSaving ? <Loader2 size={16} className="animate-spin" /> : null}
               {isSaving ? 'Saving…' : 'Save changes'}
            </button>
         </div>

         {notice ? (
            <div
               role={notice.kind === 'error' ? 'alert' : 'status'}
               className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
                  notice.kind === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'
               }`}
            >
               {notice.kind === 'success' ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> : <AlertCircle size={18} className="mt-0.5 shrink-0" />}
               <span className="flex-1">{notice.text}</span>
               <button onClick={() => setNotice(null)} aria-label="Dismiss" className="opacity-60 hover:opacity-100">
                  <X size={16} />
               </button>
            </div>
         ) : null}

         <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Summary card */}
            <aside className="lg:col-span-1">
               <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs lg:sticky lg:top-24">
                  <div className="flex flex-col items-center text-center">
                     <label className="group relative cursor-pointer" title="Change logo">
                        <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border border-gray-200 bg-gold-cream text-burgundy">
                           {logoUrl ? <img src={logoUrl} alt="Church logo" className="h-full w-full object-cover" /> : <Building2 size={40} />}
                        </div>
                        <span className="absolute -bottom-1.5 -right-1.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-burgundy text-white shadow transition group-hover:scale-105">
                           <Camera size={15} />
                        </span>
                        <input type="file" accept="image/*" className="sr-only" onChange={onLogoChange} />
                     </label>
                     <p className="mt-2 text-xs text-gray-500">Tap the logo to change it</p>
                     <h3 className="mt-4 text-lg font-bold leading-snug text-ink">{name || 'Church name'}</h3>
                     {locationLine ? <p className="mt-1 text-sm text-gray-500">{locationLine}</p> : null}
                  </div>

                  <dl className="mt-6 space-y-3 border-t border-gray-100 pt-5 text-sm">
                     <div className="flex items-center gap-3">
                        <Phone size={16} className="shrink-0 text-gold" />
                        <dd className="truncate text-ink">{phone || <span className="text-gray-400">No phone added</span>}</dd>
                     </div>
                     <div className="flex items-center gap-3">
                        <Globe size={16} className="shrink-0 text-gold" />
                        <dd className="truncate text-ink">{website || <span className="text-gray-400">No website added</span>}</dd>
                     </div>
                     <div className="flex items-center gap-3">
                        <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
                        <dd className="truncate text-ink">
                           <span className="text-gray-500">PLCC ONE: </span>
                           {hostOf(canaanOrigin())}
                        </dd>
                     </div>
                  </dl>
               </div>
            </aside>

            {/* Form */}
            <div className="space-y-6 lg:col-span-2">
               <Section icon={<Building2 size={20} />} title="Church details" description="Official name and how people reach the church.">
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                     <Field label="Official name" htmlFor="org-name" className="sm:col-span-2">
                        <input id="org-name" type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Promised Land Christian Center" />
                     </Field>
                     <Field label="Phone" htmlFor="org-phone" hint="Include the country code, e.g. +256 …">
                        <input id="org-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} placeholder="+256 700 000000" />
                     </Field>
                     <Field label="Website" htmlFor="org-website">
                        <input id="org-website" type="text" inputMode="url" value={website} onChange={(e) => setWebsite(e.target.value)} className={inputClass} placeholder="www.plccone.org" />
                     </Field>
                  </div>
               </Section>

               <Section icon={<MapPin size={20} />} title="Location" description="Where the church meets.">
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                     <Field label="Street address" htmlFor="org-address" className="sm:col-span-2">
                        <input id="org-address" type="text" value={address} onChange={(e) => setAddress(e.target.value)} className={inputClass} placeholder="Kira-Kitukutwe Trading Center" />
                     </Field>
                     <Field label="City / town" htmlFor="org-city">
                        <input id="org-city" type="text" value={city} onChange={(e) => setCity(e.target.value)} className={inputClass} />
                     </Field>
                     <Field label="District / region" htmlFor="org-state">
                        <input id="org-state" type="text" value={state} onChange={(e) => setState(e.target.value)} className={inputClass} placeholder="Wakiso District" />
                     </Field>
                     <Field label="Postal code" htmlFor="org-zip" hint="Optional">
                        <input id="org-zip" type="text" value={zip} onChange={(e) => setZip(e.target.value)} className={inputClass} />
                     </Field>
                  </div>
               </Section>

               <Section icon={<User size={20} />} title="Primary contact" description="The person who receives official communication and alerts.">
                  {primaryContactId ? (
                     <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                           <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-burgundy text-sm font-bold text-white">
                              {initialOf(primaryContact?.name)}
                           </div>
                           <div className="min-w-0">
                              <p className="truncate font-semibold text-ink">{primaryContact?.name || 'Selected staff member'}</p>
                              <p className="truncate text-xs text-gray-500">{primaryContact?.role || primaryContact?.email || 'Current primary contact'}</p>
                           </div>
                        </div>
                        <button onClick={() => setPrimaryContactId(null)} className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold text-burgundy hover:bg-white">
                           Remove
                        </button>
                     </div>
                  ) : (
                     <p className="mb-4 text-sm text-gray-500">No primary contact selected. Search for a staff member below.</p>
                  )}

                  <div className="relative">
                     <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                     <input
                        type="search"
                        aria-label="Search staff by name or email"
                        placeholder={primaryContactId ? 'Search to choose someone else…' : 'Search staff by name or email…'}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className={`${inputClass} pl-10`}
                     />
                  </div>

                  {q ? (
                     <div className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-gray-200 bg-white">
                        {matches.length === 0 ? (
                           <p className="px-4 py-3 text-sm text-gray-500">No staff match "{searchQuery.trim()}".</p>
                        ) : (
                           matches.map((user) => (
                              <button
                                 key={user.id}
                                 onClick={() => {
                                    setPrimaryContactId(user.id);
                                    setSearchQuery('');
                                 }}
                                 className="flex w-full items-center gap-3 border-b border-gray-100 px-4 py-3 text-left transition last:border-0 hover:bg-gray-50"
                              >
                                 <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold-cream text-sm font-bold text-burgundy">
                                    {initialOf(user.name)}
                                 </div>
                                 <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-ink">{user.name || user.email || 'Staff member'}</p>
                                    <p className="truncate text-xs text-gray-500">{user.role || 'Staff member'}</p>
                                 </div>
                              </button>
                           ))
                        )}
                     </div>
                  ) : null}
               </Section>
            </div>
         </div>

         {/* Save again at the end of the form */}
         <div className="flex justify-end border-t border-gray-200 pt-5">
            <button
               onClick={handleSave}
               disabled={isSaving}
               className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-burgundy px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-burgundy-dark disabled:opacity-60 sm:w-auto sm:py-2.5"
            >
               {isSaving ? <Loader2 size={16} className="animate-spin" /> : null}
               {isSaving ? 'Saving…' : 'Save changes'}
            </button>
         </div>
      </div>
   );
};

export default OrganizationSettingsPage;
