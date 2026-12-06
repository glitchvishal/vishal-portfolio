// Fetches the last ~550 days of GitHub contributions and writes github-activity.json.
// Needs GH_TOKEN (classic token with read:user). Private work only counts if
// "Include private contributions on my profile" is on for the account.
import { writeFileSync } from 'node:fs';

const USER = process.env.GH_USER || 'glitchvishal';
const TOKEN = process.env.GH_TOKEN;
const DAYS = 550;
if (!TOKEN) { console.error('GH_TOKEN is not set'); process.exit(1); }

const iso = d => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 864e5);
const today = new Date(iso(new Date()) + 'T00:00:00Z');
const from = addDays(today, -(DAYS - 1));

const query = `query($login:String!,$from:DateTime!,$to:DateTime!){
  user(login:$login){ contributionsCollection(from:$from,to:$to){
    contributionCalendar{ weeks{ contributionDays{ date contributionCount } } }
  } } }`;

async function chunk(a, b) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: 'bearer ' + TOKEN, 'Content-Type': 'application/json', 'User-Agent': 'portfolio-heatmap' },
    body: JSON.stringify({ query, variables: { login: USER, from: a.toISOString(), to: b.toISOString() } })
  });
  const json = await res.json();
  if (!res.ok || json.errors || !json.data?.user) throw new Error('GitHub API error: ' + JSON.stringify(json.errors || json.message || res.status));
  return json.data.user.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays);
}

// the API allows at most one year per request, so ask in two pieces
const mid = addDays(from, 364);
const parts = [await chunk(from, new Date(mid.getTime() + 864e5 - 1))];
if (mid < today) parts.push(await chunk(addDays(mid, 1), new Date(today.getTime() + 864e5 - 1)));

const byDate = new Map();
for (const d of parts.flat()) byDate.set(d.date, d.contributionCount);

const counts = [];
for (let d = from; d <= today; d = addDays(d, 1)) counts.push(byDate.get(iso(d)) ?? 0);

writeFileSync('github-activity.json', JSON.stringify({ user: USER, from: iso(from), to: iso(today), counts }) + '\n');
console.log(`wrote ${counts.length} days, ${counts.reduce((a, b) => a + b, 0)} contributions`);
