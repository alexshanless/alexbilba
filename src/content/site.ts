import type { SiteContent, StemMix } from './types';

// Stem order matches STEMS: kick, bass, hat, clap, pad, arp, lead. Values from the prototype.
const mix = (kick: number, bass: number, hat: number, clap: number, pad: number, arp: number, lead: number): StemMix =>
  ({ kick, bass, hat, clap, pad, arp, lead });

export const site: SiteContent = {
  person: {
    name: 'Alex Bilba',
    tagline: 'Technical product manager who designs, builds, and loves music',
    location: 'Tacoma, WA',
    timezone: 'Pacific time',
    email: 'direct@alexbilba.com',
    availability: 'Open to full-time roles, technical consulting, independent projects and longer collaborations.',
    // Same URLs as PERSON.sameAs in src/siteMetadata.js. Keep the two in step.
    social: [
      { label: 'LinkedIn', href: 'https://www.linkedin.com/in/alex-bilba-643898190/' },
      { label: 'Upwork', href: 'https://www.upwork.com/freelancers/~01905f084be42da06a' },
    ],
    // Spelling not yet confirmed. Matches src/redesign/buildcoreContent.js.
    studio: 'Websense Studio',
  },

  sections: [
    {
      id: 'intro',
      track: 'Intro',
      title: 'From business problems to working software',
      lede: 'I connect business requirements, design and technology to ship digital products. Seven-plus years, 40+ project engagements, based in Tacoma, WA.',
      why: 'I love music, so I built my portfolio as a club night. The work is real.',
      jumps: [
        { label: 'See my work', to: 'buildcore' },
        { label: 'Get in touch', to: 'contact' },
      ],
      mix: mix(1, 1, 1, 1, 1, 0, 1),
    },
    {
      id: 'buildcore',
      track: 'BuildCore',
      title: 'BuildCore, a platform for running construction',
      lede: 'It started as a procurement platform I designed in Figma. Over three years, across two contracts with the same client, that grew into leading product delivery, automating how the business runs, and helping build one integrated construction management system. It replaced their Monday.com workflows and added reporting and catalog management.',
      links: [
        { label: 'Read the case study', href: '/work/buildcore' },
        { label: 'AWS migration case study', href: '/work/platform-migration' },
      ],
      mix: mix(1, 1, 1, 1, 1, 0, 0),
    },
    {
      id: 'projects',
      track: 'Client work',
      title: 'Selected client projects',
      projects: [
        { id: 'jna', year: 2024, name: 'JNA Group', summary: 'Site for a structural engineering firm: commercial, residential and community work', href: '/work#project-jna', sound: { transpose: 0, arp: [0, 1, 2, 3] } },
        { id: 'csmedia', year: 2024, name: 'C.S. Media', summary: 'Digital marketing agency site organized around client goals', href: '/work#project-csmedia', sound: { transpose: 2, arp: [3, 2, 1, 0] } },
        { id: 'embr', year: 2023, name: 'EMBR Solar', summary: 'Residential solar marketing site with a custom 3D hero', href: '/work#project-embr', sound: { transpose: -3, arp: [0, 2, 3, 2, 1, 2] } },
        { id: 'bees', year: 2021, name: 'Muscle Bees', summary: 'Mobile-first Shopify storefront for sports nutrition', href: '/work#project-bees', sound: { transpose: 5, arp: [0, 0, 3, 1, 2, 1, 3, 2] } },
      ],
      mix: mix(1, 1, 1, 1, 0.6, 1, 0),
    },
    {
      id: 'stack',
      track: 'Stack',
      title: 'Tools and stack',
      groups: [
        { name: 'Workflow', stems: ['kick', 'hat', 'clap'], tools: ['Figma', 'Linear', 'Notion', 'Claude Code', 'Cursor'] },
        { name: 'Frontend', stems: ['lead', 'arp'], tools: ['TypeScript', 'React', 'Next.js', 'Tailwind', 'Webflow'] },
        { name: 'Backend', stems: ['bass'], tools: ['AWS Lambda', 'DynamoDB', 'Cognito', 'S3', 'API Gateway', 'CDK', 'Supabase', 'Neon'] },
        { name: 'Automation', stems: ['pad'], tools: ['Make.com', 'Zapier', 'Webhooks', 'Postmark', 'SES'] },
      ],
      // Every fader's group is in the mix here, so each one is heard.
      mix: mix(1, 1, 1, 0.6, 0.7, 0.8, 0.5),
    },
    {
      id: 'approach',
      track: 'Approach',
      title: 'My approach',
      steps: [
        { name: 'Understand', summary: 'Find the business problem, the people it affects, how they work today and what limits us.' },
        { name: 'Evaluate', summary: 'Compare solutions and ways to build them, with the trade-offs in plain view.' },
        { name: 'Prioritize', summary: 'Define the first version, clear up requirements and set a realistic roadmap.' },
        { name: 'Deliver', summary: 'Build it or coordinate the build, confirm it works, then adapt.' },
      ],
      mix: mix(0, 0.6, 0.5, 0, 1, 1, 0),
    },
    {
      id: 'contact',
      track: 'Contact',
      title: 'Let’s work together',
      email: 'direct@alexbilba.com',
      lede: 'Open to full-time roles, technical consulting, independent projects and longer collaborations. Pacific time.',
      mix: mix(1, 1, 1, 1, 1, 1, 1),
    },
  ],

  // Confirm before launch (SPEC.md section 9).
  roles: [
    { org: 'BuildCore', title: 'Senior Project Manager', terms: 'Contract', from: 'June 2025', to: 'July 2026' },
    { org: 'Valorem', title: 'Senior UI/UX Designer and Project Manager', terms: 'Contract', from: 'May 2023', to: 'May 2025', note: 'Led a team of 5 developers' },
    { org: 'Freelance', title: 'Web design and development', terms: 'Freelance', from: '2019', to: '2023', note: '30+ websites end to end' },
  ],

  services: ['product strategy', 'UI/UX design', 'technical project management', 'system design', 'software development', 'process automation'],
};

export const sectionIds = site.sections.map((section) => section.id);
