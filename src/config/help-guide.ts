/**
 * The Guild's portal guide: "How the Guild runs, in plain words".
 *
 * One source for two places: the Help tab in the portal
 * (src/components/portal/pages/Help.tsx) and the Google Doc made by
 * scripts/help-guide-md.ts. Change the words here and both follow.
 *
 * Copy style: plain, warm, short sentences, no em dashes, gender-neutral.
 */

/** Who a section is written for. */
export type HelpAudience = 'everyone' | 'tradesman' | 'officer' | 'board' | 'admin';

export interface HelpShot {
  /** Under public/help/. */
  src: string;
  alt: string;
  caption: string;
}

export interface HelpTopic {
  id: string;
  title: string;
  body?: string[];
  steps?: string[];
  notes?: string[];
  shot?: HelpShot;
}

export interface HelpSection {
  id: string;
  audience: HelpAudience;
  /** The small label above the section title, e.g. "For officers". */
  audienceLabel: string;
  title: string;
  summary: string;
  topics: HelpTopic[];
}

/** An officer or the Admin, for "Who to ask". Never an email or phone. */
export interface HelpContact {
  name: string;
  title: string;
  siteAdmin: boolean;
  service: string;
}

/** The parts of a session that decide which sections someone sees. */
export interface HelpViewer {
  role: 'admin' | 'member';
  siteAdmin: boolean;
  director?: boolean;
  vendor?: boolean;
}

export const HELP_INTRO = {
  title: 'How the Guild runs, in plain words',
  paragraphs: [
    'This page explains how the Guild website and portal work, so you do not need to sit through every meeting to learn them.',
    'You see the parts that fit your role. Each part has short steps. Use the list below to jump to what you need.',
  ],
};

const shot = (name: string, alt: string, caption: string): HelpShot => ({
  src: `/help/${name}.png`,
  alt,
  caption,
});

