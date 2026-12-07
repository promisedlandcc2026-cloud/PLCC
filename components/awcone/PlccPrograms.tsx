import React from 'react';
import { ArrowUpRight, CalendarDays, Church, HandHeart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SITE_ORIGIN } from '../../lib/awcOne';

const contact = (topic: string) => `${SITE_ORIGIN}/contact?topic=${topic}#church-inquiry`;

export function PlccPrograms({ canViewCalendar }: { canViewCalendar: boolean }) {
  const programs = [
    {
      title: 'Child Sponsorship Program',
      description: 'Ask how sponsorship works and how you can support a child through PLCC.',
      label: 'Ask about sponsorship',
      href: contact('child-sponsorship'),
      Icon: HandHeart,
    },
    {
      title: 'Church Building Project',
      description: 'Ask about building plans, recent progress, and ways to support the project.',
      label: 'Ask about the project',
      href: contact('building-project'),
      Icon: Church,
    },
    {
      title: 'Church Community Activities',
      description: 'Find upcoming gatherings, events, and opportunities to get involved.',
      label: 'See upcoming events',
      href: canViewCalendar ? null : `${SITE_ORIGIN}/events`,
      Icon: CalendarDays,
    },
  ];
  const linkClass = 'mt-4 inline-flex min-h-11 items-center gap-2 self-start font-bold text-[#16422d] underline underline-offset-4';

  return (
    <section id="church-programs" className="scroll-mt-24" aria-labelledby="plcc-programs-title">
      <h2 id="plcc-programs-title" className="font-semibold text-2xl sm:text-3xl" style={{ fontFamily: "'Fraunces', Georgia, serif" }}>
        Get involved at PLCC
      </h2>
      <ul className="mt-4 grid gap-3 md:grid-cols-3">
        {programs.map(({ title, description, label, href, Icon }) => (
          <li key={title} className="flex min-w-0 flex-col rounded-[24px] border border-[#16251f]/10 bg-white p-5 sm:p-6">
            <Icon className="mb-3 text-[#856523]" size={24} aria-hidden />
            <h3 className="font-bold text-lg leading-tight">{title}</h3>
            <p className="mt-2 flex-1 text-sm leading-6 text-[#44564b]">{description}</p>
            {href ? (
              <a className={linkClass} href={href}>{label} <ArrowUpRight size={16} aria-hidden /></a>
            ) : (
              <Link className={linkClass} to="/events/overview">{label}</Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
