// ShelfPick captioned store graphics (browser-rendered, 1206x2622 sources, resized to 600x1305 WebP).
// Switch the whole site between image sets with this ONE line:
//   'real'      real box art (BoardGameGeek-hosted covers; permission for covers is still open)
//   'fictional' invented games and covers (rights-safe)
export const STORE_SET: 'real' | 'fictional' = 'real';

const base = `/images/shelfpick/store/${STORE_SET}`;
export const storeImage = (name: string) => `${base}/${name}.webp`;
export const STORE_WIDTH = 600;
export const STORE_HEIGHT = 1305;

// Default set, in store order. Alt text describes what each graphic shows.
export const defaultShots = [
  { name: 'default/01-pick', alt: 'Pick tonight’s board game in seconds: Tonight’s pick shows a recommended game with a Great fit label, players, time and weight, and Log a play, Try another and Not tonight buttons.' },
  { name: 'default/02-group-vote', alt: 'Group vote, no app needed: the host’s phone shows an invite QR code and join link, and a friend’s phone shows a ballot with three games and a Submit vote button.' },
  { name: 'default/03-plays', alt: 'Log plays, scores and winners: the Plays list shows games with dates, player counts, durations and who won.' },
  { name: 'default/04-shelf', alt: 'Your board game collection: the Shelf shows owned games as a grid of covers with play counts.' },
  { name: 'default/05-stats', alt: 'Your stats, streaks and H-index: the Stats overview shows a plays per month chart, a week streak and an H-index.' },
  { name: 'default/06-discover', alt: 'Find your next board game: Discover lists trending games with covers, player counts and a Want to Play bookmark.' },
] as const;

// Feature pages: the second or third image of each custom page.
export const featureShots = {
  groupVote: { name: 'group-vote/02-friends-vote', alt: 'Group vote with friends: the host’s phone shows a QR code to invite the group and a friend’s phone shows a ballot for tonight’s game.' },
  scoreTracker: { name: 'score-tracker/03-offline', alt: 'Log plays offline, sync later: the Plays list shows a banner with one play waiting to sync and a Pending sync label on a play.' },
  yearInReview: { name: 'year-in-review/03-share', alt: 'Share your recap card: a Share 2026 sheet previews a My year in games card with plays, games and time played, plus Share image and Download image buttons.' },
} as const;