export const HELP_SECTIONS: HelpSection[] = [
  {
    id: 'basics',
    audience: 'everyone',
    audienceLabel: 'For everyone',
    title: 'Getting around the portal',
    summary: 'The menu, the counts, and where your work lives.',
    topics: [
      {
        id: 'menu',
        title: 'The menu',
        body: [
          'The menu is on the left. On a phone, tap Menu at the top. Your name and role are at the top right, next to Log out.',
          'A red number next to a menu item means something is waiting for you, such as tasks or new help requests.',
          'You only see the pages that fit your role. Tradesmen see Home, My listing, Calendar, Blog posts and Tasks. Officers see the Dashboard and the officer pages. Directors also see the Board page.',
        ],
        shot: shot(
          'dashboard',
          'The officer Dashboard: the menu on the left with counts, and tiles for new help requests, documents, paperwork and open tasks.',
          'The officer Dashboard, with the menu on the left. Sample data.',
        ),
      },
      {
        id: 'banner',
        title: 'The banner at the top',
        body: [
          'If you have an agreement to sign, a banner asks you to read and sign it, with a Sign now button. It never locks you out of the portal.',
        ],
      },
      {
        id: 'calendar',
        title: 'Calendar and event reminders',
        steps: [
          'Open Calendar to see upcoming Guild meetings, Holy Hours and events. Each one says if it is for members and families or open to all.',
          'To get a reminder, tick Email me and press Save reminder settings.',
          'Reminders go out by email the day before each event. Text reminders are coming later.',
        ],
      },
      {
        id: 'blog',
        title: 'Writing a blog post',
        steps: [
          'Open Blog posts and fill in the title, a one-line summary and the body.',
          'Choose to sign it with your name or as The Guild.',
          'Press Save draft. An officer reads it and publishes it. You can edit or delete your own drafts.',
        ],
      },
      {
        id: 'tasks-basic',
        title: 'Tasks you are on',
        body: [
          'If someone puts you on a Guild task, you get one email about it a few minutes later. Open Tasks to see it.',
          'You can move your task between To do, Doing, Waiting and Done, add a note, and log the time you spent.',
        ],
      },
    ],
  },
  {
    id: 'tradesmen',
    audience: 'tradesman',
    audienceLabel: 'For tradesmen',
    title: 'For tradesmen',
    summary: 'Your listing, your paperwork, your documents, and your service hours.',
    topics: [
      {
        id: 'home',
        title: 'Your Home page',
        body: [
          'Home shows three things: what to do next, how close your listing is to ready, and what is coming up.',
          'Each to-do has a button that takes you straight to it, such as Sign now or Upload. When the list is empty, you are all set.',
        ],
        shot: shot(
          'tradesman-home',
          'A tradesman Home page with a To do list, a listing progress bar, and upcoming events.',
          'A tradesman Home page. Sample data.',
        ),
      },
      {
        id: 'listing',
        title: 'My listing',
        body: [
          'My listing holds your checklist, your documents, and your directory entry. The checklist shows each item as done, being reviewed, not accepted, expired, or not uploaded.',
        ],
        steps: [
          'Fill in your name as listed, your trade, your years in the trade, and the areas you serve.',
          'Write one line about yourself in your own words. Keep it under 280 characters.',
          'Add a photo if you like.',
          'Check the preview, then press Save entry.',
        ],
        shot: shot(
          'listing',
          'The My listing page with the checklist, documents, and the directory entry form.',
          'My listing. Sample data.',
        ),
      },
      {
        id: 'signing',
        title: 'Signing your paperwork',
        body: [
          'The Guild paperwork is the Ethical Pledge, the Waiver and Release, and the Listing Agreement. Usually they come together as one listing packet with one signature.',
        ],
        steps: [
          'An officer sends it. You get an email that says "Please sign" with a Read and sign button. You can also find it in the portal under Paperwork to sign, with a Sign now button.',
          'Tick the box to agree to sign electronically, then press Continue to the document.',
          'Read it, type your full legal name, tick the box, and press Sign.',
          'You get a copy of the signed PDF by email. You can also download it from the Signed list on My listing.',
        ],
        notes: [
          'An email link works for 30 days. If it runs out, you can still sign from the portal.',
          'If the Guild sends you a fresh link, older links keep working until the new one expires.',
          'If a page says "This version has been replaced", look for a newer email, or ask an officer to send it again.',
          'Would rather sign on paper? Reply to the email.',
        ],
      },
      {
        id: 'documents',
        title: 'Uploading documents and insurance',
        steps: [
          'Under My documents, choose what it is: Baptism certificate, Confirmation certificate, Trade license, W-9, or Other.',
          'Pick the file. A PDF or a photo (JPEG, PNG or WebP) works, up to 4 MB. A license can have an expiration date.',
          'Press Upload. A Guild officer reviews it. Only officers can see your files.',
          'For insurance, use the Proof of insurance section. Add the date the policy expires, then upload.',
        ],
        notes: [
          'Each document shows Waiting for review, Verified, or Not accepted. If the Guild leaves a note, you see it there.',
          'You can delete a document only while it is still waiting for review.',
          'You get a reminder on Home 30 days before a license or policy expires.',
          'Proof of insurance is kept on file. It is not shown on your public listing right now.',
        ],
      },
      {
        id: 'public',
        title: 'Going public',
        body: [
          'Your listing shows on the public roster only after you sign the Ethical Pledge. Until then, the box "List me in the public directory." stays greyed out.',
          'The Guild also asks for your Baptism and Confirmation certificates and proof of insurance. Your checklist shows what is left.',
        ],
        steps: [
          'Sign the Ethical Pledge (it is in your listing packet).',
          'Tick "List me in the public directory."',
          'Press Save entry. The public site updates in a few minutes.',
        ],
        notes: [
          'You can hide your listing and show it again anytime. Only someone who has not signed the Ethical Pledge needs to sign it first.',
        ],
      },
      {
        id: 'contact',
        title: 'Contact choice and messages',
        body: [
          'You decide what visitors see: phone only, email only, phone and email, or neither.',
          'Visitors can always send you a message through the site. It arrives in your email, with their address set as the reply. Your own address stays private until you reply.',
          'You can set a public phone and email just for the listing. Leave them blank to use the ones on file.',
        ],
        notes: [
          'Visitors only see the roster after they tick a box saying they understand it is a roster of pledged tradesmen, not a marketplace.',
          'To stop floods, each visitor can send you one message a day.',
        ],
        shot: shot(
          'roster-gate',
          'The public roster on the Request Help page, with the one checkbox visitors tick before the tradesmen are shown.',
          'The public roster on /request. Visitors tick one box first.',
        ),
      },
      {
        id: 'hours',
        title: 'Service hours',
        body: [
          "The Ethical Pledge asks each member to consider giving about 4 hours a year to the Guild's charitable work or to helping at Guild events. It is voluntary. Only you and the officers see your hours.",
        ],
        steps: [
          'Find Your service hours on My listing.',
          'Enter the date, the hours, and what the work was, such as a parish work day or a home repair for a family in need.',
          'Press Log hours. To take one off, press Remove.',
        ],
      },
    ],
  },
  {
    id: 'officers',
    audience: 'officer',
    audienceLabel: 'For officers',
    title: 'For officers',
    summary: 'Help requests, tasks, events, email, tradesmen, and giving.',
    topics: [
      {
        id: 'dashboard',
        title: 'The Dashboard',
        body: [
          'The Dashboard shows four counts: new help requests, member documents waiting, paperwork not signed, and open tasks. Click a tile to go there.',
          'Below that is Recent activity from the last month, and the next few events.',
        ],
      },
      {
        id: 'aid',
        title: 'Help requests: from application to payment',
        body: [
          'Anyone can ask for help on the Request Help page. No account is needed. The first question is who is asking: a family, a tradesman facing a medical emergency, a parish, a Catholic school, a religious house, a Catholic business, or another group.',
        ],
        steps: [
          'Application. The person describes the need, how urgent it is, the kind of help, and a cost if they know it. They can add up to 5 files, such as bids, bills or photos. They get a reference number and a confirmation email.',
          'Alert. The Guild inbox and the Executive Director and Treasurer get an email. The request shows on the Dashboard and under Help requests with a red count.',
          'Review. Open Help requests and click the request. Read every answer and the files. Set the status to Reviewing while you check it out. Call or email the person from the links there.',
          'Board decision. Bring the request to the board (to confirm: whether every request needs a vote). The portal does not count votes, so record the vote in the board minutes.',
          'Record it. Back in the request, set the status to Approved or Declined, enter the award in dollars if any, and write a short Decision note: what was decided, why, and who is doing the work. Press Save decision. The portal records who saved it and when.',
          'Tell the person. Saving does not email them. Let them know yourself (to confirm: who makes that call).',
          "Payment. The Guild pays on the person's behalf, usually by paying the provider directly (a tradesman, supplier, or medical biller), as the Request Help page explains. Payment is made outside the portal, by the Treasurer (to confirm). Note it in the Decision note, then set the status to Closed.",
        ],
        notes: [
          'Statuses are New, Reviewing, Approved, Declined and Closed. Use the Show filter to see one kind.',
          'Emergencies are marked in red.',
          'Help requests are for officers only.',
        ],
        shot: shot(
          'help-requests',
          'The Help requests page with the list of requests and the decision form.',
          'Help requests. Sample data.',
        ),
      },
      {
        id: 'tasks',
        title: 'Tasks',
        body: [
          'Tasks is the Guild to-do board. It has four columns: To do, Doing, Waiting and Done. Tasks are grouped by section, such as Paperwork, Money or Content.',
        ],
        steps: [
          'Press New task. Add a title, the section, a due date, and who it is assigned to. Anyone with an account can be assigned.',
          'Use Waiting on for someone without a login, like the pastor or the IRS.',
          'Move a task by dragging the card, or with its Move menu.',
          'Log time on a task with hours, minutes, the date, and a short note. The Time tab shows hours this month, all time, and per person.',
          'Use the filters: My tasks, a person, a section, or Overdue.',
        ],
        notes: [
          'Each person you assign gets one email about 15 minutes later, listing every task they were put on. There is no daily digest.',
          'When a task first moves to Done, the Guild inbox gets a short email.',
          'Done tasks move to the Archive after 7 days. Search the Archive by title or notes. Moving a task out of Done puts it back on the board.',
          'Officers can create, edit, assign and delete any task. Others can move their own tasks and add notes.',
          'Deleting a task also deletes its logged time. Move it to Done instead.',
        ],
        shot: shot(
          'tasks',
          'The Tasks board with To do, Doing, Waiting and Done columns and filters at the top.',
          'The Tasks board. Sample data.',
        ),
      },
      {
        id: 'events',
        title: 'Events and Christmas RSVPs',
        steps: [
          'Open Events and calendar, then Events. The form adds a new event. To change one, press Edit on it under All events.',
          'Fill in the title, kind, start and end (Central time), location, a one-line summary and details.',
          'Tick Members and families only if it is not public. Untick Published to keep it as a draft.',
          'Press Add event or Save changes. The public site updates in a few minutes.',
        ],
        notes: [
          'Delete has no "are you sure" step, so take care.',
          'Christmas RSVPs shows how many are coming (out of 100), the yes and no answers, and everyone who answered. If someone answers twice, the latest answer counts.',
          'Press Download CSV for a spreadsheet of the RSVPs, with party size, adults, children, and whether they want Guild news.',
        ],
        shot: shot(
          'rsvps',
          'The Christmas RSVPs tab with counts of people coming and a table of answers.',
          'Christmas RSVPs. Sample data.',
        ),
      },
      {
        id: 'emaillist',
        title: 'The email list and newsletters',
        body: [
          'People join the public email list from the footer, the contact page, or the welcome box on the home page. The welcome box only adds them if they tick "Send me occasional Guild news".',
        ],
        steps: [
          'Open Communications, then Public email list.',
          'Press Download CSV.',
          'Send the newsletter from Gmail, Mailchimp or similar, as a mail merge (to confirm: who sends it, and how often).',
          "Put each person's unsubscribe_url from the CSV at the bottom of their email. It is a personal one-click link.",
        ],
        notes: [
          '"Not opted in" means an older Christmas RSVP added them before the news box existed. Check with the Executive Director before emailing them.',
          'People who unsubscribed are left out of the plain download. If you download everyone (including those who left), their unsubscribe_url is blank.',
          'Anyone can also unsubscribe by typing their email on the Unsubscribe page.',
        ],
        shot: shot(
          'email-list',
          'The Public email list tab with the Download CSV button and the people on the list.',
          'The public email list. Sample data.',
        ),
      },
      {
        id: 'announce',
        title: 'Emailing tradesmen',
        steps: [
          'Open Communications, then Email tradesmen.',
          'Write a subject and a message.',
          'Press Send to all members, then Yes, send it to everyone.',
        ],
        notes: [
          'It goes to everyone with a portal login: tradesmen, officers, directors and vendors. One email each.',
        ],
      },
      {
        id: 'roster',
        title: 'The tradesmen roster and approving documents',
        body: [
          'The Tradesmen page shows everyone listed or on the way, with their checklist, documents and paperwork. Filter by Needs action, Insurance to review, Listed, or Not listed.',
          'The public roster on the Request Help page only shows tradesmen who chose to be listed and signed the Ethical Pledge. Nothing shows until a visitor ticks the box.',
        ],
        steps: [
          'To invite a tradesman, press Invite and enter their email, name and cell phone. Then send, text, or copy the link. Invitations last 7 days.',
          'To send paperwork, open All paperwork and use Send for signature. The default is the listing packet. Sending signs for the Guild in your name.',
          "Use Resend for a fresh link, or Void to cancel one. Download the signed PDF from the person's Paperwork card.",
          'To review documents, open All documents. Read each file, add a note if needed, and press Mark verified or Reject. A rejection needs a note. The tradesman sees your note.',
        ],
        notes: [
          'Only the Admin can approve or reject proof of insurance. Other officers can open it and leave a note.',
        ],
      },
      {
        id: 'giving',
        title: 'Giving and receipts',
        body: [
          'Giving has two tabs: Donations and receipts, and Sponsors. Online card giving is off for now, so the Donate page points people to how to give by check, in person, or through St. Mary of Victories.',
        ],
        steps: [
          'To enter a check or cash gift, press Record a gift. Fill in the donor, amount, date, how it came, the fund, and the giving level. Press Record the gift.',
          'Thank the donor yourself. Then press Mark thanked.',
          'Press Download CSV for the treasurer to import into QuickBooks.',
          'Under Sponsors, add a sponsor, upload a logo, and tick Show on the site.',
        ],
        notes: [
          'Gifts at a level that comes with the book need a fair-market-value review before a receipt goes out. Until then they show "Receipt pending review". Ask the Treasurer.',
          'Gifts entered by hand do not send a receipt email.',
        ],
        shot: shot(
          'giving',
          'Donor records with totals, gifts by fund and level, and the list of gifts.',
          'Donations and receipts. Sample data.',
        ),
      },
      {
        id: 'people',
        title: 'Officers, Board and Vendors pages',
        body: [
          'Officers lists every officer with their title and how to reach them. Board lists the directors. Vendors lists outside people and businesses who serve the Guild.',
          'Only the Admin can change these lists, titles, or access.',
        ],
      },
    ],
  },
  {
    id: 'board',
    audience: 'board',
    audienceLabel: 'For the board',
    title: 'For the board',
    summary: 'Your agreement, the Board page, and how aid decisions are recorded.',
    topics: [
      {
        id: 'agreement',
        title: 'Your board agreement',
        steps: [
          'The Admin sends you the Board of Directors Agreement by email.',
          'Until you sign, a banner in the portal says "Please read and sign your board agreement". Press Sign now.',
          'You get the signed PDF by email. Only you and the Admin can download it later.',
        ],
        notes: ['If the agreement changes, you will be asked to sign the new version.'],
      },
      {
        id: 'board-page',
        title: 'The Board page',
        body: [
          'The Board page shows each director, their board title, and how to reach them. It also shows if a director is an officer too.',
        ],
      },
      {
        id: 'votes',
        title: 'Votes and the aid decision record',
        body: [
          'The portal does not hold votes. The board votes at its meeting, and the vote goes in the minutes.',
          'After the vote, an officer records the decision on the help request: Approved or Declined, the award, and a short note. The portal keeps who saved it and when. That is the decision record.',
        ],
      },
      {
        id: 'conflicts',
        title: 'Conflicts of interest and abstaining',
        body: [
          "The board, officer and tradesman agreements each point to the Guild's Conflict of Interest Policy.",
          'If a request involves you, your family, or your business, say so before the vote and do not vote. Ask for that to go in the minutes (to confirm). The portal has no button for this.',
        ],
      },
    ],
  },
  {
    id: 'admin',
    audience: 'admin',
    audienceLabel: 'For the Admin',
    title: 'For the Admin',
    summary: 'Accounts, roles, reminders, insurance, and how the site updates.',
    topics: [
      {
        id: 'accounts',
        title: 'Accounts, roles and titles',
        steps: [
          'On Officers, use Make someone an officer to pick an existing account, or Invite someone new. Only you can invite an officer.',
          "Set each officer's Title and Primary duties, one per line.",
          'Use Remove officer access to make someone a tradesman account again.',
          'Use Disable to stop someone from logging in. Disabled accounts are listed below, with Enable.',
          'On Board and Vendors, add or remove people and set board titles or services. Being on the board or a vendor does not change officer access.',
        ],
        notes: [
          'You cannot disable yourself or remove your own Admin access. The Guild always keeps one Admin.',
          'Disabling someone also takes them off the board and the vendor list.',
          'There is no button to make someone the Admin. That is a technical change.',
        ],
        shot: shot(
          'officers',
          'The Officers page as the Admin sees it, with officer cards and controls.',
          'The Officers page. Sample data.',
        ),
      },
      {
        id: 'remind',
        title: 'Remind everyone',
        body: [
          "Remind everyone who hasn't signed is on Tradesmen, All paperwork, and on the Officers page. Only you can use it.",
        ],
        steps: [
          "Press Remind everyone who hasn't signed.",
          'Read the list: each person, their email, the document, and what will happen. A link may be resent fresh, sent new, or an outdated one replaced (the old one is voided).',
          'Press Send to send the emails, or Cancel. The list is checked again when you send.',
        ],
        notes: [
          'It covers officers and directors without a signed agreement, and tradesmen without a signed listing packet on the current Ethical Pledge.',
          'Anyone emailed in the last 10 minutes is skipped. People with no email on file are listed so you can reach them another way.',
        ],
        shot: shot(
          'signing',
          'The All paperwork tab with the Remind everyone button and the Send for signature form.',
          'All paperwork, with Remind everyone. Sample data.',
        ),
      },
      {
        id: 'insurance',
        title: 'Insurance approval',
        steps: [
          'Open Tradesmen, then All documents, and choose Insurance to review.',
          'Check the policy and its expiration date. You need a date to approve.',
          'Press Approve or Not approved, with a note if needed.',
        ],
        notes: [
          'Only a site Admin can approve, reject, change the date on, or delete proof of insurance.',
          'Another Admin has to review your own insurance.',
        ],
      },
      {
        id: 'badge',
        title: 'The Insured badge',
        body: [
          'The public Insured badge is turned off until the attorney rules on it. While it is off, the roster shows nothing about insurance. Uploads and reviews still work.',
          'Turning it on is a one-line change in the site settings (SHOW_INSURED_BADGE in src/config/site.ts) and a new deploy.',
        ],
      },
      {
        id: 'deploy',
        title: 'Deploy notes',
        notes: [
          'Public pages are built ahead of time. Publishing a post, changing a published event, a sponsor, a public listing, or a signed pledge starts a rebuild. Rebuilds run at most once every 3 minutes, and an hourly job catches any that are waiting.',
          'Online giving is controlled by DONATIONS_LIVE in the Netlify settings. It needs a new build to take effect.',
          "Signed PDFs and uploads are kept in the site's file store.",
          'Test on a branch and a local preview first. Deploy only when you mean to.',
        ],
      },
    ],
  },
  {
    id: 'who',
    audience: 'everyone',
    audienceLabel: 'For everyone',
    title: 'Who to ask',
    summary: 'Not sure who handles something? Start here.',
    topics: [
      {
        id: 'inbox',
        title: 'When in doubt',
        body: [
          'Write to the Guild inbox at hello@sjwg.org, or ask any officer. They will pass it on.',
        ],
      },
    ],
  },
];

