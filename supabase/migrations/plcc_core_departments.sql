-- PLCC Core Departments (Dec 2026): the church's official list, shown as ministries in Tribes.
-- Each ministry gets one starter team so members can "Request to join" (Tribes needs a team to join).
-- Leaders can rename or add teams in Canaan → Teams. Safe to run more than once.
INSERT INTO public.ministries (name, description) VALUES
  ('Worship and Music (Choir / Praise Team)', 'Leads the congregation in spirit-filled, contemporary, or traditional praise and worship through singing and musical instruments. Led by Babra Katusiime.'),
  ('Prayer and Intercession', 'Organizes corporate prayer meetings, night vigils, fasting programs, and stands in the gap for church leadership and members. Led by Ps. Jesca.'),
  ('Ushering and Protocol', 'Greets members and visitors, seats the congregation, maintains order and decorum during services, and manages special guests. Led by Mrs. Bagonza Grace.'),
  ('Evangelism and Outreach', 'Coordinates soul-winning campaigns, neighborhood or street outreach, and follow-ups for new converts. Led by Sydney Ndugga.'),
  ('Christian Education / Discipleship', 'Teaches foundational biblical doctrines, baptismal classes, and new converts induction. Led by Apostle Hiire.'),
  ('Children’s Ministry (Children’s Church)', 'Nurtures and teaches biblical principles, memory verses, and moral values tailored to younger kids. Led by Mrs. Mukisa Phiona.'),
  ('Youth and Young Adults', 'Focuses on spiritual growth, mentoring, social activities, and guidance for teenagers and young adults.'),
  ('Men’s and Women’s Fellowships', 'Equips men and women through targeted conferences, prayer groups, and community support. Led by Eva Musia.'),
  ('Media, Technical and Communication', 'Manages live streaming, audio/visual mixing, sound PA systems, projection, and church social media pages. Led by Bagonza Derrick.'),
  ('Sound and Lighting', 'Manages the sound and lighting to ensure clarity for both the church and the online audience. Led by Andrew Lian.'),
  ('Hospitality and Welfare', 'Prepares refreshments, cares for first-timers, and extends practical assistance, food, or clothing to needy members. Led by Ninsiima Carol.'),
  ('Sanctuary Keepers / Sanitation', 'Maintains physical cleanliness, hygiene, and neat arrangement of the church hall and facilities. Led by Samalie Namyalo.'),
  ('Sanctuary Keepers / Physical', 'Keeps the physical infrastructure habitable and systems running, with no broken facilities, and ensures repairs and modifications of the building are made whenever due. Led by Kitumba Emma.'),
  ('Finance and Treasury', 'Handles tithes, offerings, budgeting, bookkeeping, and financial accountability. Led by Sandra Namuswe.'),
  ('Security and Safety', 'Ensures the physical safety of the congregation, manages parking, and guards church property during events. Led by John Nangiibwa.'),
  ('Technical and Facilities', 'Looks after the church’s technical equipment and facilities. Led by Daniel Kaggwa.')
ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description, updated_at = now();

INSERT INTO public.teams (name, description, category, icon_name, ministry_id)
SELECT t.team, t.blurb, 'Ministry', t.icon, m.id
FROM (VALUES
  ('Worship and Music (Choir / Praise Team)', 'Choir and Praise Team', 'Singers and musicians who lead worship.', 'Sparkles'),
  ('Prayer and Intercession', 'Prayer Team', 'Intercessors for prayer meetings, vigils and fasting.', 'Heart'),
  ('Ushering and Protocol', 'Ushers and Protocol Team', 'Welcoming, seating and order during services.', 'Users'),
  ('Evangelism and Outreach', 'Outreach Team', 'Soul-winning, street outreach and new-convert follow-up.', 'Users'),
  ('Christian Education / Discipleship', 'Discipleship Team', 'Teaching, baptism classes and new-convert induction.', 'Star'),
  ('Children’s Ministry (Children’s Church)', 'Children’s Church Team', 'Teachers and helpers for Children’s Church.', 'Heart'),
  ('Youth and Young Adults', 'Youth Team', 'Mentoring and activities for teens and young adults.', 'Users'),
  ('Men’s and Women’s Fellowships', 'Men’s Fellowship', 'Fellowship, prayer and support for men.', 'Users'),
  ('Men’s and Women’s Fellowships', 'Women’s Fellowship', 'Fellowship, prayer and support for women.', 'Users'),
  ('Media, Technical and Communication', 'Media Team', 'Live streaming, projection and social media.', 'Monitor'),
  ('Sound and Lighting', 'Sound and Lighting Team', 'Sound and lighting for the church and online audience.', 'Monitor'),
  ('Hospitality and Welfare', 'Hospitality Team', 'Refreshments, first-timer care and welfare support.', 'Heart'),
  ('Sanctuary Keepers / Sanitation', 'Sanitation Team', 'Cleanliness and arrangement of the church hall.', 'Sparkles'),
  ('Sanctuary Keepers / Physical', 'Physical Facilities Team', 'Repairs and upkeep of the building.', 'ShieldCheck'),
  ('Finance and Treasury', 'Finance Team', 'Supports tithes, offerings and bookkeeping.', 'ShieldCheck'),
  ('Security and Safety', 'Security Team', 'Safety, parking and guarding church property.', 'ShieldCheck'),
  ('Technical and Facilities', 'Technical and Facilities Team', 'Technical equipment and facilities support.', 'Monitor')
) AS t(ministry, team, blurb, icon)
JOIN public.ministries m ON m.name = t.ministry
WHERE NOT EXISTS (SELECT 1 FROM public.teams x WHERE x.ministry_id = m.id AND x.name = t.team);
