export const EMAIL = 'jzapletal1@gmail.com';
export const LINKEDIN = 'https://linkedin.com/in/jaroslav-zapletal';

/** Attributes for links that open in a new tab (pair with <NewTab />). */
export const EXT = { target: '_blank', rel: 'noopener noreferrer' } as const;

export type Status = 'Active' | 'Inactive' | 'Acquired';

export interface Item {
  title: string;
  description: string;
  href?: string;
  status?: Status;
}

export const projects: Item[] = [
  { title: 'MemoryLane', description: 'AI process intelligence', href: 'https://trymemorylane.com/', status: 'Acquired' },
  { title: 'Taskmole', description: 'End-to-end automation', href: 'https://taskmole.co/', status: 'Inactive' },
  { title: 'Stackopera', description: 'B2B software directory for the Czech Republic', href: 'https://stackopera.com/', status: 'Active' },
  { title: 'Foodated', description: 'Reddit for food and health', href: 'https://foodated.com/', status: 'Inactive' },
  { title: 'Automation Digest', description: 'Overview of all horizontal automation tools on the market', status: 'Inactive' },
];

export const links: Item[] = [
  { title: 'Basil Lime Gimlet', description: "With gin it's truly the best drink in the universe", href: 'https://basilgimlet.com/' },
  { title: "Hunter S. Thompson's Letter on Finding Your Purpose", description: "The nicest thing you'll read today", href: 'https://fs.blog/hunter-s-thompson-to-hume-logan/' },
  { title: 'FIFA 2002 Intro', description: 'Best FIFA intro there ever was', href: 'https://youtu.be/c3E4AR1MheU' },
];