/** Officers and directors share the Board page; officers also have officer pages. */
export function helpAudiencesFor(v: HelpViewer): HelpAudience[] {
  const officer = v.role === 'admin';
  const out: HelpAudience[] = ['everyone', 'tradesman'];
  if (officer) out.push('officer');
  if (officer || v.director) out.push('board');
  if (officer && v.siteAdmin) out.push('admin');
  return out;
}

export function helpSectionsFor(v: HelpViewer): HelpSection[] {
  const allowed = new Set(helpAudiencesFor(v));
  return HELP_SECTIONS.filter((s) => allowed.has(s.audience));
}

/** "Who does what": the jobs, matched to officers by title. Names are never written here. */
export const WHO_DOES_WHAT: { role: string; match: RegExp | 'admin'; does: string }[] = [
  {
    role: 'Executive Director',
    match: /executive director/i,
    does: 'Oversees the officers and the day-to-day running of the Guild.',
  },
  {
    role: 'Vice President and Treasurer',
    match: /vice president|treasurer/i,
    does: 'Money, QuickBooks, donors, and receipts.',
  },
  {
    role: 'Executive Assistant',
    match: /executive assistant/i,
    does: 'Headcounts and reminders.',
  },
  {
    role: 'Tradesmen Outreach',
    match: /outreach/i,
    does: 'Reaching tradesmen and helping them join and get listed (to confirm).',
  },
  {
    role: 'Education and Fraternity',
    match: /education|fraternity/i,
    does: 'Formation, learning, and fellowship among members (to confirm).',
  },
  {
    role: 'Admin',
    match: 'admin',
    does: 'The website, the portal, accounts, and IT.',
  },
];

