export const site = {
  name: 'Pluto Night Labs',
  legalName: 'Pluto Night Labs Ltd',
  url: 'https://plutonightlabs.com',
  supportEmail: 'hello@plutonightlabs.com',
  businessEmail: 'tom@plutonightlabs.com',
  // Owner-supplied MailerLite-hosted Share URL, verified in a public browser.
  newsletterUrl: 'https://preview.mailerlite.io/forms/2708813/201212762701956921/share',
  // MailerLite embedded-form endpoint of the existing list: the action of the hosted form at newsletterUrl
  // (read from the live form, 2 Dec 2026). Groups are MailerLite group IDs for the two tick boxes; leave '' until set.
  newsletter: {
    page: '/newsletter/',
    // Post to assets.mailerlite.com directly: dashboard.mailerlite.com (the hosted form's action) answers
    // with a 301, and browsers drop the POST body when they follow it ("The email field is required").
    endpoint: 'https://assets.mailerlite.com/jsonp/2708813/forms/201212762701956921/subscribe',
    // MailerLite groups "Playtest invites" and "Dev updates" (created 3 Dec 2026).
    // 'all' is the form's main group ("Pluto Night Labs - Newsletter"): sent explicitly because submitting
    // groups[] otherwise left a test subscriber without it.
    groups: { all: '201212729017501473', playtests: '205839787821630900', updates: '205839800794613731' },
    // Custom field in MailerLite that stores ?game=. Set gameFieldReady true once the field exists; until then the value is sent as a harmless plain parameter.
    gameField: 'game',
    gameFieldReady: true,
  },
  // Public playtest pages. Empty hides the playtest button.
  playtests: {
    keeper: 'https://plutonightlabs.itch.io/the-ink-is-bleeding',
  },
  // Steam store URLs. Leave empty until a real page exists: empty hides the wishlist CTA.
  steam: {
    dicerot: '',
    keeper: '',
  },
  socials: {
    youtube: 'https://www.youtube.com/channel/UCqbOm23LuiflAPcM1Nzy7pw',
    x: 'https://x.com/PlutoNightLabs',
    instagram: 'https://www.instagram.com/plutonightlabs/',
    tiktok: 'https://www.tiktok.com/@plutonightlabs',
    github: '',
  },
} as const;

export const socialLabels: Record<keyof typeof site.socials, string> = {
  youtube: 'YouTube',
  x: 'X',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  github: 'GitHub',
};
