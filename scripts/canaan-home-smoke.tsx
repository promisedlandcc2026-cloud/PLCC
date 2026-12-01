import React from 'react';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import HomeHeroBanner, { type HomeNextService } from '../components/Dashboard/HomeHeroBanner';
import { NavContext, type NavContextType } from '../lib/NavContext';
import { Role } from '../types';

function render(role: Role, gatherings: HomeNextService[]) {
  return renderToStaticMarkup(<MemoryRouter><NavContext.Provider value={{ userRole: role } as NavContextType}><HomeHeroBanner greeting="Good morning" userName="Sample" gatherings={gatherings} /></NavContext.Provider></MemoryRouter>);
}
const admin = render(Role.SUPER_ADMIN, [{ title: 'Sunday Worship', whenLabel: 'Sunday, 10:00 AM', dateYmd: '2026-11-22' }, { title: 'Upper Room', whenLabel: 'Wednesday, 5:00 PM' }]);
assert.match(admin, /Sunday Worship/);
assert.match(admin, /Sunday, 10:00 AM/);
assert.match(admin, /canaan-sunrise-road\.png/);
assert.match(admin, /Open check-in/);
assert.match(admin, /Members &amp; households/);
assert.match(admin, /Post Canaan News/);
assert.match(admin, /Send a Tribes alert/);
assert.match(admin, /Previous gathering/);
assert.match(admin, /Pause rotation/);
assert.doesNotMatch(render(Role.MEMBER, [{ title: 'One event', whenLabel: 'Today' }]), /Pause rotation/);
const member = render(Role.MEMBER, []);
assert.doesNotMatch(member, /Members &amp; households|Post Canaan News|Send a Tribes alert/);
assert.match(member, /See upcoming services and events/);
assert.doesNotMatch(member, /10:00 AM/);
console.log('Canaan Home smoke: approved artwork, live-event display, fallback, and role-scoped actions passed.');