export function whoDoesWhat(contacts: HelpContact[]) {
  const taken = new Set<HelpContact>();
  const rows = WHO_DOES_WHAT.map((w) => {
    if (w.match === 'admin') return { ...w, names: [] as string[] };
    const re = w.match;
    const found = contacts.filter((c) => re.test(c.title));
    found.forEach((c) => taken.add(c));
    return { ...w, names: found.map((c) => c.name) };
  });
  // The Admin row lists Admins who are not already listed under an officer title.
  for (const r of rows)
    if (r.match === 'admin')
      r.names = contacts.filter((c) => c.siteAdmin && !taken.has(c)).map((c) => c.name);
  return rows.map(({ role, does, names }) => ({ role, does, names }));
}

/**
 * The whole guide as Markdown, every section with its role header, for the
 * Google Doc. Pass names to fill in "Who does what" (keyed by role).
 */
export function helpMarkdown(names: Record<string, string[]> = {}): string {
  const out: string[] = [
    `# ${HELP_INTRO.title}`,
    '',
    ...HELP_INTRO.paragraphs.flatMap((p) => [p, '']),
  ];
  out.push(
    'This is the same guide as the Help tab in the portal. Open Help there to see screenshots of each screen.',
    '',
  );
  out.push('## Contents', '');
  for (const s of HELP_SECTIONS)
    out.push(s.title.startsWith('For ') ? `- ${s.title}` : `- ${s.title} (${s.audienceLabel})`);
  out.push('');
  for (const s of HELP_SECTIONS) {
    out.push(`## ${s.title}`, '', `*${s.audienceLabel}.* ${s.summary}`, '');
    for (const t of s.topics) {
      out.push(`### ${t.title}`, '');
      for (const p of t.body ?? []) out.push(p, '');
      if (t.steps) out.push(...t.steps.map((x, i) => `${i + 1}. ${x}`), '');
      if (t.notes) out.push(...t.notes.map((x) => `- ${x}`), '');
      if (t.shot) out.push('(See the Help tab in the portal for a screenshot.)', '');
    }
    if (s.id === 'who') out.push(...whoDoesWhatMarkdown(names));
  }
  out.push(...questionsMarkdown());
  return (
    out
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  );
}

