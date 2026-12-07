import React, { useState } from 'react';
import { ArrowRight, CalendarDays, Church, GraduationCap, HandHeart, HeartPulse, Send, Sprout, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SITE_ORIGIN } from '../../lib/awcOne';
import { authedFetch } from '../../lib/authedFetch';

export const INVOLVED_PATH = '/get-involved';
const images = '/images/church-programs';
const artwork = {
  worship: `${images}/worship-sunrise.webp`,
  sponsorship: `${images}/child-sponsorship.webp`,
  building: '/images/awc-one/plcc-building-dusk.webp',
};
const programs = [
  { slug: 'child-sponsorship', title: 'Child Sponsorship Program', description: 'Learn how you can support a child’s education and wellbeing through PLCC.', label: 'Explore sponsorship', image: artwork.sponsorship, position: '68% center', Icon: HandHeart },
  { slug: 'building-project', title: 'Church Building Project', description: 'Explore the vision for a church home that can serve generations to come.', label: 'Explore the project', image: artwork.building, position: 'center', Icon: Church },
  { slug: 'community-activities', title: 'Church Community Activities', description: 'Find gatherings, events, and opportunities to serve with the PLCC community.', label: 'Explore activities', image: artwork.worship, position: '78% center', Icon: CalendarDays },
] as const;
export const PROGRAM_PATHS = programs.map(({ slug }) => `${INVOLVED_PATH}/${slug}`);

const panel = 'rounded-3xl border border-[#16251f]/10 bg-[#fffcf6] p-5 shadow-sm sm:p-7';
const serif = { fontFamily: "'Fraunces', Georgia, serif" };
const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#073b29] px-4 py-2 font-bold text-white transition hover:bg-[#125b40] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#946b15]';
const goldAction = action + ' !bg-[#eac568] !text-[#16251f] hover:!bg-[#f0d489]';
const input = 'mt-1 block w-full rounded-xl border border-[#16251f]/20 bg-[#f4efe5] px-3 py-2.5 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#946b15]';

function InquiryForm({ name, email }: { name: string; email: string }) {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');
  return (
    <section className={panel} aria-labelledby="sponsorship-inquiry-title">
      <h2 id="sponsorship-inquiry-title" className="flex items-center gap-3 text-2xl font-semibold" style={serif}>
        <HandHeart className="shrink-0 text-[#8b6418]" aria-hidden /> Inquire about sponsorship
      </h2>
      {status === 'sent' ? (
        <p className="mt-5 rounded-xl bg-[#e8f0e8] p-4" role="status">Your inquiry was sent to the church.</p>
      ) : (
        <form className="mt-5 space-y-4" onSubmit={async (event) => {
          event.preventDefault();
          if (status === 'sending') return;
          const values = Object.fromEntries(new FormData(event.currentTarget));
          setStatus('sending');
          setError('');
          try {
            const response = await authedFetch('/api/vault?resource=ops&action=sponsorship-inquiry', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(values),
            });
            const result = await response.json().catch(() => null);
            if (!response.ok || !result?.ok) throw new Error(result?.error || 'Could not send your inquiry. Please try again.');
            setStatus('sent');
          } catch (err) {
            setError((err as Error).message);
            setStatus('error');
          }
        }}>
          <label className="block text-sm font-bold">Name <input className={input} name="name" autoComplete="name" required minLength={2} maxLength={120} defaultValue={name} /></label>
          <label className="block text-sm font-bold">Phone (optional) <input className={input} name="phone" type="tel" autoComplete="tel" placeholder="+256 772 000000" maxLength={40} /></label>
          <label className="block text-sm font-bold">Email <input className={input} name="email" type="email" autoComplete="email" required maxLength={254} defaultValue={email} /></label>
          <label className="block text-sm font-bold">Message <textarea className={input} name="message" rows={5} minLength={10} maxLength={2000} required placeholder="Tell us how you’d like to help or ask a question about the program." /></label>
          {status === 'error' && <p className="text-sm font-semibold text-red-800" role="alert">{error}</p>}
          <button type="submit" className={goldAction + ' disabled:opacity-60'} disabled={status === 'sending'}>
            <Send size={17} aria-hidden /> {status === 'sending' ? 'Sending…' : 'Send inquiry'}
          </button>
        </form>
      )}
    </section>
  );
}

