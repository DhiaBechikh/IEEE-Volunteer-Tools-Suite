// Seeds the live database with generic summit event data THROUGH THE API —
// the same CRUD surface the team uses. Nothing here bypasses RBAC or URL
// validation; it is data entry, not hardcoding. Idempotent-ish: skips
// creation when a record with the same natural key already exists.
//
// Usage: node scripts/seedDemoData.js   (backend must be running on PORT)
require('dotenv').config();

const API = `http://localhost:${process.env.PORT || 4000}/api`;

async function req(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${JSON.stringify(data)}`);
  return data;
}

// Event runs on configured EVENT_START_DATE: three consecutive days.
function eventDays() {
  const startStr = process.env.EVENT_START_DATE || '2026-11-20';
  const base = new Date(startStr);
  return [0, 1, 2].map((i) => {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
}

async function main() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL/ADMIN_PASSWORD in .env');

  const { token } = await req('/auth/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  const t = { token };
  console.log('Authenticated as admin.');

  // --- Users (one per role, so RBAC can be demonstrated) --------------------
  const existingUsers = await req('/users', t);
  const wantUsers = [
    { fullName: 'Alice Walker', email: 'program@events.local', role: 'PROGRAM_MANAGER' },
    { fullName: 'Frank Jones', email: 'treasurer@events.local', role: 'TREASURER' },
    { fullName: 'Sam Taylor', email: 'logistics@events.local', role: 'LOGISTICS' },
    { fullName: 'Wendy Miller', email: 'media@events.local', role: 'MEDIA' },
    { fullName: 'Lisa Davis', email: 'volunteer@events.local', role: 'VOLUNTEER' },
  ];
  for (const u of wantUsers) {
    if (!existingUsers.some((e) => e.email === u.email)) {
      await req('/users', { method: 'POST', token, body: { ...u, password: 'event-demo-2026' } });
      console.log(`user + ${u.email} (${u.role})`);
    }
  }

  // --- Tracks & venues ------------------------------------------------------
  const existingTracks = await req('/tracks', t);
  const trackDefs = [
    { name: 'Main Hall', description: 'Keynotes, panels and ceremonies', colorCode: '#FF6900' },
    { name: 'Technical', description: 'Autonomous systems, power electronics, embedded computing', colorCode: '#00ABFC' },
    { name: 'Industry', description: 'Workshops and industry showcases', colorCode: '#003783' },
  ];
  const tracks = {};
  for (const td of trackDefs) {
    const found = existingTracks.find((x) => x.name === td.name);
    tracks[td.name] = found || (await req('/tracks', { method: 'POST', token, body: td }));
    if (!found) console.log(`track + ${td.name}`);
  }

  const existingVenues = await req('/venues', t);
  const venueDefs = [
    { name: 'Auditorium A', capacity: 400, locationDetails: 'Main auditorium, ground floor' },
    { name: 'Conference Hall B', capacity: 80, locationDetails: 'Technical wing, 2nd floor' },
    { name: 'Workshop Room 101', capacity: 60, locationDetails: 'Industry wing, 3rd floor' },
  ];
  const venues = {};
  for (const vd of venueDefs) {
    const found = existingVenues.find((x) => x.name === vd.name);
    venues[vd.name] = found || (await req('/venues', { method: 'POST', token, body: vd }));
    if (!found) console.log(`venue + ${vd.name}`);
  }

  // --- Speakers (URLs must survive live reachability probe) -----------------
  const existingSpeakers = await req('/speakers', t);
  const speakerDefs = [
    { fullName: 'Dr. Sarah Johnson', email: 's.johnson@example.edu', organization: 'National Tech University', jobTitle: 'Associate Professor, CS', bio: 'Leads autonomous connected systems research lab.', linkedinUrl: 'https://www.linkedin.com', googleScholarUrl: 'https://scholar.google.com' },
    { fullName: 'Alex Miller', email: 'a.miller@example.com', organization: 'Apex Energy Systems', jobTitle: 'R&D Lead, Battery Systems', bio: 'Over ten years designing pack cooling systems.', portfolioUrl: 'https://github.com' },
    { fullName: 'Prof. Charles Xavier', email: 'c.xavier@example.edu', organization: 'Robotics Institute', jobTitle: 'Professor, Power Electronics', bio: 'Directs the Advanced Power Electronics Lab.', googleScholarUrl: 'https://scholar.google.com' },
    { fullName: 'Elena Rodriguez', email: 'e.rodriguez@example.com', organization: 'NextGen AI Labs', jobTitle: 'Principal Engineer', bio: 'Builds RL agents for live race-strategy optimization.', linkedinUrl: 'https://www.linkedin.com', portfolioUrl: 'https://github.com' },
    { fullName: 'David Clark', email: 'd.clark@example.com', organization: 'CloudScale Networks', jobTitle: 'CTO', bio: 'Scaled a distributed fleet telemetry stack to 40k signals/sec.' },
    { fullName: 'Dr. Maya Patel', email: 'm.patel@example.edu', organization: 'Advanced Telecom Institute', jobTitle: 'Senior Researcher', bio: 'Researches deterministic network slicing for vehicle telemetry.', googleScholarUrl: 'https://scholar.google.com' },
    { fullName: 'Mark Wilson', email: 'm.wilson@example.com', organization: 'Digital Twin Systems', jobTitle: 'Founder', bio: 'Built a real-time digital-twin engine for racing simulation.', portfolioUrl: 'https://github.com' },
    { fullName: 'Dr. Emily Watson', email: 'e.watson@example.edu', organization: 'Materials Science Labs', jobTitle: 'Assistant Professor', bio: 'Works on safety testing protocols for solid-state battery cells.', linkedinUrl: 'https://www.linkedin.com' },
  ];
  const speakers = {};
  for (const sd of speakerDefs) {
    const found = existingSpeakers.find((x) => x.email === sd.email);
    speakers[sd.fullName] = found || (await req('/speakers', { method: 'POST', token, body: sd }));
    if (!found) console.log(`speaker + ${sd.fullName}`);
  }

  // Confirm two speakers to demonstrate cascade workflow
  for (const name of ['Dr. Sarah Johnson', 'Prof. Charles Xavier']) {
    const sp = speakers[name];
    if (sp && sp.status === 'INVITED') {
      await req(`/speakers/${sp.id}/status`, { method: 'PATCH', token, body: { status: 'CONFIRMED' } });
      console.log(`speaker CONFIRMED (cascade fired) ${name}`);
    }
  }

  // --- Sessions -------------------------------------------------------------
  const existingSessions = await req('/sessions', t);
  const days = eventDays();
  const S = (title, dayIdx, startHM, endHM, trackName, venueName, speakerName) => ({
    title,
    sessionDay: days[dayIdx],
    startTime: `${days[dayIdx]}T${startHM}:00`,
    endTime: `${days[dayIdx]}T${endHM}:00`,
    trackId: tracks[trackName].id,
    venueId: venues[venueName].id,
    primarySpeakerId: speakerName ? speakers[speakerName].id : undefined,
  });
  const sessionDefs = [
    S('Opening Keynote: The Future of Autonomous Systems', 0, '09:00', '09:45', 'Main Hall', 'Auditorium A', 'Dr. Sarah Johnson'),
    S('Wide-Bandgap Inverters for Traction Drives', 0, '10:00', '10:40', 'Technical', 'Conference Hall B', 'Prof. Charles Xavier'),
    S('Thermal Management in Fast-Charging Packs', 0, '11:00', '11:40', 'Technical', 'Conference Hall B', null),
    S('5G Network Slicing for Connected Vehicles', 0, '11:00', '11:40', 'Industry', 'Workshop Room 101', null),
    S('Panel: Funding Next-Generation Clean Mobility', 0, '13:30', '14:15', 'Main Hall', 'Auditorium A', null),
    S('Reinforcement Learning for Race Strategy', 1, '09:30', '10:10', 'Technical', 'Conference Hall B', null),
    S('Fleet Telemetry at Scale', 1, '10:30', '11:30', 'Industry', 'Workshop Room 101', null),
    S('Digital Twins for Simulation', 1, '13:00', '14:00', 'Industry', 'Workshop Room 101', null),
    S('Solid-State Battery Safety Standards', 1, '14:30', '15:10', 'Technical', 'Conference Hall B', null),
    S('Keynote: The Next Decade of Mobility Engineering', 2, '09:00', '09:45', 'Main Hall', 'Auditorium A', null),
    S('Panel: Student Hackathon Finalists Pitch', 2, '11:00', '11:45', 'Main Hall', 'Auditorium A', null),
    S('Closing Ceremony & Awards', 2, '16:00', '16:45', 'Main Hall', 'Auditorium A', null),
  ];
  for (const sd of sessionDefs) {
    if (!existingSessions.some((x) => x.title === sd.title)) {
      await req('/sessions', { method: 'POST', token, body: sd });
      console.log(`session + ${sd.title}`);
    }
  }

  // --- Sponsorship tiers, sponsors, sponsorships ----------------------------
  const existingTiers = await req('/sponsorship-tiers', t);
  const tierDefs = [
    { name: 'Platinum', minAmount: 15000, benefitsDescription: 'Naming rights, keynote slot, prime booth' },
    { name: 'Gold', minAmount: 8000, maxAmount: 14999, benefitsDescription: 'Booth + logo on all media' },
    { name: 'Silver', minAmount: 3000, maxAmount: 7999, benefitsDescription: 'Logo on website and program' },
  ];
  const tiers = {};
  for (const td of tierDefs) {
    const found = existingTiers.find((x) => x.name === td.name);
    tiers[td.name] = found || (await req('/sponsorship-tiers', { method: 'POST', token, body: td }));
    if (!found) console.log(`tier + ${td.name}`);
  }

  const existingSponsors = await req('/sponsors', t);
  const sponsorDefs = [
    { companyName: 'Global Tech Foundation', websiteUrl: 'https://example.org' },
    { companyName: 'CloudScale Networks', websiteUrl: 'https://example.com' },
    { companyName: 'Apex Systems', websiteUrl: 'https://example.com' },
    { companyName: 'Innovate Robotics', websiteUrl: 'https://example.com' },
    { companyName: 'NextGen Mobility' },
    { companyName: 'Future Energy Labs' },
    { companyName: 'Vertex Dynamics', websiteUrl: 'https://example.com' },
    { companyName: 'DataFlow Systems', websiteUrl: 'https://example.com' },
  ];
  const sponsors = {};
  for (const sd of sponsorDefs) {
    const found = existingSponsors.find((x) => x.company_name === sd.companyName);
    sponsors[sd.companyName] = found || (await req('/sponsors', { method: 'POST', token, body: sd }));
    if (!found) console.log(`sponsor + ${sd.companyName}`);
  }

  const existingSpons = await req('/sponsorships', t);
  const G = (companyName, tierName, amount, status, portal) => ({ companyName, tierName, amount, status, portal });
  const sponsorshipDefs = [
    G('Global Tech Foundation', 'Gold', 8000, 'FULFILLED', 'https://example.org'),
    G('CloudScale Networks', 'Platinum', 15000, 'FULFILLED', null),
    G('Apex Systems', 'Platinum', 20000, 'APPROVED', null),
    G('Innovate Robotics', 'Gold', 12000, 'UNDER_REVIEW', 'https://example.com'),
    G('NextGen Mobility', 'Silver', 6000, 'UNDER_REVIEW', null),
    G('Future Energy Labs', 'Platinum', 18000, 'APPLIED', null),
    G('Vertex Dynamics', 'Silver', 5000, 'PROSPECT', 'https://example.com'),
    G('DataFlow Systems', 'Gold', 10000, 'PROSPECT', null),
  ];
  for (const gd of sponsorshipDefs) {
    const sponsor = sponsors[gd.companyName];
    if (existingSpons.some((x) => x.sponsor_id === sponsor.id)) continue;
    const created = await req('/sponsorships', {
      method: 'POST', token,
      body: {
        sponsorId: sponsor.id,
        tierId: tiers[gd.tierName].id,
        amount: gd.amount,
        currency: 'USD',
        fundingPortalUrl: gd.portal,
      },
    });
    if (gd.status !== 'PROSPECT') {
      await req(`/sponsorships/${created.id}/status`, {
        method: 'PATCH', token,
        body: { status: gd.status },
      });
    }
    console.log(`sponsorship + ${gd.companyName} (${gd.status})`);
  }

  // --- Tasks ----------------------------------------------------------------
  const existingTasks = await req('/tasks', t);
  const taskDefs = [
    { title: 'Confirm catering headcount with venue', assignedRole: 'LOGISTICS', priority: 'HIGH', dueDate: days[0] },
    { title: 'Finalize sponsor booth floor plan', assignedRole: 'LOGISTICS', priority: 'MEDIUM', dueDate: days[0] },
    { title: 'Print attendee badges', assignedRole: 'LOGISTICS', priority: 'HIGH', dueDate: days[0] },
    { title: 'Reconfirm AV equipment delivery', assignedRole: 'LOGISTICS', priority: 'CRITICAL', dueDate: days[0] },
    { title: 'Publish final program to website', assignedRole: 'MEDIA', priority: 'HIGH', dueDate: days[0] },
    { title: 'Onboard volunteer registration team', assignedRole: 'VOLUNTEER', priority: 'MEDIUM', dueDate: days[0] },
    { title: 'Draft press release for local media', assignedRole: 'MEDIA', priority: 'LOW', dueDate: days[1] },
    { title: 'Test livestream encoder redundancy', assignedRole: 'MEDIA', priority: 'CRITICAL', dueDate: days[0] },
    { title: 'Book airport transfers for keynote speakers', assignedRole: 'LOGISTICS', priority: 'HIGH', dueDate: days[0] },
    { title: 'Rehearse opening ceremony run-of-show', assignedRole: 'PROGRAM_MANAGER', priority: 'MEDIUM', dueDate: days[0] },
  ];
  for (const td of taskDefs) {
    if (!existingTasks.some((x) => x.title === td.title)) {
      await req('/tasks', { method: 'POST', token, body: td });
      console.log(`task + ${td.title}`);
    }
  }

  // --- Departments ----------------------------------------------------------
  const existingDepts = await req('/departments', t);
  const deptDefs = [
    { name: 'Logistics', description: 'Venue, catering, transport, on-site operations', supervisorEmail: 'logistics@events.local' },
    { name: 'Media & PR', description: 'Public site, social channels, press, livestream', supervisorEmail: 'media@events.local' },
    { name: 'Finance', description: 'Sponsorships, budget, reimbursements', supervisorEmail: 'treasurer@events.local' },
    { name: 'Program', description: 'Speaker pipeline, session schedule, tracks', supervisorEmail: 'program@events.local' },
    { name: 'Volunteer Coordination', description: 'Staffing, badge pickup, info desks', supervisorEmail: 'program@events.local' },
  ];
  const depts = {};
  for (const dd of deptDefs) {
    const found = existingDepts.find((x) => x.name === dd.name);
    if (found) {
      depts[dd.name] = found;
    } else {
      const sup = existingUsers.find((u) => u.email === dd.supervisorEmail);
      const created = await req('/departments', {
        method: 'POST', token,
        body: { name: dd.name, description: dd.description, supervisorUserId: sup?.id || null },
      });
      depts[dd.name] = created;
      console.log(`department + ${dd.name}`);
    }
  }

  // Tag unassigned tasks to their obvious department
  const freshTasks = await req('/tasks', t);
  const taskToDept = {
    'Confirm catering headcount with venue': 'Logistics',
    'Reconfirm AV equipment delivery': 'Logistics',
    'Book airport transfers for keynote speakers': 'Logistics',
    'Publish final program to website': 'Media & PR',
    'Draft press release for local media': 'Media & PR',
    'Test livestream encoder redundancy': 'Media & PR',
    'Finalize sponsor booth floor plan': 'Finance',
    'Rehearse opening ceremony run-of-show': 'Program',
    'Onboard volunteer registration team': 'Volunteer Coordination',
  };
  for (const [title, deptName] of Object.entries(taskToDept)) {
    const task = freshTasks.find((x) => x.title === title);
    const dept = depts[deptName];
    if (task && dept && !task.department_id) {
      await req(`/tasks/${task.id}`, { method: 'PATCH', token, body: { departmentId: dept.id } });
      console.log(`task -> department: ${title} => ${deptName}`);
    }
  }

  // --- Finance: categories & expenses ---------------------------------------
  const existingCats = await req('/finance/expense-categories', t);
  const catDefs = [
    { name: 'Catering', description: 'Coffee breaks, lunches, reception' },
    { name: 'Venue', description: 'Rental fees, facilities' },
    { name: 'Equipment', description: 'AV rental, livestream, timing gear' },
    { name: 'Marketing', description: 'Banners, badges, merchandise, promo ads' },
    { name: 'Travel', description: 'Speaker flights, hotel, local transport' },
    { name: 'Printing', description: 'Program books, posters, signage' },
  ];
  const cats = {};
  for (const cd of catDefs) {
    const found = existingCats.find((x) => x.name === cd.name);
    cats[cd.name] = found || (await req('/finance/expense-categories', { method: 'POST', token, body: cd }));
    if (!found) console.log(`expense category + ${cd.name}`);
  }

  const existingExpenses = await req('/finance/expenses', t);
  const expenseDefs = [
    { title: 'Catering — 3-day lunch service', category: 'Catering', department: 'Logistics', vendor: 'Apex Catering Services', amount: 9500, status: 'APPROVED', dueDate: days[0] },
    { title: 'Main Auditorium venue rental', category: 'Venue', department: 'Logistics', vendor: 'Convention Center Ops', amount: 12000, status: 'PAID', dueDate: days[0], paidDate: days[0] },
    { title: 'AV equipment rental (mics, screens)', category: 'Equipment', department: 'Logistics', vendor: 'SoundTech AV Solutions', amount: 3200, status: 'PLANNED', dueDate: null },
    { title: 'Roll-up banners with summit branding', category: 'Marketing', department: 'Media & PR', vendor: 'Metro Print & Media', amount: 1400, status: 'PAID', dueDate: days[0], paidDate: days[0] },
    { title: 'Attendee badge printing', category: 'Printing', department: 'Logistics', vendor: 'Metro Print & Media', amount: 850, status: 'PLANNED', dueDate: days[0] },
    { title: 'Keynote speaker airport transfers', category: 'Travel', department: 'Logistics', vendor: 'City Express Shuttles', amount: 600, status: 'APPROVED', dueDate: days[0] },
    { title: 'Social media ad boost', category: 'Marketing', department: 'Media & PR', vendor: 'Global Ad Networks', amount: 450, status: 'PAID', dueDate: days[0], paidDate: days[0] },
  ];
  for (const ed of expenseDefs) {
    if (!existingExpenses.some((x) => x.title === ed.title)) {
      await req('/finance/expenses', {
        method: 'POST', token,
        body: {
          title: ed.title,
          categoryId: cats[ed.category].id,
          departmentId: depts[ed.department]?.id || null,
          vendorName: ed.vendor,
          amount: ed.amount,
          currency: 'USD',
          status: ed.status,
          dueDate: ed.dueDate,
          paidDate: ed.paidDate || null,
        },
      });
      console.log(`expense + ${ed.title} (${ed.status})`);
    }
  }

  // --- Media: assets & milestones -------------------------------------------
  const existingAssets = await req('/media/assets', t);
  const assetDefs = [
    { name: 'Global Tech Foundation logo (public site)', assetType: 'LOGO', status: 'PUBLISHED', sponsorCompany: 'Global Tech Foundation' },
    { name: 'CloudScale Networks logo (public site)', assetType: 'LOGO', status: 'READY', sponsorCompany: 'CloudScale Networks' },
    { name: 'Apex Systems logo (public site)', assetType: 'LOGO', status: 'IN_PROGRESS', sponsorCompany: 'Apex Systems' },
    { name: 'Official summit rulebook PDF', assetType: 'RULEBOOK', status: 'IN_PROGRESS', notes: 'v0.9 in review with Program Chair' },
    { name: 'Opening keynote banner', assetType: 'BANNER', status: 'READY' },
    { name: 'Aftermovie teaser cut', assetType: 'VIDEO', status: 'NOT_STARTED' },
    { name: 'Press kit — sponsor one-pagers', assetType: 'PRESS_KIT', status: 'NOT_STARTED' },
  ];
  for (const ad of assetDefs) {
    if (!existingAssets.some((x) => x.name === ad.name)) {
      const sp = ad.sponsorCompany ? sponsors[ad.sponsorCompany] : null;
      await req('/media/assets', {
        method: 'POST', token,
        body: {
          name: ad.name,
          assetType: ad.assetType,
          status: ad.status,
          relatedSponsorId: sp?.id || null,
          notes: ad.notes || null,
        },
      });
      console.log(`media asset + ${ad.name} (${ad.status})`);
    }
  }

  const existingMilestones = await req('/media/milestones', t);
  const milestoneDefs = [
    { title: 'Announce speaker lineup', milestoneDate: days[0], status: 'DONE' },
    { title: 'Open registration', milestoneDate: days[0], status: 'DONE' },
    { title: 'Sponsor spotlight series begins', milestoneDate: days[0], status: 'IN_PROGRESS' },
    { title: 'Press release: full program live', milestoneDate: days[1], status: 'PLANNED' },
    { title: 'Day 1 livestream go-live', milestoneDate: days[0], status: 'PLANNED' },
    { title: 'Recap reel published', milestoneDate: days[2], status: 'PLANNED' },
  ];
  for (const md of milestoneDefs) {
    if (!existingMilestones.some((x) => x.title === md.title)) {
      await req('/media/milestones', { method: 'POST', token, body: md });
      console.log(`media milestone + ${md.title} (${md.status})`);
    }
  }

  console.log('\nGeneric Seed complete.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