/**
 * Open questions for the Executive Director. They end both Google Docs, so
 * Greg can answer in Drive. "who" marks the ones for the Who Does What doc.
 * Not shown in the portal.
 */
export const QUESTIONS_FOR_GREG: { q: string; who?: boolean }[] = [
  {
    q: 'Officer titles. Are these right: Executive Director, Vice President and Treasurer, Executive Assistant, Tradesmen Outreach, Education and Fraternity, and Admin? Should any be added or renamed?',
    who: true,
  },
  {
    q: 'Duties. Is each one-line duty in "Who does what" right? Please correct or add to them, especially Tradesmen Outreach and Education and Fraternity.',
    who: true,
  },
  {
    q: 'Help requests. Who reads a new request first and checks it out: any officer, or you and the Treasurer? (Alerts go to you, the Treasurer, and the Guild inbox.)',
    who: true,
  },
  {
    q: 'Does every help request go to a board vote, or can officers approve small amounts? If there is a dollar limit, what is it?',
  },
  { q: 'After the board votes, who records the decision in the portal?', who: true },
  {
    q: "Who pays the provider on the person's behalf, and how (check, card, other)? Where is the payment recorded, for example QuickBooks?",
    who: true,
  },
  { q: 'Who tells the person the decision? The portal does not email them.', who: true },
  {
    q: 'Conflicts of interest. Is it enough for a director to say so and not vote, with a note in the minutes? Is there a written Conflict of Interest Policy we can link to?',
  },
  {
    q: 'Newsletters. Who sends them to the public email list, how often, and from which tool (Gmail, Mailchimp, other)?',
    who: true,
  },
  {
    q: 'Who may send "Email tradesmen" messages? Right now any officer can, and it goes to every portal login.',
    who: true,
  },
  {
    q: 'Who reviews tradesman documents like Baptism and Confirmation certificates: any officer, or one person?',
    who: true,
  },
  { q: 'Who invites new tradesmen and sends them the listing packet?', who: true },
  {
    q: 'To be listed publicly, the portal only requires a signed Ethical Pledge. Should Baptism and Confirmation certificates and proof of insurance also be required before a listing goes public?',
  },
  {
    q: 'Who thanks donors and marks gifts as thanked? Who sets the fair market value of the book so receipts can go out?',
    who: true,
  },
  { q: 'Who publishes blog posts that tradesmen write?', who: true },
  {
    q: 'Who adds and updates events on the calendar? Who keeps the Christmas headcount?',
    who: true,
  },
  {
    q: 'Meetings. How often do the board and the officers meet? Is the Guild Meeting on a set day each month?',
  },
  { q: 'Should the Admin run "Remind everyone" on a schedule, for example once a month?' },
  { q: 'When the attorney rules on the Insured badge, who tells the Admin to turn it on?' },
  { q: 'Who answers the Guild inbox, hello@sjwg.org?', who: true },
];