function Sponsorship({ name, email }: { name: string; email: string }) {
  const areas = [
    { title: 'Education', text: 'Ask about supporting school-related needs.', Icon: GraduationCap },
    { title: 'Care & Wellbeing', text: 'Learn how the program supports children and families.', Icon: HeartPulse },
    { title: 'A Brighter Future', text: 'Find out what it means to become a sponsor.', Icon: Sprout },
  ];
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <InquiryForm name={name} email={email} />
      <section className={panel}>
        <h2 className="text-3xl font-semibold" style={serif}>Program overview</h2>
        <p className="mt-3 leading-relaxed">Ask the PLCC team how sponsorship works, what support is needed, and how to get started.</p>
        <ul className="mt-5 grid gap-3 sm:grid-cols-3">
          {areas.map(({ title, text, Icon }) => (
            <li className="rounded-2xl bg-[#f4efe5] p-4" key={title}>
              <Icon className="text-[#926716]" aria-hidden />
              <h3 className="mt-2 font-bold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed">{text}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function BuildingProject() {
  const contact = `${SITE_ORIGIN}/contact?topic=building-project#church-inquiry`;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className={panel}>
        <h2 className="text-3xl font-semibold" style={serif}>Our vision</h2>
        <p className="mt-3 leading-relaxed">A church home for worship, ministry, and community life for generations to come.</p>
        <ul className="mt-5 space-y-2 font-semibold">
          {['Worship and fellowship', 'Children and youth ministry', 'Ministry and community outreach'].map((item) => <li key={item} className="flex gap-3"><span aria-hidden className="text-[#926716]">•</span>{item}</li>)}
        </ul>
      </section>
      <section className={panel}>
        <h2 className="text-3xl font-semibold" style={serif}>Project updates & support</h2>
        <p className="mt-3 leading-relaxed">Contact PLCC for the latest plans, progress, and timeline. The team can also explain how to pray, volunteer, or support the project.</p>
        <a className={action + ' mt-5'} href={contact}>Ask about the project <ArrowRight size={17} aria-hidden /></a>
      </section>
    </div>
  );
}

function CommunityActivities({ canViewCalendar, onCommunity }: { canViewCalendar: boolean; onCommunity: () => void }) {
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <section className={panel}>
        <CalendarDays className="text-[#926716]" aria-hidden />
        <h2 className="mt-3 text-3xl font-semibold" style={serif}>Upcoming gatherings</h2>
        <p className="mt-3 leading-relaxed">See event dates, locations, and registration details in the church calendar.</p>
        {canViewCalendar ? <Link to="/events/overview" className={action + ' mt-5'}>View church calendar <ArrowRight size={17} aria-hidden /></Link>
          : <a href={`${SITE_ORIGIN}/events`} className={action + ' mt-5'}>View church calendar <ArrowRight size={17} aria-hidden /></a>}
      </section>
      <section className={panel}>
        <Users className="text-[#926716]" aria-hidden />
        <h2 className="mt-3 text-3xl font-semibold" style={serif}>Find your community</h2>
        <p className="mt-3 leading-relaxed">Open Tribes to connect with groups and take part in church life.</p>
        <button type="button" onClick={onCommunity} className={action + ' mt-5'}>Open Tribes <ArrowRight size={17} aria-hidden /></button>
      </section>
    </div>
  );
}

export function PlccPrograms({ pathname, name, email, canViewCalendar, onCommunity }: {
  pathname: string;
  name: string;
  email: string;
  canViewCalendar: boolean;
  onCommunity: () => void;
}) {
  const program = programs.find(({ slug }) => pathname === `${INVOLVED_PATH}/${slug}`);
  const title = program?.title || 'Get Involved at PLCC';
  return (
    <>
      <header className="relative isolate overflow-hidden bg-[#073525] text-[#fffaf0]">
        <img className="absolute inset-0 -z-20 h-full w-full object-cover" src={program?.image || artwork.worship} alt="" style={{ objectPosition: program?.position || 'center' }} />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#031b13]/95 via-[#072e21]/65 to-[#072e21]/10" aria-hidden />
        <div className="mx-auto flex min-h-[230px] w-full max-w-[1320px] flex-col justify-center px-5 py-8 sm:min-h-[285px] sm:px-10">
          <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-2 text-sm font-semibold text-[#f3d580]">
            <Link className="underline underline-offset-4" to="/launcher">Home</Link>
            <span aria-hidden>›</span>
            {program ? <Link className="underline underline-offset-4" to={INVOLVED_PATH}>Get Involved</Link> : <span aria-current="page">Get Involved</span>}
          </nav>
          <h1 className="max-w-3xl text-[clamp(2.15rem,5vw,4rem)] font-semibold leading-[1.05]" style={serif}>{title}</h1>
          <p className="mt-3 max-w-xl text-base font-medium text-white sm:text-lg">{program?.description || 'Serve, support, build, and grow together.'}</p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
        {!program && (
          <ul className="grid gap-4 md:grid-cols-3">
            {programs.map(({ slug, title: cardTitle, description, label, image, position, Icon }) => (
              <li key={slug} className="flex overflow-hidden rounded-3xl border border-[#16251f]/10 bg-[#fffcf6] shadow-sm md:flex-col 2xl:flex-row">
                <img className="w-[30%] min-w-0 object-cover md:h-36 md:w-full 2xl:h-auto 2xl:w-[30%]" src={image} alt="" style={{ objectPosition: position }} />
                <div className="flex flex-1 flex-col p-4 sm:p-5">
                  <Icon className="text-[#926716]" size={25} aria-hidden />
                  <h2 className="mt-2 text-xl font-bold leading-tight">{cardTitle}</h2>
                  <p className="mb-4 mt-2 flex-1 text-sm leading-relaxed">{description}</p>
                  <Link className={action + ' self-start text-sm'} to={`${INVOLVED_PATH}/${slug}`}>{label} <ArrowRight size={16} aria-hidden /></Link>
                </div>
              </li>
            ))}
          </ul>
        )}
        {program?.slug === 'child-sponsorship' && <Sponsorship name={name} email={email} />}
        {program?.slug === 'building-project' && <BuildingProject />}
        {program?.slug === 'community-activities' && <CommunityActivities canViewCalendar={canViewCalendar} onCommunity={onCommunity} />}
      </main>
    </>
  );
}