function questionsMarkdown(onlyWho = false): string[] {
  const list = QUESTIONS_FOR_GREG.filter((x) => !onlyWho || x.who);
  const out = [
    '## Questions for Greg',
    '',
    'These are the things the guide had to guess at, or that the software does not settle. Please write your answer under each one. We will update the portal Help from your answers.',
    '',
  ];
  // Bold numbers, not a list, so Google Docs keeps the count across the Answer lines.
  list.forEach((x, i) => out.push(`**${i + 1}.** ${x.q}`, '', 'Answer:', ''));
  return out;
}

/** The one-page "Who Does What" Google Doc. */
export function whoDoesWhatDoc(names: Record<string, string[]> = {}, date = 'Dec 2026'): string {
  const out = [
    `# Who Does What (${date})`,
    '',
    'Who to ask about what in the St. Joseph the Worker Guild. Not sure? Write to hello@sjwg.org, or ask any officer.',
    '',
    ...whoDoesWhatMarkdown(names).slice(2),
    'Officers can find phone and email on the Officers page of the portal.',
    '',
    ...questionsMarkdown(true),
  ];
  return (
    out
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  );
}

/** The one-page "Who does what" list, as Markdown lines. */
export function whoDoesWhatMarkdown(names: Record<string, string[]> = {}): string[] {
  const out = ['### Who does what', ''];
  for (const w of WHO_DOES_WHAT) {
    const n = names[w.role]?.length ? `: ${names[w.role]!.join(', ')}` : '';
    out.push(`- **${w.role}${n}.** ${w.does}`);
  }
  out.push('');
  return out;
}
